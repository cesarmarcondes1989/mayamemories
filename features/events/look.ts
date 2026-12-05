import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signMediaPaths } from "@/lib/storage/media";
import { EVENT_KINDS, FRAMES, MOTIFS, PALETTES, isKey, type EventKind, type EventLook } from "@/lib/event-theme";

// Festa/viagem: o "visual" de um evento (cores, tema, moldura) e o que as
// páginas do convidado, do álbum e do telão precisam saber dele.

export type EventPage = {
  id: string;
  vault_id: string;
  name: string;
  event_date: string | null;
  description: string | null;
  status: "open" | "closed" | "archived";
  kind: EventKind;
  subtitle: string | null;
  palette: string;
  motif: string;
  frame_style: string;
  frame_text: string | null;
  cover_memory_id: string | null;
  allow_photo: boolean;
  allow_video: boolean;
  allow_audio: boolean;
  allow_letter: boolean;
  auto_approve: boolean;
};

export const EVENT_PAGE_SELECT =
  "id, vault_id, name, event_date, description, status, kind, subtitle, palette, motif, frame_style, frame_text, cover_memory_id, allow_photo, allow_video, allow_audio, allow_letter, auto_approve";

type LookSource = Pick<EventPage, "kind" | "name" | "palette" | "motif" | "frame_style" | "frame_text" | "event_date">;

/** Valores sempre válidos, mesmo se a migração 019 ainda não foi aplicada. */
export function toLook(e: Partial<LookSource> & { name: string }): EventLook {
  const kind = isKey(EVENT_KINDS, e.kind) ? e.kind : "party";
  const d = EVENT_KINDS[kind];
  return {
    kind,
    name: e.name,
    palette: isKey(PALETTES, e.palette) ? e.palette : d.palette,
    motif: isKey(MOTIFS, e.motif) ? e.motif : d.motif,
    frame: isKey(FRAMES, e.frame_style) ? e.frame_style : d.frame,
    frameText: e.frame_text ?? "",
    date: e.event_date ?? null,
  };
}

/** Evento que a pessoa enxerga (RLS: família vê todos; convidado, o dele). */
export async function getEventPage(eventId: string): Promise<EventPage | null> {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("vault_events").select(EVENT_PAGE_SELECT).eq("id", eventId).maybeSingle();
  return (data as EventPage | null) ?? null;
}

/**
 * Endereço (assinado, 1 h) da foto de capa. Usa o service role porque a página
 * do QR é vista antes de a pessoa entrar; quem chama já validou o evento.
 */
export async function coverUrl(vaultId: string, coverMemoryId: string | null, eventId?: string | null): Promise<string | null> {
  const admin = createAdminClient();
  // Foto que o anfitrião subiu tem prioridade (ignora banco sem a migração 026)
  if (eventId) {
    const { data: ev } = await admin.from("vault_events").select("cover_path").eq("id", eventId).eq("vault_id", vaultId).maybeSingle();
    const path = (ev as { cover_path?: string | null } | null)?.cover_path;
    if (path) {
      const urls = await signMediaPaths(admin, [path]);
      if (urls[path]) return urls[path];
    }
  }
  if (!coverMemoryId) return null;
  const { data } = await admin
    .from("media_assets")
    .select("storage_path")
    .eq("memory_id", coverMemoryId)
    .eq("vault_id", vaultId)
    .eq("media_type", "image")
    .eq("processing_status", "ready")
    .order("position")
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const urls = await signMediaPaths(admin, [data.storage_path]);
  return urls[data.storage_path] ?? null;
}

export const KIND_WORDS: Record<EventKind, { enter: string; album: string; place: string }> = {
  party: { enter: "Entrar na festa 🎉", album: "Álbum da festa", place: "na festa" },
  birthday: { enter: "Entrar na festa 🎂", album: "Álbum do aniversário", place: "no aniversário" },
  wedding: { enter: "Entrar no casamento 💍", album: "Álbum do casamento", place: "no casamento" },
  trip: { enter: "Entrar na viagem ✈️", album: "Diário da viagem", place: "na viagem" },
  other: { enter: "Entrar ♡", album: "Álbum", place: "aqui" },
  album: { enter: "Abrir o álbum", album: "Álbum", place: "aqui" },
};

/** Capa do baú de festa (primeiro evento aberto), para o topo das telas. */
export async function vaultEventCover(vaultId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("vault_events")
    .select("id, cover_memory_id")
    .eq("vault_id", vaultId)
    .neq("status", "archived")
    .neq("kind", "album")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!ev) return null;
  return coverUrl(vaultId, ev.cover_memory_id, ev.id);
}

/** Cor do site num baú de festa: a paleta escolhida para a festa principal. */
export async function vaultEventPalette(vaultId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("vault_events")
    .select("palette")
    .eq("vault_id", vaultId)
    .neq("kind", "album")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  const palette = (data as { palette?: string } | null)?.palette;
  return palette && isKey(PALETTES, palette) ? palette : null;
}
