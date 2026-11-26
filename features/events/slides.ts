"use server";

import { requireMember } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { MEMORY_SELECT, attachMediaUrls, type MemoryRow } from "@/features/memories/queries";

export type Slide = { id: string; kind: "photo" | "letter"; url?: string; text?: string; author: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fotos e recados aprovados do evento, mais novos primeiro (o telão pergunta de tempos em tempos). */
export async function eventSlides(eventId: string): Promise<Slide[]> {
  if (!UUID.test(eventId)) return [];
  await requireMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("memories")
    .select(MEMORY_SELECT)
    .eq("event_id", eventId)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(80);
  const rows = await attachMediaUrls((data ?? []) as unknown as MemoryRow[]);
  const out: Slide[] = [];
  for (const m of rows) {
    const author = m.author?.display_name ?? "Alguém";
    for (const a of m.media_assets) if (a.media_type === "image" && a.url) out.push({ id: a.id, kind: "photo", url: a.url, author });
    if (!m.media_assets.length && m.description) out.push({ id: m.id, kind: "letter", text: m.description.slice(0, 400), author });
  }
  return out;
}
