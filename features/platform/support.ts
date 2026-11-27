"use server";

import { randomBytes, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Abre o modo suporte para um baú: registra o motivo (vai para a auditoria do
 * baú) e cria um link de uso único, válido por 3 minutos.
 */
export async function startSupport(formData: FormData) {
  await requirePlatformAdmin();
  const vaultId = String(formData.get("vid") ?? "");
  const accountId = String(formData.get("acc") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  const back = UUID.test(accountId) ? `/plataforma/clientes/${accountId}` : "/plataforma/clientes";
  if (!UUID.test(vaultId)) redirect(`${back}?erro=${encodeURIComponent("Baú inválido.")}`);
  if (reason.length < 5) redirect(`${back}?erro=${encodeURIComponent("Escreva o motivo do acesso (fica registrado para a família).")}`);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_support_start", { p_vault: vaultId, p_reason: reason });
  const row = (Array.isArray(data) ? data[0] : null) as { support_id: string } | null;
  if (error || !row) redirect(`${back}?erro=${encodeURIComponent(friendlyError(error))}`);

  const token = randomBytes(32).toString("hex");
  const { error: tokenError } = await createAdminClient()
    .from("support_sessions")
    .update({ token_hash: createHash("sha256").update(token).digest("hex"), token_expires_at: new Date(Date.now() + 3 * 60_000).toISOString() })
    .eq("id", row.support_id);
  if (tokenError) redirect(`${back}?erro=${encodeURIComponent(friendlyError(tokenError))}`);
  redirect(`${back}?suporte=${token}#suporte`);
}
