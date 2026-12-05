import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, PageHeader } from "@/components/ui/misc";
import { formatDate, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

type VaultRow = {
  vault_id: string; title: string; subject_name: string; kind: string; status: string; is_demo: boolean; created_at: string;
  account_id: string | null; account_name: string | null; owner_name: string | null; owner_email: string | null; plan_key: string | null;
  people: number; memories: number; events: number; last_activity: string | null; event_names?: string | null;
};
type Signup = {
  profile_id: string; display_name: string; email: string | null; created_at: string; last_seen_at: string | null;
  via: string; owns_vaults: number; member_vaults: number; account_id: string | null;
};

/** Todos os baús da plataforma (só números) e quem se cadastrou — inclusive quem ficou sem baú. */
export default async function AllVaultsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePlatformAdmin();
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: vaults, error }, { data: signups }] = await Promise.all([
    supabase.rpc("platform_all_vaults", { p_query: q.trim() || null, p_limit: 500 }),
    supabase.rpc("platform_recent_signups", { p_days: 60 }),
  ]);
  const rows = (vaults ?? []) as VaultRow[];
  const people = ((signups ?? []) as Signup[]).filter((p) => !q || `${p.email} ${p.display_name}`.toLowerCase().includes(q.toLowerCase()));
  const withoutVault = people.filter((p) => p.owns_vaults === 0 && p.via === "signup");

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Visão completa" title="Todos os baús" description="Cada baú da plataforma, de qualquer conta, e os cadastros dos últimos 60 dias. Só números: o conteúdo das famílias continua privado." />
      {error && <Alert tone="warn">Aplique a migração 029 no Supabase para ver esta página.</Alert>}
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por baú, festa, e-mail ou nome do cliente" className="h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-[15px]" />
        <button className="h-11 rounded-full bg-rose-deep px-5 font-semibold text-white">Buscar</button>
      </form>

      {withoutVault.length > 0 && (
        <Card className="border-amber/40 p-5">
          <h2 className="text-2xl">⚠ Se cadastraram e estão sem baú</h2>
          <p className="mt-1 text-sm text-taupe">
            Normalmente é quem já tinha conta (ex.: entrou como convidado numa festa) e tentou se cadastrar de novo: o cadastro só manda um link de acesso.
            Oriente a pessoa a entrar e tocar em “＋ Novo baú”.
          </p>
          <ul className="mt-3 divide-y divide-line text-[15px]">
            {withoutVault.map((p) => (
              <li key={p.profile_id} className="flex flex-wrap justify-between gap-2 py-2">
                <span><strong>{p.display_name}</strong> · {p.email ?? "sem e-mail"}</span>
                <span className="text-sm text-taupe">cadastro {formatDate(p.created_at)} · participa de {p.member_vaults} baú(s)</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section>
        <h2 className="mb-3 text-3xl">Baús ({rows.length})</h2>
        <div className="space-y-2">
          {rows.map((v) => (
            <Card key={v.vault_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {v.kind === "event" ? "🎉" : "🧸"} {v.title}{" "}
                  {v.is_demo && <Badge tone="neutral">demo</Badge>} {v.status !== "active" && <Badge tone="neutral">{v.status === "archived" ? "arquivado" : "só leitura"}</Badge>}
                </p>
                <p className="text-sm text-taupe">
                  {v.owner_name ?? "sem dono"} · {v.owner_email ?? "—"} · plano {v.plan_key ?? "—"} · criado {formatDateTime(v.created_at)}
                </p>
                {v.event_names && <p className="text-sm">🎉 Festas e álbuns dentro: <strong>{v.event_names}</strong></p>}
                <p className="text-xs text-taupe">{v.people} pessoas · {v.memories} memórias · {v.events} festas/álbuns{v.last_activity ? ` · última memória ${formatDate(v.last_activity)}` : ""}</p>
              </div>
              {v.account_id && (
                <Link href={`/plataforma/clientes/${v.account_id}`} className="inline-flex h-10 items-center rounded-full border border-rose/70 px-4 text-sm font-semibold text-rose-deep">
                  Ficha do cliente →
                </Link>
              )}
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-3xl">Cadastros e logins recentes (60 dias)</h2>
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-paper">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-taupe">
              <tr><th className="px-4 py-2">Pessoa</th><th className="px-4 py-2">Como entrou</th><th className="px-4 py-2">Baús próprios</th><th className="px-4 py-2">Participa de</th><th className="px-4 py-2">Desde</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {people.map((p) => (
                <tr key={p.profile_id}>
                  <td className="px-4 py-2"><strong>{p.display_name}</strong><span className="block text-xs text-taupe">{p.email ?? "—"}</span></td>
                  <td className="px-4 py-2">{p.via === "signup" ? "cadastro no site" : p.via === "nfc" ? "ursinho/QR" : p.via}</td>
                  <td className="px-4 py-2">{p.owns_vaults}</td>
                  <td className="px-4 py-2">{p.member_vaults}</td>
                  <td className="px-4 py-2 text-taupe">{formatDate(p.created_at)}</td>
                  <td className="px-4 py-2">{p.account_id && <Link href={`/plataforma/clientes/${p.account_id}`} className="text-rose-deep underline underline-offset-4">ficha</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
