import Link from "next/link";
import { getAllPlans } from "@/features/plans/queries";
import { PLAN_STATUS, listCustomers } from "@/features/platform/customers";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { formatBytes, formatDate } from "@/lib/format";
import { cn } from "@/components/ui/cn";

export const metadata = { title: "Clientes" };

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; situacao?: string; excluido?: string }> }) {
  const sp = await searchParams;
  const [{ rows, missing }, plans] = await Promise.all([listCustomers(sp.q), getAllPlans()]);
  const plan = new Map(plans.map((p) => [p.key, p]));
  const filtered = sp.situacao && sp.situacao in PLAN_STATUS ? rows.filter((r) => r.plan_status === sp.situacao) : rows;

  const paying = rows.filter((r) => r.plan_status === "active");
  const mrr = paying.reduce((acc, r) => {
    const p = r.plan_key ? plan.get(r.plan_key) : null;
    return acc + (p?.billing === "subscription" ? (p.price_monthly_cents ?? 0) : 0);
  }, 0);
  const stats = [
    { label: "Clientes", value: String(rows.length) },
    { label: "Pagando", value: String(paying.length) },
    { label: "Em atraso", value: String(rows.filter((r) => r.plan_status === "past_due").length) },
    { label: "Receita mensal (assinaturas)", value: money(mrr) },
    { label: "Espaço usado", value: formatBytes(rows.reduce((a, r) => a + Number(r.storage_bytes), 0)) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Negócio" title="Clientes" description="Quem usa o produto, em qual plano e quanto usa. Só números: o conteúdo das famílias continua privado." />
      {sp.excluido !== undefined && <Alert tone="success">Cliente excluído, com todos os dados{Number(sp.excluido) > 0 ? ` e ${sp.excluido} arquivos` : ""}.</Alert>}
      {missing && <Alert tone="warn">A área de clientes ainda não está ativa no banco. Aplique a migration 020 no Supabase.</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs font-semibold tracking-wide text-taupe uppercase">{s.label}</p>
            <p className="mt-1 text-2xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      <form className="flex flex-wrap gap-2" action="/plataforma/clientes">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nome ou e-mail" className="h-11 min-w-56 flex-1 rounded-full border border-line bg-paper px-4 text-[15px]" />
        <select name="situacao" defaultValue={sp.situacao ?? ""} className="h-11 rounded-full border border-line bg-paper px-4 text-[15px]">
          <option value="">Todas as situações</option>
          {Object.entries(PLAN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button className="h-11 rounded-full bg-rose-deep px-5 font-semibold text-white">Filtrar</button>
      </form>

      {filtered.length === 0 ? (
        <EmptyState title="Nenhum cliente encontrado">{sp.q ? "Tente outra busca." : "Quando alguém criar um baú, aparece aqui."}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line bg-paper">
          <table className="w-full min-w-[820px] text-left text-[15px]">
            <thead className="border-b border-line text-xs tracking-wide text-taupe uppercase">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Baús</th>
                <th className="px-4 py-3 text-right">Pessoas</th>
                <th className="px-4 py-3 text-right">Memórias</th>
                <th className="px-4 py-3 text-right">Espaço</th>
                <th className="px-4 py-3">Última atividade</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const st = PLAN_STATUS[r.plan_status] ?? PLAN_STATUS.free;
                return (
                  <tr key={r.account_id} className="border-b border-line/70 last:border-0 hover:bg-cream">
                    <td className="px-4 py-3">
                      <Link href={`/plataforma/clientes/${r.account_id}`} className="font-semibold text-rose-deep hover:underline">
                        {r.owner_name || r.account_name}
                      </Link>
                      <span className="block text-xs text-taupe">{r.owner_email ?? "sem e-mail"} · desde {formatDate(r.created_at)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-medium">{(r.plan_key && plan.get(r.plan_key)?.name) ?? "—"}</span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {r.child_vaults > 0 && <span className="mr-2">🧸 {r.child_vaults}</span>}
                      {r.event_vaults > 0 && <span className="mr-2">🎉 {r.event_vaults}</span>}
                      {r.archived_vaults > 0 && <span className="text-taupe">({r.archived_vaults} arquivado)</span>}
                      {r.vaults === 0 && <span className="text-taupe">nenhum</span>}
                    </td>
                    <td className="px-4 py-3 text-right">{r.people}</td>
                    <td className="px-4 py-3 text-right">{r.memories}</td>
                    <td className="px-4 py-3 text-right">{formatBytes(Number(r.storage_bytes))}</td>
                    <td className={cn("px-4 py-3 text-sm", !r.last_activity && "text-taupe")}>{r.last_activity ? formatDate(r.last_activity) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
