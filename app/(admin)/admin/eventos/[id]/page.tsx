import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { EVENT_PAGE_SELECT, coverUrl, toLook, type EventPage } from "@/features/events/look";
import { updateEventLook } from "@/features/events/actions";
import { attachMediaUrls, type MemoryRow } from "@/features/memories/queries";
import { LookEditor } from "@/components/events/look-editor";
import { Alert, PageHeader } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Personalizar evento" };

export default async function EventLookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string; erro?: string; novo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("vault_events").select(EVENT_PAGE_SELECT).eq("id", id).eq("vault_id", viewer.vault.id).maybeSingle();
  if (error && /column/i.test(error.message)) {
    return <Alert tone="warn">A personalização ainda não está ativa no banco. Aplique a migration 019 no Supabase.</Alert>;
  }
  const ev = data as EventPage | null;
  if (!ev) notFound();
  const look = toLook(ev);

  // Fotos do evento para escolher a capa
  const { data: photos } = await supabase
    .from("memories")
    .select("id, media_assets(id, media_type, storage_path, mime_type, processing_status, position)")
    .eq("event_id", ev.id)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(40);
  const signed = await attachMediaUrls((photos ?? []) as unknown as MemoryRow[], { firstOnly: true });
  // Só a foto que o anfitrião subiu (sem cair na do álbum)
  const uploadedCover = await coverUrl(viewer.vault.id, null, ev.id);
  const choices = signed.flatMap((m) => {
    const a = m.media_assets.find((x) => x.media_type === "image" && x.url);
    return a ? [{ memoryId: m.id, url: a.url! }] : [];
  });

  return (
    <>
      <PageHeader
        eyebrow="Festa e viagem"
        title="Personalizar"
        description="Cores, tema, moldura das fotos e o recado de boas-vindas. Tudo aparece para quem escanear o QR, no álbum e no telão."
      />
      <p className="mb-4 flex flex-wrap gap-4 text-sm">
        <Link href="/admin/eventos" className="text-taupe underline underline-offset-4">← Eventos</Link>
        <Link href={`/festa/${ev.id}`} className="text-rose-deep underline underline-offset-4">Ver o álbum</Link>
        <Link href={`/festa/${ev.id}/telao`} className="text-rose-deep underline underline-offset-4">Abrir o telão</Link>
      </p>
      {sp.novo && <div className="mb-4"><Alert tone="success" title="Pronto! Seu evento e o QR já existem.">Personalize abaixo e imprima o QR em Eventos.</Alert></div>}
      {sp.salvo && <div className="mb-4"><Alert tone="success">Personalização salva.</Alert></div>}
      {sp.erro && <div className="mb-4"><Alert tone="error">{sp.erro}</Alert></div>}
      <LookEditor uploadedCover={uploadedCover}
        action={updateEventLook}
        photos={choices}
        initial={{
          eventId: ev.id,
          name: ev.name,
          date: ev.event_date ?? "",
          subtitle: ev.subtitle ?? "",
          welcome: ev.description ?? "",
          kind: look.kind,
          palette: look.palette,
          motif: look.motif,
          frame: look.frame,
          frameText: ev.frame_text ?? "",
          cover: ev.cover_memory_id,
          allowPhoto: ev.allow_photo,
          allowVideo: ev.allow_video,
          allowAudio: ev.allow_audio,
          allowLetter: ev.allow_letter,
          autoApprove: ev.auto_approve,
        }}
      />
    </>
  );
}
