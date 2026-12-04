"use server";

import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/features/settings/queries";
import { friendlyError, type ActionResult } from "@/lib/errors";
import { importKey } from "@/lib/import-key";

// Importação em lote pelo dono do baú.

export type ImportContext = {
  /** "nome-sem-extensão|AAAA-MM-DD" do que já está no baú (para pular duplicados). */
  existing: string[];
  /** Quanto o dono já usou neste baú e a cota dele (bytes). */
  usedBytes: number;
  quotaBytes: number;
  /** Espaço do plano da conta (todos os baús) e quanto já foi usado. null = sem limite definido. */
  planBytes: number | null;
  planUsedBytes: number;
  planName: string | null;
  maxFilesPerMemory: number;
  /** Plano ilimitado: sem cota de espaço */
  unlimited: boolean;
};

export async function importContext(): Promise<ImportContext> {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const settings = await getSettings();
  const { data: assets } = await supabase
    .from("media_assets")
    .select("original_filename, size_bytes, created_by_profile_id, memories!inner(occurred_at)")
    .eq("vault_id", viewer.vault.id)
    .eq("processing_status", "ready")
    .limit(50000);
  const rows = (assets ?? []) as unknown as Array<{ original_filename: string | null; size_bytes: number | null; created_by_profile_id: string; memories: { occurred_at: string | null } }>;
  const existing = rows.filter((r) => r.original_filename).map((r) => importKey(r.original_filename!, r.memories?.occurred_at?.slice(0, 10) ?? null));
  const usedBytes = rows.filter((r) => r.created_by_profile_id === viewer.profileId).reduce((a, r) => a + (r.size_bytes ?? 0), 0);

  // Espaço do plano: soma de todos os baús da conta (só números)
  const admin = createAdminClient();
  let planBytes: number | null = null;
  let planUsedBytes = 0;
  let planName: string | null = null;
  const { data: vault } = await admin.from("vaults").select("account_id").eq("id", viewer.vault.id).maybeSingle();
  if (vault?.account_id) {
    const { data: account } = await admin.from("accounts").select("plan_key").eq("id", vault.account_id).maybeSingle();
    const planKey = (account as { plan_key?: string | null } | null)?.plan_key;
    if (planKey) {
      const { data: plan } = await admin.from("plans").select("name, limits").eq("key", planKey).maybeSingle();
      const gb = Number((plan?.limits as { storage_gb?: number } | null)?.storage_gb);
      if (Number.isFinite(gb) && gb > 0) planBytes = gb * 1024 ** 3;
      planName = plan?.name ?? null;
    }
    const { data: vaults } = await admin.from("vaults").select("id").eq("account_id", vault.account_id);
    const ids = (vaults ?? []).map((v) => v.id);
    if (ids.length) {
      const { data: sizes } = await admin.from("media_assets").select("size_bytes").in("vault_id", ids).eq("processing_status", "ready").limit(100000);
      planUsedBytes = (sizes ?? []).reduce((a, r) => a + (r.size_bytes ?? 0), 0);
    }
  }
  const { data: unlimitedData, error: unlimitedError } = await supabase.rpc("vault_unlimited", { p_vault: viewer.vault.id });
  const unlimited = !unlimitedError && unlimitedData === true;
  return {
    unlimited,
    existing,
    usedBytes,
    quotaBytes: unlimited ? Number.MAX_SAFE_INTEGER : settings.limits.max_bytes_per_person,
    planBytes: unlimited ? null : planBytes,
    planUsedBytes,
    planName,
    maxFilesPerMemory: settings.limits.max_files_per_memory,
  };
}

/** Publica a memória importada direto no baú (sem fila e sem avisos). */
export async function importPublish(memoryId: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_import_publish", { p_memory_id: memoryId });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, data: undefined };
}
