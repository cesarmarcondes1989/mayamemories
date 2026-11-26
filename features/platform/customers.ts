import "server-only";
import { createClient } from "@/lib/supabase/server";

// Clientes da plataforma: só números de uso (o banco nunca devolve conteúdo das famílias).

export type CustomerRow = {
  account_id: string;
  account_name: string;
  owner_name: string | null;
  owner_email: string | null;
  created_at: string;
  plan_key: string | null;
  plan_status: "free" | "trial" | "active" | "past_due" | "canceled";
  plan_until: string | null;
  vaults: number;
  child_vaults: number;
  event_vaults: number;
  archived_vaults: number;
  people: number;
  memories: number;
  storage_bytes: number;
  last_activity: string | null;
};

export type CustomerVault = {
  id: string;
  title: string;
  slug: string;
  kind: "child" | "event";
  status: "active" | "read_only" | "archived";
  created_at: string;
  people: number;
  guests: number;
  admins: number;
  memories: number;
  pending: number;
  photos: number;
  videos: number;
  audios: number;
  storage_bytes: number;
  events: number;
  tokens: number;
  last_memory_at: string | null;
  last_seen_at: string | null;
  monthly: Array<{ month: string; n: number }>;
};

export type CustomerDetail = {
  account: {
    id: string;
    name: string;
    created_at: string;
    plan_key: string | null;
    plan_status: CustomerRow["plan_status"];
    plan_until: string | null;
    owner_name: string | null;
    owner_email: string | null;
    owner_last_seen: string | null;
    notes: string;
  };
  vaults: CustomerVault[];
};

export const PLAN_STATUS = {
  free: { label: "Grátis", tone: "neutral" },
  trial: { label: "Teste", tone: "pending" },
  active: { label: "Pagando", tone: "ok" },
  past_due: { label: "Em atraso", tone: "rose" },
  canceled: { label: "Cancelado", tone: "neutral" },
} as const;

export async function listCustomers(query?: string): Promise<{ rows: CustomerRow[]; missing: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_customers", { p_query: query?.slice(0, 80) || null, p_limit: 500 });
  if (error) {
    console.error("[plataforma] clientes", error.message);
    return { rows: [], missing: /function|does not exist|schema cache/i.test(error.message) };
  }
  return { rows: (data ?? []) as CustomerRow[], missing: false };
}

export async function getCustomer(accountId: string): Promise<CustomerDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_customer", { p_account: accountId });
  if (error) console.error("[plataforma] cliente", error.message);
  return (data as CustomerDetail | null) ?? null;
}
