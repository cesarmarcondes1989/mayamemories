import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EVENT_KINDS, type EventKind } from "@/lib/event-theme";

/**
 * Baú de festa/viagem recém-criado: já ganha o evento e o QR de mesa, para o
 * anfitrião só personalizar e imprimir. Roda como o próprio admin do baú.
 */
export async function createFirstEvent(
  supabase: SupabaseClient,
  vaultId: string,
  input: { name: string; date: string | null; kind: EventKind },
): Promise<string | null> {
  const { data, error } = await supabase.rpc("admin_create_event", { p_vault_id: vaultId, p_name: input.name.slice(0, 80), p_event_date: input.date, p_description: null });
  if (error || !data) return null;
  const id = (data as { id: string }).id;
  const d = EVENT_KINDS[input.kind];
  await supabase.from("vault_events").update({ kind: input.kind, palette: d.palette, motif: d.motif, frame_style: d.frame }).eq("id", id);
  await supabase.rpc("admin_create_nfc_token", { p_vault_id: vaultId, p_person_id: null, p_label: "QR da festa", p_invitation_id: null, p_activate: true, p_event_id: id });
  return id;
}
