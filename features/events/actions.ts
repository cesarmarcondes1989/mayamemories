"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/permissions/viewer";
import { friendlyError, type ActionResult } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { signatureMatchesDeclared } from "@/lib/storage/signature";
import { signMediaPaths } from "@/lib/storage/media";
import { EVENT_KINDS, FRAMES, MOTIFS, PALETTES, isKey } from "@/lib/event-theme";

// Eventos do baú ("1 ano", "Chá bar"…). O banco confere o admin de novo.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function fail(error: unknown): never {
  redirect(`/admin/eventos?erro=${encodeURIComponent(friendlyError(error))}`);
}
function eventId(formData: FormData): string {
  const v = String(formData.get("eventId") ?? "");
  if (!UUID.test(v)) fail("invalid id");
  return v;
}
function fields(formData: FormData) {
  const date = String(formData.get("eventDate") ?? "");
  return {
    name: String(formData.get("name") ?? "").trim().slice(0, 80),
    date: DATE.test(date) ? date : null,
    description: String(formData.get("description") ?? "").trim().slice(0, 1000) || null,
  };
}

export async function createEvent(formData: FormData) {
  const viewer = await requireAdmin();
  const f = fields(formData);
  if (!f.name) fail("Dê um nome ao evento.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_event", {
    p_vault_id: viewer.vault.id,
    p_name: f.name,
    p_event_date: f.date,
    p_description: f.description,
  });
  if (error) fail(error);
  const created = (data as { id: string }).id;
  // Tipo do evento (festa, aniversário, viagem…) já com as cores, tema e moldura sugeridos
  const kind = isKey(EVENT_KINDS, formData.get("kind")) ? (formData.get("kind") as keyof typeof EVENT_KINDS) : null;
  if (kind) {
    const d = EVENT_KINDS[kind];
    await supabase.from("vault_events").update({ kind, palette: d.palette, motif: d.motif, frame_style: d.frame }).eq("id", created);
  }
  // Já nasce com um token de mesa, pronto para gravar no NFC ou virar QR
  if (formData.get("tableToken") === "on") {
    await supabase.rpc("admin_create_nfc_token", {
      p_vault_id: viewer.vault.id,
      p_person_id: null,
      p_label: "Mesa",
      p_invitation_id: null,
      p_activate: true,
      p_event_id: created,
    });
  }
  revalidatePath("/admin/eventos");
  redirect(kind ? `/admin/eventos/${created}?novo=1` : "/admin/eventos?criado=1");
}

export async function updateEvent(formData: FormData) {
  await requireAdmin();
  const f = fields(formData);
  if (!f.name) fail("Dê um nome ao evento.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("vault_events")
    .update({ name: f.name, event_date: f.date, description: f.description })
    .eq("id", eventId(formData));
  if (error) fail(error);
  revalidatePath("/admin/eventos");
  redirect("/admin/eventos?salvo=1");
}

export async function setEventStatus(formData: FormData) {
  await requireAdmin();
  const status = String(formData.get("status"));
  if (!["open", "closed", "archived"].includes(status)) fail("invalid status");
  const supabase = await createClient();
  const { error } = await supabase.from("vault_events").update({ status }).eq("id", eventId(formData));
  if (error) fail(error);
  revalidatePath("/admin/eventos");
  redirect("/admin/eventos?salvo=1");
}

export async function createTableToken(formData: FormData) {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_nfc_token", {
    p_vault_id: viewer.vault.id,
    p_person_id: null,
    p_label: String(formData.get("label") ?? "").trim().slice(0, 120) || "Mesa",
    p_invitation_id: null,
    p_activate: true,
    p_event_id: eventId(formData),
  });
  if (error) fail(error);
  revalidatePath("/admin/eventos");
  revalidatePath("/admin/tokens");
  revalidatePath("/admin/qr");
  redirect(formData.get("returnTo") === "/admin/qr" ? "/admin/qr?criado=1" : "/admin/eventos?token=1");
}

