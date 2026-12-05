"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/permissions/viewer";
import { friendlyError } from "@/lib/errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["free", "trial", "active", "past_due", "canceled"];

/** Plano, situação, validade e notas internas de um cliente. O banco exige o dono com 2 fatores. */
export async function saveCustomerPlan(formData: FormData) {
  await requirePlatformAdmin();
  const account = String(formData.get("account") ?? "");
  if (!UUID.test(account)) redirect("/plataforma/clientes");
  const back = (q: string) => redirect(`/plataforma/clientes/${account}?${q}`);
  const plan = String(formData.get("plan") ?? "");
  const status = String(formData.get("status") ?? "");
  const until = String(formData.get("until") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_set_account", {
    p_account: account,
    p_plan_key: /^[a-z0-9_]{2,30}$/.test(plan) ? plan : null,
    p_status: STATUSES.includes(status) ? status : "free",
    p_until: /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : null,
    p_notes: String(formData.get("notes") ?? "").slice(0, 4000),
  });
  if (error) back(`erro=${encodeURIComponent(friendlyError(error))}`);
  revalidatePath("/plataforma/clientes");
  back("salvo=1");
}

/** Ativo, só leitura (ninguém envia; ex.: inadimplente) ou arquivado. */
export async function setCustomerVaultStatus(formData: FormData) {
  await requirePlatformAdmin();
  const account = String(formData.get("account") ?? "");
  const vault = String(formData.get("vault") ?? "");
  const status = String(formData.get("op") ?? "");
  if (!UUID.test(account) || !UUID.test(vault)) redirect("/plataforma/clientes");
  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_set_vault_status", { p_vault: vault, p_status: status });
  if (error) redirect(`/plataforma/clientes/${account}?erro=${encodeURIComponent(friendlyError(error))}`);
  revalidatePath(`/plataforma/clientes/${account}`);
  redirect(`/plataforma/clientes/${account}?salvo=1`);
}

/**
 * Exclui o cliente de vez: baús (com memórias, pessoas, eventos), conta,
 * arquivos e os logins de quem só existia ali. Confirmação: o e-mail do dono.
 * O banco confere de novo (dono da plataforma com 2 fatores, nunca a própria conta).
 */
export async function deleteCustomer(formData: FormData) {
  await requirePlatformAdmin();
  const account = String(formData.get("account") ?? "");
  if (!UUID.test(account)) redirect("/plataforma/clientes");
  const confirm = String(formData.get("confirm") ?? "").trim();
  const admin = createAdminClient();

  // Arquivos dos baús desta conta (apagados depois que o banco confirmar)
  const { data: vaults } = await admin.from("vaults").select("id").eq("account_id", account);
  const ids = (vaults ?? []).map((v) => v.id);
  const paths: string[] = [];
  for (let from = 0; ids.length; from += 1000) {
    const { data } = await admin.from("media_assets").select("storage_path").in("vault_id", ids).range(from, from + 999);
    paths.push(...(data ?? []).map((a) => a.storage_path));
    if (!data || data.length < 1000) break;
  }

  const supabase = await createClient();
  const { data: logins, error } = await supabase.rpc("platform_delete_account", { p_account: account, p_confirm: confirm });
  if (error) {
    const msg = /confirmation/i.test(error.message) ? "O e-mail digitado não confere com o do cliente." : friendlyError(error);
    redirect(`/plataforma/clientes/${account}?erro=${encodeURIComponent(msg)}#excluir`);
  }

  for (let k = 0; k < paths.length; k += 1000) {
    const { error: rmError } = await admin.storage.from("memories").remove(paths.slice(k, k + 1000));
    if (rmError) console.error("[plataforma] excluir arquivos:", rmError.message);
  }
  for (const row of (logins ?? []) as Array<{ deleted_auth_user_id: string }>) {
    const { error: authError } = await admin.auth.admin.deleteUser(row.deleted_auth_user_id);
    if (authError) console.error("[plataforma] excluir login:", authError.message);
  }
  revalidatePath("/plataforma/clientes");
  redirect(`/plataforma/clientes?excluido=${paths.length}`);
}

/** Transforma uma festa de dentro de um baú em um baú próprio (mesma conta). */
export async function moveEventToVault(formData: FormData) {
  await requirePlatformAdmin();
  const account = String(formData.get("account") ?? "");
  const eventId = String(formData.get("event") ?? "");
  const name = String(formData.get("name") ?? "festa");
  if (!UUID.test(account) || !UUID.test(eventId)) redirect("/plataforma/clientes");
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "festa";
  const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_move_event_to_vault", { p_event: eventId, p_slug: slug });
  if (error) redirect(`/plataforma/clientes/${account}?erro=${encodeURIComponent(friendlyError(error))}`);
  revalidatePath(`/plataforma/clientes/${account}`);
  redirect(`/plataforma/clientes/${account}?movida=1`);
}
