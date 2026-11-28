import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MemoryStats } from "@/lib/nudges";

export async function getMyStats(vaultId: string): Promise<MemoryStats | null> {
  const supabase = await createClient();
  const [{ data, error }, { data: vault }] = await Promise.all([
    supabase.rpc("my_memory_stats", { p_vault_id: vaultId }),
    supabase.from("vaults").select("kind").eq("id", vaultId).maybeSingle(),
  ]);
  if (error || !data) return null;
  return { ...(data as MemoryStats), vault_kind: vault?.kind === "event" ? "event" : "child" };
}
