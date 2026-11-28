import type { Metadata } from "next";
import { pageTitle } from "@/lib/page-title";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { MEMORY_SELECT, attachMediaUrls, type MemoryRow } from "@/features/memories/queries";
import { KIND_WORDS, coverUrl, getEventPage, toLook } from "@/features/events/look";
import { EventShell } from "@/components/events/event-landing";
import { FramedPhoto } from "@/components/events/framed-photo";
import { ButtonLink } from "@/components/ui/button";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ev = await getEventPage((await params).id);
  return { title: { absolute: pageTitle(ev?.name) } };
}
export const dynamic = "force-dynamic";

/** Álbum da festa/viagem: fotos com a moldura do evento, vídeos, áudios e cartas. */
export default async function EventAlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireMember();
  const ev = await getEventPage(id);
  if (!ev) notFound();
  const look = toLook(ev);
  const words = KIND_WORDS[look.kind];
  const supabase = await createClient();
  const { data } = await supabase
    .from("memories")
    .select(MEMORY_SELECT)
    .eq("event_id", ev.id)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);
  const memories = await attachMediaUrls((data ?? []) as unknown as MemoryRow[]);
  const q = `?evento=${ev.id}`;
  const open = ev.status === "open";

  return (
    <EventShell look={look} cover={await coverUrl(ev.vault_id, ev.cover_memory_id, ev.id)} subtitle={ev.subtitle} eyebrow={words.album} eventId={ev.id}>
      <div className="flex flex-wrap justify-center gap-2">
        {open && <ButtonLink href={`/enviar/foto${q}`}>📸 Enviar</ButtonLink>}
        {open && ev.allow_letter && <ButtonLink href={`/enviar/mensagem${q}`} variant="secondary">💌 Recado</ButtonLink>}
        {viewer.isAdmin && <ButtonLink href={`/festa/${ev.id}/telao`} variant="secondary">📺 Telão</ButtonLink>}
        {viewer.isAdmin && <ButtonLink href={`/admin/eventos/${ev.id}`} variant="ghost">🎨 Personalizar</ButtonLink>}
      </div>
      <p className="mt-4 text-center text-sm text-taupe">
        {memories.length ? `${memories.length} ${memories.length === 1 ? "lembrança" : "lembranças"} guardadas ${words.place}` : "Ainda não chegou nada. Seja o primeiro!"}
      </p>
      <div className="mt-6 space-y-6">
        {memories.map((m) => {
          const author = m.author?.display_name ?? "Alguém";
          const images = m.media_assets.filter((a) => a.media_type === "image" && a.url);
          const others = m.media_assets.filter((a) => a.media_type !== "image" && a.url);
          return (
            <article key={m.id} className="rounded-3xl bg-paper/90 p-4 shadow-[var(--shadow-soft)]">
              {images.map((a) => (
                <FramedPhoto key={a.id} src={a.url!} look={look} actions fileName={`${look.name}-${author}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="mb-3" />
              ))}
              {others.map((a) =>
                a.media_type === "video" ? (
                  <video key={a.id} src={a.url} controls playsInline preload="metadata" className="mb-3 w-full rounded-2xl bg-ink" />
                ) : a.media_type === "audio" ? (
                  <audio key={a.id} src={a.url} controls preload="none" className="mb-3 w-full" />
                ) : null,
              )}
              {m.title && <h2 className="text-3xl">{m.title}</h2>}
              {m.description && <p className="font-hand text-2xl leading-snug whitespace-pre-wrap">{m.description}</p>}
              <p className="mt-1 text-sm text-taupe">por {author}</p>
            </article>
          );
        })}
      </div>
    </EventShell>
  );
}
