import "server-only";
import { createClient } from "@/lib/supabase/server";
import { EVENT_KINDS, isKey, type EventKind } from "@/lib/event-theme";

// Álbuns do baú: os álbuns "de organizar" (tipo album) e os eventos com convidados.

export type AlbumOption = { id: string; name: string; kind: EventKind; emoji: string; date: string | null; guests: boolean; count: number };

export async function listAlbums(vaultId: string): Promise<AlbumOption[]> {
  const supabase = await createClient();
  const [{ data: events }, { data: counts }] = await Promise.all([
    supabase.from("vault_events").select("id, name, kind, event_date, created_at").eq("vault_id", vaultId).neq("status", "archived").order("created_at", { ascending: false }),
    supabase.from("memories").select("event_id").eq("vault_id", vaultId).not("event_id", "is", null).is("deleted_at", null).limit(20000),
  ]);
  const n = new Map<string, number>();
  for (const c of counts ?? []) n.set(c.event_id as string, (n.get(c.event_id as string) ?? 0) + 1);
  return (events ?? []).map((e) => {
    const kind = (isKey(EVENT_KINDS, e.kind) ? e.kind : "party") as EventKind;
    return { id: e.id, name: e.name, kind, emoji: EVENT_KINDS[kind].emoji, date: e.event_date, guests: kind !== "album", count: n.get(e.id) ?? 0 };
  });
}