/** Personalização da festa/viagem (cores, tema, moldura, textos, capa, o que aceitar). */
export async function updateEventLook(formData: FormData) {
  const viewer = await requireAdmin();
  const id = eventId(formData);
  const back = (q: string) => redirect(`/admin/eventos/${id}?${q}`);
  const pick = <T extends object>(obj: T, k: string, fallback: keyof T) => (isKey(obj, formData.get(k)) ? (formData.get(k) as keyof T) : fallback);
  const text = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max) || null;
  const f = fields(formData);
  if (!f.name) back(`erro=${encodeURIComponent("Dê um nome ao evento.")}`);
  const cover = String(formData.get("cover") ?? "");
  const supabase = await createClient();
  const { error } = await supabase
    .from("vault_events")
    .update({
      name: f.name,
      event_date: f.date,
      description: f.description,
      kind: pick(EVENT_KINDS, "kind", "party"),
      subtitle: text("subtitle", 140),
      palette: pick(PALETTES, "palette", "rosa"),
      motif: pick(MOTIFS, "motif", "confete"),
      frame_style: pick(FRAMES, "frame", "polaroid"),
      frame_text: text("frameText", 60),
      cover_memory_id: UUID.test(cover) ? cover : null,
      allow_photo: formData.get("allowPhoto") === "on",
      allow_video: formData.get("allowVideo") === "on",
      allow_audio: formData.get("allowAudio") === "on",
      allow_letter: formData.get("allowLetter") === "on",
      auto_approve: formData.get("autoApprove") === "on",
    })
    .eq("id", id)
    .eq("vault_id", viewer.vault.id);
  if (error) back(`erro=${encodeURIComponent(friendlyError(error))}`);
  revalidatePath("/admin/eventos");
  revalidatePath(`/festa/${id}`);
  back("salvo=1");
}

/**
 * Foto da festa enviada pelo anfitrião (já reduzida no aparelho). Fica no
 * bucket privado e aparece pequena na entrada dos convidados e no topo.
 */
export async function uploadEventCover(eventIdValue: string, formData: FormData): Promise<ActionResult<{ url: string }>> {
  const viewer = await requireAdmin();
  if (!UUID.test(eventIdValue)) return { ok: false, error: "Evento inválido." };
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Escolha uma foto." };
  if (file.size > 900 * 1024) return { ok: false, error: "A foto ficou grande demais. Tente outra." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!signatureMatchesDeclared(bytes.slice(0, 64), "image/jpeg")) return { ok: false, error: "Use uma foto (JPG)." };

  const supabase = await createClient();
  const { data: ev } = await supabase.from("vault_events").select("id, cover_path").eq("id", eventIdValue).eq("vault_id", viewer.vault.id).maybeSingle();
  if (!ev) return { ok: false, error: "Evento não encontrado." };
  const admin = createAdminClient();
  const path = `${viewer.vault.id}/eventos/${ev.id}/capa-${Date.now()}.jpg`;
  const { error: upError } = await admin.storage.from("memories").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  if (upError) return { ok: false, error: friendlyError(upError) };
  const { error } = await supabase.from("vault_events").update({ cover_path: path }).eq("id", ev.id).eq("vault_id", viewer.vault.id);
  if (error) {
    await admin.storage.from("memories").remove([path]);
    return { ok: false, error: /column/i.test(error.message) ? "Aplique a migração 026 no Supabase para usar a foto da festa." : friendlyError(error) };
  }
  const old = (ev as { cover_path?: string | null }).cover_path;
  if (old) await admin.storage.from("memories").remove([old]);
  revalidatePath(`/admin/eventos/${ev.id}`);
  revalidatePath(`/festa/${ev.id}`);
  const urls = await signMediaPaths(admin, [path]);
  return { ok: true, data: { url: urls[path] ?? "" } };
}

export async function removeEventCover(eventIdValue: string): Promise<ActionResult> {
  const viewer = await requireAdmin();
  if (!UUID.test(eventIdValue)) return { ok: false, error: "Evento inválido." };
  const supabase = await createClient();
  const { data: ev } = await supabase.from("vault_events").select("id, cover_path").eq("id", eventIdValue).eq("vault_id", viewer.vault.id).maybeSingle();
  const old = (ev as { cover_path?: string | null } | null)?.cover_path;
  if (!ev || !old) return { ok: true, data: undefined };
  const { error } = await supabase.from("vault_events").update({ cover_path: null }).eq("id", ev.id).eq("vault_id", viewer.vault.id);
  if (error) return { ok: false, error: friendlyError(error) };
  await createAdminClient().storage.from("memories").remove([old]);
  revalidatePath(`/admin/eventos/${ev.id}`);
  return { ok: true, data: undefined };
}

/** Dono da conta: tira uma festa de dentro deste baú e transforma num baú próprio. */
export async function splitEventToVault(formData: FormData) {
  await requireAdmin();
  const id = eventId(formData);
  const name = String(formData.get("name") ?? "festa");
  const base =
    name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "festa";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_move_event_to_vault", { p_event: id, p_slug: `${base}-${Math.random().toString(36).slice(2, 6)}` });
  if (error) {
    fail(
      /vault limit/i.test(error.message)
        ? "Seu plano não permite mais um baú. Fale com a gente para liberar."
        : /only the account owner/i.test(error.message)
          ? "Só o dono da conta pode separar uma festa."
          : error,
    );
  }
  revalidatePath("/admin/eventos");
  redirect(`/baus/${data as string}?para=admin`);
}
