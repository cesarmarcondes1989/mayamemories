import { requireAdmin } from "@/lib/permissions/viewer";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { MEMORY_SELECT, attachMediaUrls, type MemoryRow } from "@/features/memories/queries";
import { listAlbums } from "@/features/albums/queries";
import { MemoryCard } from "@/components/memories/memory-card";
import { SelectableMemories } from "@/components/albums/selectable-memories";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { MODERATION_LABELS } from "@/lib/constants";
import { cn } from "@/components/ui/cn";

export const metadata: Metadata = { title: "Memórias" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type SP = { status?: string; album?: string; dia?: string; tipo?: string };

const TYPES: Record<string, { label: string; types: string[] }> = {
  midia: { label: "Fotos e vídeos", types: ["photo", "video", "album", "mixed", "drawing"] },
  carta: { label: "Cartas", types: ["letter"] },
  audio: { label: "Áudios", types: ["audio"] },
  recado: { label: "Recados", types: ["text"] },
};

export default async function AdminMemoriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const V = (await requireAdmin()).vault.id;
  const sp = await searchParams;
  const status = sp.status ?? "approved";
  const album = sp.album === "none" || (sp.album && UUID.test(sp.album)) ? sp.album : undefined;
  const dia = sp.dia && DAY.test(sp.dia) ? sp.dia : undefined;
  const tipo = sp.tipo && sp.tipo in TYPES ? sp.tipo : undefined;
  const supabase = await createClient();
  let q = supabase.from("memories").select(MEMORY_SELECT).eq("vault_id", V).order("created_at", { ascending: false }).limit(300);
  if (status !== "all" && status in MODERATION_LABELS) q = q.eq("moderation_status", status);
  if (tipo) q = q.in("memory_type", TYPES[tipo].types);
  if (album === "none") q = q.is("event_id", null);
  else if (album) q = q.eq("event_id", album);
  if (dia) q = q.gte("created_at", `${dia}T00:00:00-03:00`).lt("created_at", `${dia}T23:59:59.999-03:00`);
  const [{ data }, albums, { data: recent }] = await Promise.all([
    q,
    listAlbums(V),
    supabase.from("memories").select("created_at").eq("vault_id", V).is("deleted_at", null).order("created_at", { ascending: false }).limit(3000),
  ]);
  const memories = await attachMediaUrls((data ?? []) as unknown as MemoryRow[], { firstOnly: true });
  // Dias em que chegaram mais memórias (as importações aparecem aqui)
  const perDay = new Map<string, number>();
  for (const r of recent ?? []) {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(r.created_at));
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }
  const busyDays = [...perDay].filter(([, n]) => n >= 5).slice(0, 8);
  const tabs = ["approved", "pending_review", "changes_requested", "hidden", "rejected", "uploading", "removed", "all"];
  const href = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    const next = { status, album, dia, tipo, ...over };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    return `/admin/memorias?${p}`;
  };
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1.5 text-sm", active ? "border-rose-deep bg-rose-deep text-white" : "border-line bg-paper text-taupe");

  return (
    <>
      <PageHeader eyebrow="Acervo" title="Memórias" description="Edite datas, títulos e visibilidade, ou marque várias de uma vez para colocar num álbum." />
      <nav className="mb-3 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link key={t} href={href({ status: t })} className={chip(t === status)}>
            {t === "all" ? "Todas" : MODERATION_LABELS[t].label}
          </Link>
        ))}
      </nav>
      <nav className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Tipo:</span>
        <Link href={href({ tipo: undefined })} className={chip(!tipo)}>Todos</Link>
        {Object.entries(TYPES).map(([k, t]) => (
          <Link key={k} href={href({ tipo: k })} className={chip(tipo === k)}>{t.label}</Link>
        ))}
      </nav>
      <nav className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Álbum:</span>
        <Link href={href({ album: undefined })} className={chip(!album)}>Todos</Link>
        <Link href={href({ album: "none" })} className={chip(album === "none")}>Sem álbum</Link>
        {albums.map((a) => (
          <Link key={a.id} href={href({ album: a.id })} className={chip(album === a.id)}>{a.emoji} {a.name} · {a.count}</Link>
        ))}
      </nav>
      {busyDays.length > 0 && (
        <nav className="mb-6 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">Chegaram em:</span>
          <Link href={href({ dia: undefined })} className={chip(!dia)}>Qualquer dia</Link>
          {busyDays.map(([d, n]) => (
            <Link key={d} href={href({ dia: d })} className={chip(dia === d)}>{d.split("-").reverse().join("/")} · {n}</Link>
          ))}
        </nav>
      )}
      {memories.length ? (
        <SelectableMemories
          albums={albums}
          items={memories.map((m) => ({ id: m.id, card: <MemoryCard memory={m} href={`/admin/memorias/${m.id}`} showStatus showVisibility /> }))}
        />
      ) : (
        <EmptyState title="Nenhuma memória neste filtro" />
      )}
    </>
  );
}
