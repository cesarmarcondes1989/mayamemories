"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/errors";
import { EVENT_KINDS } from "@/lib/event-theme";
import { purgeMemoryFiles } from "@/features/memories/purge";

// Álbuns: criar e mover memórias em lote. O banco confere o admin de novo.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Cria um álbum só de organizar: sem convidados, sem QR. */
export async function createAlbum(name: string, date?: string | null): Promise<ActionResult<{ id: string }>> {
  const viewer = await requireAdmin();
  const clean = name.trim().slice(0, 80);
  if (!clean) return { ok: false, error: "Dê um nome ao álbum." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_event", {
    p_vault_id: viewer.vault.id,
    p_name: clean,
    p_event_date: date && DATE.test(date) ? date : null,
    p_description: null,
  });
  if (error || !data) return { ok: false, error: friendlyError(error) };
  const id = (data as { id: string }).id;
  const d = EVENT_KINDS.album;
  const { error: kindError } = await supabase
    .from("vault_events")
    .update({ kind: "album", status: "closed", palette: d.palette, motif: d.motif, frame_style: d.frame })
    .eq("id", id);
  if (kindError) return { ok: false, error: friendlyError(kindError) };
  revalidatePath("/admin/eventos");
  return { ok: true, data: { id } };
}

/** Move várias memórias para um álbum ("none" tira de qualquer álbum; "new" cria um). */
export async function moveToAlbum(ids: string[], album: string, newName?: string): Promise<ActionResult<{ moved: number; albumId: string | null }>> {
  const viewer = await requireAdmin();
  const memoryIds = ids.filter((i) => UUID.test(i)).slice(0, 2000);
  if (!memoryIds.length) return { ok: false, error: "Escolha pelo menos uma memória." };
  let target: string | null = null;
  if (album === "new") {
    const created = await createAlbum(newName ?? "");
    if (!created.ok) return created;
    target = created.data.id;
  } else if (album !== "none") {
    if (!UUID.test(album)) return { ok: false, error: "Escolha um álbum." };
    target = album;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_move_to_album", { p_vault: viewer.vault.id, p_memory_ids: memoryIds, p_event: target });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/admin/memorias");
  revalidatePath("/admin/eventos");
  return { ok: true, data: { moved: Number(data ?? 0), albumId: target } };
}

/** Exclui várias memórias de uma vez (com os arquivos). Mesmo caminho do "Excluir" de cada memória. */
export async function deleteMemories(ids: string[]): Promise<ActionResult<{ deleted: number }>> {
  await requireAdmin();
  const memoryIds = ids.filter((i) => UUID.test(i)).slice(0, 500);
  if (!memoryIds.length) return { ok: false, error: "Escolha pelo menos uma memória." };
  const supabase = await createClient();
  let deleted = 0;
  let lastError: unknown = null;
  for (const id of memoryIds) {
    const { error } = await supabase.rpc("moderate_memory", { p_memory_id: id, p_action: "remove", p_note: null });
    if (error) {
      lastError = error;
      continue;
    }
    await purgeMemoryFiles(id);
    deleted++;
  }
  revalidatePath("/admin", "layout");
  if (!deleted && lastError) return { ok: false, error: friendlyError(lastError) };
  return { ok: true, data: { deleted } };
}
