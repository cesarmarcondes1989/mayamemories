import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MEMORY_SELECT, attachMediaUrls, type MemoryRow } from "@/features/memories/queries";
import type { PhotoAnalysis } from "@/lib/book-plan";

// Junta as memórias aprovadas de um período em capítulos (um por mês).
// Base do livro e do filme. Sempre a MESMA visão para todos ("o que a família
// inteira vê"): só visibilidade "família", sem cápsulas ainda lacradas, sem
// privadas ou seletivas, sem cartas trancadas. Assim os textos e a seleção que
// ficam guardados para o baú nunca carregam algo que alguém não poderia ver.

export type StoryMedia = { id: string; type: string; url: string; mime: string; analysis?: PhotoAnalysis | null };
export type StoryItem = {
  id: string;
  title: string | null;
  description: string | null;
  type: string;
  date: string;
  author: string;
  authorId: string | null;
  highlight: boolean;
  media: StoryMedia[];
  comments: Array<{ author: string; authorId: string | null; body: string }>;
};
export type StoryChapter = { key: string; label: string; items: StoryItem[] };
export type Story = {
  period: string;
  /** Livro de um álbum: nome e id do álbum */
  album: { id: string; name: string } | null;
  subject: string;
  vaultTitle: string;
  chapters: StoryChapter[];
  contributors: string[];
  years: string[];
  cover: string | null;
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} de ${y}`;
};
export const ALBUM_PERIOD = /^a-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const PERIOD = /^(\d{4}|tudo|a-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

type Grouping = "month" | "year" | "day";
/** Capítulos: por mês; "tudo" de muitos anos vira um capítulo por ano; álbum de poucos dias, um por dia. */
function grouping(period: string, dates: string[]): Grouping {
  if (!dates.length) return "month";
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (period.startsWith("a-")) {
    const days = new Set(dates).size;
    const span = (new Date(last).getTime() - new Date(first).getTime()) / 86400000;
    if (days >= 2 && span <= 31) return "day";
    return span > 3 * 365 ? "year" : "month";
  }
  if (period === "tudo" && Number(last.slice(0, 4)) - Number(first.slice(0, 4)) >= 3) return "year";
  return "month";
}
function chapterOf(date: string, g: Grouping, firstDay: string): { key: string; label: string } {
  if (g === "year") return { key: date.slice(0, 4), label: date.slice(0, 4) };
  if (g === "day") {
    const n = Math.round((new Date(date).getTime() - new Date(firstDay).getTime()) / 86400000) + 1;
    const [, m, d] = date.split("-");
    return { key: `d-${date}`, label: `dia ${n} · ${Number(d)} de ${MONTHS[Number(m) - 1]}` };
  }
  return { key: date.slice(0, 7), label: monthLabel(date.slice(0, 7)) };
}

export async function getStory(vault: { id: string; title: string; subject_name: string }, period: string): Promise<Story> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  let q = admin
    .from("memories")
    .select(MEMORY_SELECT)
    .eq("vault_id", vault.id)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .eq("visibility", "family")
    .or(`unlock_at.is.null,unlock_at.lte.${now}`)
    .order("occurred_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .limit(600);
  let album: Story["album"] = null;
  const albumMatch = period.match(ALBUM_PERIOD);
  if (albumMatch) {
    const { data: ev } = await admin.from("vault_events").select("id, name").eq("id", albumMatch[1]).eq("vault_id", vault.id).maybeSingle();
    if (!ev) throw new Error("album not found");
    album = { id: ev.id, name: ev.name };
    q = q.eq("event_id", ev.id);
  } else if (/^\d{4}$/.test(period)) q = q.gte("occurred_at", `${period}-01-01`).lte("occurred_at", `${period}-12-31`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = await attachMediaUrls((data ?? []) as unknown as MemoryRow[]);

  const ids = rows.map((r) => r.id);
  const { data: comments } = ids.length
    ? await admin
        .from("memory_comments")
        .select("memory_id, body, author:people!memory_comments_author_person_id_fkey(id, display_name)")
        .in("memory_id", ids)
        .eq("status", "approved")
        .is("deleted_at", null)
        .order("created_at")
    : { data: [] };
  const byMemory = new Map<string, StoryItem["comments"]>();
  for (const c of (comments ?? []) as unknown as Array<{ memory_id: string; body: string; author: { id: string; display_name: string } | null }>) {
    byMemory.set(c.memory_id, [...(byMemory.get(c.memory_id) ?? []), { author: c.author?.display_name ?? "Alguém", authorId: c.author?.id ?? null, body: c.body }]);
  }

  // O que o sistema já aprendeu de cada foto (repetidas, nitidez, legenda da IA)
  const imageIds = rows.flatMap((r) => r.media_assets.filter((a) => a.media_type === "image").map((a) => a.id));
  const analysis = new Map<string, PhotoAnalysis>();
  for (let k = 0; k < imageIds.length; k += 500) {
    const { data: an } = await admin
      .from("media_analysis")
      .select("asset_id, phash, width, height, sharpness, brightness, caption, score, category, bad")
      .in("asset_id", imageIds.slice(k, k + 500));
    for (const a of (an ?? []) as Array<PhotoAnalysis & { asset_id: string }>) analysis.set(a.asset_id, a);
  }

  const dateOf = (r: MemoryRow) => (r.occurred_at ?? r.created_at).slice(0, 10);
  const sortedDates = rows.map(dateOf).sort();
  const g = grouping(period, sortedDates);
  const chapters = new Map<string, StoryChapter>();
  const contributors = new Set<string>();
  for (const r of rows) {
    const date = dateOf(r);
    const { key, label } = chapterOf(date, g, sortedDates[0]);
    if (!chapters.has(key)) chapters.set(key, { key, label, items: [] });
    const author = r.author?.display_name ?? "Família";
    contributors.add(author);
    chapters.get(key)!.items.push({
      id: r.id,
      title: r.title,
      description: r.description,
      type: r.memory_type,
      date,
      author,
      authorId: r.author?.id ?? null,
      highlight: r.is_highlight,
      media: r.media_assets.filter((a) => a.url).map((a) => ({ id: a.id, type: a.media_type, url: a.url!, mime: a.mime_type, analysis: analysis.get(a.id) ?? null })),
      comments: byMemory.get(r.id) ?? [],
    });
  }

  // Anos disponíveis para o seletor
  const { data: dates } = await admin
    .from("memories")
    .select("occurred_at")
    .eq("vault_id", vault.id)
    .eq("visibility", "family")
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .not("occurred_at", "is", null)
    .limit(2000);
  const years = [...new Set((dates ?? []).map((d) => String(d.occurred_at).slice(0, 4)))].sort();

  const all = [...chapters.values()].flatMap((c) => c.items);
  const coverItem = all.find((i) => i.highlight && i.media.some((m) => m.type === "image")) ?? all.find((i) => i.media.some((m) => m.type === "image"));
  return {
    period,
    album,
    subject: vault.subject_name,
    vaultTitle: vault.title,
    chapters: [...chapters.values()],
    contributors: [...contributors],
    years,
    cover: coverItem?.media.find((m) => m.type === "image")?.url ?? null,
  };
}

export const periodLabel = (period: string, album?: { name: string } | null) =>
  album ? album.name : period === "tudo" ? "do começo até aqui" : period;
