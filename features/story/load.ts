import "server-only";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStory, PERIOD, type Story } from "./build";
import { refreshStoryTexts, resolveStoryTexts } from "./texts";
import { aiConfigured } from "./ai";
import { periodLabel } from "./build";
import { directFilm, sanitizeScript, scriptKey, type FilmScript } from "./film-script";
import { refreshFilmScript } from "./film-ai";
import { applyRules, filterStory, pickItems, pruneStory, refreshSelection, selectionKey, type StoryKind, type StoryRules } from "./curate";

const EMPTY: StoryRules = { exclude: [], prioritize: [], notes: "" };

/**
 * Livro/filme de um período, 100% automático:
 * regras da família -> seleção (conselho da família, em segundo plano) -> textos (IA, em segundo plano).
 * Sempre mostra algo na hora; o que a IA melhora aparece na próxima visita.
 */
export async function loadStory(periodo: string, kind: StoryKind) {
  if (!PERIOD.test(periodo)) notFound();
  const viewer = await requireMember();
  const supabase = await createClient();
  // Livro e filme mostram o que a família inteira vê: convidados de evento não entram
  const { data: family } = await supabase.rpc("in_vault_family", { p_vault: viewer.vault.id });
  if (!viewer.isAdmin && !family) redirect("/inicio");
  const { data: vault } = await supabase.from("vaults").select("id, title, subject_name, ai_enabled").eq("id", viewer.vault.id).maybeSingle();
  if (!vault) notFound();
  const admin = createAdminClient();

  const full = await getStory(vault, periodo).catch(() => notFound());
  const { data: settings } = await admin.from("story_settings").select("rules").eq("vault_id", vault.id).maybeSingle();
  const rules = { ...EMPTY, ...((settings?.rules ?? {}) as Partial<StoryRules>) };
  // Fora as repetidas e as ruins antes de escolher
  const pruned = pruneStory(applyRules(full, rules));
  const base = pruned.story;
  const key = selectionKey(base, rules);

  const { data: selections } = await admin.from("story_selections").select("kind, memory_ids, source_key, rationale, updated_at").eq("vault_id", vault.id).eq("period", periodo);
  const select = (k: StoryKind): { story: Story; rationale: string | null } => {
    const sel = selections?.find((s) => s.kind === k);
    if (sel?.source_key === key) return { story: filterStory(base, sel.memory_ids), rationale: sel.rationale };
    const pending = sel?.source_key === `pending-${key}` && Date.now() - new Date(sel.updated_at).getTime() < 5 * 60_000;
    if (!pending && base.chapters.length) after(() => refreshSelection(vault, base, k, rules, key));
    return { story: filterStory(base, pending ? sel!.memory_ids : pickItems(base, k, rules)), rationale: null };
  };

  const book = select("book");
  const current = kind === "book" ? book : select("film");
  // Os textos acompanham a seleção do livro (o filme usa os mesmos capítulos)
  const { texts, stale } = await resolveStoryTexts(vault.id, book.story);
  if (stale.length && book.story.chapters.length) after(() => refreshStoryTexts(vault, book.story, stale));

  // Filme: o roteiro em motion (diretor IA em segundo plano; diretor automático na hora)
  let film: FilmScript | null = null;
  let filmWorking = false;
  if (kind === "film" && current.story.chapters.length) {
    const fallback = directFilm(current.story, texts, periodLabel(periodo, full.album));
    const useAI = vault.ai_enabled !== false && aiConfigured();
    const fkey = `${scriptKey(current.story, texts)}-${useAI ? "ai" : "auto"}`;
    const { data: row, error } = await admin.from("story_films").select("script, source_key, updated_at").eq("vault_id", vault.id).eq("period", periodo).maybeSingle();
    film = row?.source_key === fkey ? sanitizeScript(row.script as FilmScript, current.story, fallback) : fallback;
    const pending = row?.source_key === `pending-${fkey}` && Date.now() - new Date(row.updated_at).getTime() < 5 * 60_000;
    if (!error && row?.source_key !== fkey && !pending) after(() => refreshFilmScript(vault, current.story, texts, fallback, fkey));
    filmWorking = useAI && row?.source_key !== fkey;
  }

  const totalAll = full.chapters.reduce((a, c) => a + c.items.length, 0);
  return {
    film,
    viewer,
    vault,
    story: current.story,
    texts,
    // O "porquê" cita quem a família pediu para tirar: só o admin vê
    rationale: viewer.isAdmin ? current.rationale : null,
    totalAll,
    cleaned: { duplicates: pruned.duplicates, dropped: pruned.dropped },
    working: stale.length > 0 || current.rationale === null || filmWorking,
  };
}
