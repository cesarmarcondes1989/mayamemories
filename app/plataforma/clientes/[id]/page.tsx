import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllPlans } from "@/features/plans/queries";
import { PLAN_STATUS, getCustomer, type CustomerVault } from "@/features/platform/customers";
import { deleteCustomer, moveEventToVault, saveCustomerPlan, setCustomerVaultStatus } from "@/features/platform/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { startSupport } from "@/features/platform/support";
import { SupportLink } from "@/components/support/support-link";
import { publicEnv } from "@/lib/env";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/misc";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatBytes, formatDate, formatDateTime } from "@/lib/format";
import { priceLabel } from "@/lib/plans";

export const metadata = { title: "Cliente" };

const VAULT_STATUS = {
  active: { label: "Ativo", tone: "ok" },
  read_only: { label: "Só leitura", tone: "pending" },
  archived: { label: "Arquivado", tone: "neutral" },
} as const;
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function Activity({ monthly }: { monthly: CustomerVault["monthly"] }) {
  const max = Math.max(1, ...monthly.map((m) => m.n));
  return (
    <div className="flex h-24 items-end gap-2" role="img" aria-label="Memórias por mês nos últimos 6 meses">
      {monthly.map((m) => (
        <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs text-taupe">{m.n}</span>
          <div className="w-full rounded-t-md bg-rose-deep/80" style={{ height: `${Math.max(3, (m.n / max) * 56)}px` }} />
          <span className="text-xs text-taupe">{MONTHS[Number(m.month.slice(5)) - 1]}</span>
        </div>
      ))}
    </div>
  );
}

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string; erro?: string; suporte?: string; movida?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const [c, plans] = await Promise.all([getCustomer(id), getAllPlans()]);
  if (!c?.account) notFound();
  const a = c.account;
  const st = PLAN_STATUS[a.plan_status] ?? PLAN_STATUS.free;
  // Festas de dentro de cada baú (nomes), para poder transformar em baú próprio
  const { data: festas } = c.vaults.length
    ? await createAdminClient().from("vault_events").select("id, name, vault_id, kind").in("vault_id", c.vaults.map((v) => v.id)).neq("kind", "album").order("created_at")
    : { data: [] };
  const total = (k: keyof CustomerVault) => c.vaults.reduce((acc, v) => acc + Number(v[k] ?? 0), 0);

  return (
    <div className="space-y-6">
      <p className="text-sm"><Link href="/plataforma/clientes" className="text-taupe underline underline-offset-4">← Clientes</Link></p>
      <PageHeader
        eyebrow={`Cliente desde ${formatDate(a.created_at)}`}
        title={a.owner_name || a.name}
        description={`${a.owner_email ?? "sem e-mail"}${a.owner_last_seen ? ` · visto por último ${formatDateTime(a.owner_last_seen)}` : ""}`}
      />
      {sp.salvo && <Alert tone="success">Salvo.</Alert>}
      {sp.movida && <Alert tone="success">Pronto: a festa virou um baú próprio, com memórias, convidados e QR. O QR impresso continua funcionando.</Alert>}
      {sp.erro && <Alert tone="error">{sp.erro}</Alert>}
      {sp.suporte && /^[0-9a-f]{64}$/.test(sp.suporte) && <SupportLink url={`${publicEnv.siteUrl()}/suporte/entrar?t=${sp.suporte}`} />}
      {(() => {
        const first = c.vaults.find((v) => v.status !== "archived") ?? c.vaults[0];
        return first ? (
          <Card className="border-ink/20 p-5">
            <h2 className="text-2xl">🛟 Entrar na conta do cliente</h2>
            <p className="mt-1 text-sm text-taupe">
              Você entra como {a.owner_name || "o dono"}, vê <strong>todos os baús</strong> dele (use “Trocar de baú” na faixa preta), por 30 minutos e só leitura.
              A visita fica na auditoria de cada baú, com o motivo.
            </p>
            <form action={startSupport} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="vid" value={first.id} />
              <input type="hidden" name="acc" value={a.id} />
              <Input name="reason" required minLength={5} maxLength={500} placeholder="Motivo (ex.: cliente disse que não acha o baú novo)" className="flex-1" />
              <SubmitButton pendingText="Gerando link…">Gerar link de acesso</SubmitButton>
            </form>
          </Card>
        ) : (
          <Alert tone="warn" title="Este cliente ainda não tem nenhum baú.">
            Se ele diz que criou, provavelmente o e-mail já tinha conta e o cadastro só mandou um link de acesso. Peça para ele entrar e tocar em “＋ Novo baú”.
          </Alert>
        );
      })()}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Baús", String(c.vaults.length)],
          ["Pessoas", String(total("people"))],
          ["Memórias", String(total("memories"))],
          ["Fotos · vídeos · áudios", `${total("photos")} · ${total("videos")} · ${total("audios")}`],
          ["Espaço", formatBytes(total("storage_bytes"))],
        ].map(([l, v]) => (
          <Card key={l} className="p-4">
            <p className="text-xs font-semibold tracking-wide text-taupe uppercase">{l}</p>
            <p className="mt-1 text-2xl font-bold">{v}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-3xl">Plano</h2>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>
        <form action={saveCustomerPlan} className="grid gap-4 sm:grid-cols-3">
          <input type="hidden" name="account" value={a.id} />
          <Field label="Plano" htmlFor="plan" hint="O limite de baús que o cliente pode criar segue o plano.">
            <Select id="plan" name="plan" defaultValue={a.plan_key ?? "gratis"}>
              {plans.map((p) => {
                const price = priceLabel(p);
                return <option key={p.key} value={p.key}>{p.name} — {price.main}{price.suffix ? ` ${price.suffix}` : ""}</option>;
              })}
            </Select>
          </Field>
          <Field label="Situação" htmlFor="status">
            <Select id="status" name="status" defaultValue={a.plan_status}>
              {Object.entries(PLAN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
          <Field label="Válido até" htmlFor="until" optional hint="Fim do período pago ou do teste.">
            <Input id="until" name="until" type="date" defaultValue={a.plan_until ?? ""} />
          </Field>
          <Field label="Notas internas" htmlFor="notes" optional className="sm:col-span-3" hint="Só você vê. Ex.: pagou via Pix, combinou desconto, pediu ursinho extra.">
            <Textarea id="notes" name="notes" defaultValue={a.notes} maxLength={4000} className="min-h-24" />
          </Field>
          <div className="sm:col-span-3">
            <SubmitButton pendingText="Salvando…">Salvar plano</SubmitButton>
          </div>
        </form>
      </Card>

      <h2 className="text-4xl">Baús</h2>
      {c.vaults.length === 0 && <p className="text-taupe">Este cliente ainda não criou nenhum baú.</p>}
      {c.vaults.map((v) => {
        const vs = VAULT_STATUS[v.status];
        return (
          <Card key={v.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-3xl">{v.kind === "event" ? "🎉" : "🧸"} {v.title}</h3>
                <p className="text-sm text-taupe">
                  /{v.slug} · criado em {formatDate(v.created_at)}
                  {v.last_seen_at && ` · alguém entrou ${formatDateTime(v.last_seen_at)}`}
                </p>
              </div>
              <Badge tone={vs.tone}>{vs.label}</Badge>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center sm:grid-cols-6">
              {[
                ["Pessoas", v.people],
                ["Admins", v.admins],
                ["Convidados", v.guests],
                ["Memórias", v.memories],
                ["Aguardando", v.pending],
                ["Eventos", v.events],
              ].map(([l, n]) => (
                <div key={l as string} className="rounded-2xl bg-cream p-2">
                  <dt className="text-xs text-taupe">{l}</dt>
                  <dd className="text-xl font-bold">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-taupe">
              {v.photos} fotos · {v.videos} vídeos · {v.audios} áudios · {formatBytes(Number(v.storage_bytes))} · {v.tokens} ursinhos/QR ativos
              {v.last_memory_at && ` · última memória ${formatDate(v.last_memory_at)}`}
            </p>
            <div className="mt-4">
              <p className="mb-1 text-sm font-semibold">Memórias por mês</p>
              <Activity monthly={v.monthly} />
            </div>
            <form action={setCustomerVaultStatus} className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <input type="hidden" name="account" value={a.id} />
              <input type="hidden" name="vault" value={v.id} />
              <span className="text-sm text-taupe">Mudar situação:</span>
              {v.status !== "active" && <Button size="sm" variant="secondary" name="op" value="active">Ativar</Button>}
              {v.status !== "read_only" && <Button size="sm" variant="secondary" name="op" value="read_only">Só leitura</Button>}
              {v.status !== "archived" && <Button size="sm" variant="ghost" name="op" value="archived">Arquivar</Button>}
            </form>
            {(() => {
              const inside = (festas ?? []).filter((f) => f.vault_id === v.id);
              // A primeira festa de um baú de festa é o próprio baú: só faz sentido tirar quando há mais de uma
              const movable = v.kind === "event" ? inside.slice(1) : inside;
              return movable.length > 0 ? (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="text-sm font-semibold">🎉 Festas dentro deste baú</p>
                  <ul className="mt-2 space-y-2">
                    {movable.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-cream px-3 py-2 text-sm">
                        <span>{f.name}</span>
                        <form action={moveEventToVault}>
                          <input type="hidden" name="account" value={a.id} />
                          <input type="hidden" name="event" value={f.id} />
                          <input type="hidden" name="name" value={f.name} />
                          <Button size="sm" variant="secondary">Transformar em baú próprio</Button>
                        </form>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs text-taupe">Leva a festa, as memórias, os convidados e o QR (que continua funcionando) para um baú novo do mesmo cliente.</p>
                </div>
              ) : null;
            })()}
            <details className="mt-3 border-t border-line pt-3">
              <summary className="cursor-pointer text-sm font-semibold">🛟 Ver como o cliente (modo suporte, só leitura)</summary>
              <form action={startSupport} className="mt-3 space-y-2">
                <input type="hidden" name="vid" value={v.id} />
                <input type="hidden" name="acc" value={a.id} />
                <Textarea name="reason" required minLength={5} maxLength={500} placeholder="Motivo. Ex.: cliente disse que o livro não abre. A família vê este motivo na auditoria do baú." />
                <p className="text-xs text-taupe">Você entra como o dono do baú por 30 minutos, sem poder salvar nada. Fica registrado na auditoria do baú, com o motivo.</p>
                <SubmitButton pendingText="Gerando link…">Gerar link de acesso</SubmitButton>
              </form>
            </details>
          </Card>
        );
      })}

      <Card id="excluir" className="border-danger/30 p-6">
        <h2 className="text-3xl text-danger">Excluir este cliente</h2>
        <p className="mt-1 text-[15px] text-taupe">
          Apaga de vez {c.vaults.length === 1 ? "o baú" : `os ${c.vaults.length} baús`} desta conta, com todas as memórias, fotos, vídeos,
          pessoas, eventos e ursinhos/QR, além dos logins de quem só participava daqui. Não dá para desfazer. Use para contas de teste
          ou quando o cliente pedir a exclusão dos dados (LGPD). Antes, se fizer sentido, peça para ele baixar tudo em Exportação.
        </p>
        <form action={deleteCustomer} className="mt-4 space-y-3">
          <input type="hidden" name="account" value={a.id} />
          <Field label={`Para confirmar, digite o e-mail do cliente${a.owner_email ? ` (${a.owner_email})` : ""}`} htmlFor="confirm">
            <Input id="confirm" name="confirm" required autoComplete="off" placeholder={a.owner_email ?? a.name} />
          </Field>
          <SubmitButton variant="danger" pendingText="Excluindo…">Excluir cliente e todos os dados</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
