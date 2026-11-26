"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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
