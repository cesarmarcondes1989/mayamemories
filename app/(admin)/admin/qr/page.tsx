import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { createTableToken } from "@/features/events/actions";
import { CopyButton } from "@/components/admin/copy-button";
import { TokenQr } from "@/components/tokens/token-qr";
import { Card } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/misc";
import { Button, ButtonLink } from "@/components/ui/button";
import { EVENT_KINDS, isKey } from "@/lib/event-theme";
import { publicEnv } from "@/lib/env";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "QR codes" };

type Ev = { id: string; name: string; event_date: string | null; status: string; kind: string | null };
type Tok = { id: string; public_id: string; label: string | null; status: string; event_id: string | null; person: { display_name: string } | null };

/** Tudo o que tem QR num lugar só: o da festa (mesa) e a chave de cada pessoa. */
export default async function QrPage({ searchParams }: { searchParams: Promise<{ criado?: string }> }) {
  const { vault } = await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: events }, { data: tokens }] = await Promise.all([
    supabase.from("vault_events").select("id, name, event_date, status, kind").eq("vault_id", vault.id).neq("status", "archived").neq("kind", "album").order("event_date", { ascending: false, nullsFirst: true }),
    supabase.from("nfc_tokens").select("id, public_id, label, status, event_id, person:people(display_name)").eq("vault_id", vault.id).eq("status", "active").order("created_at"),
  ]);
  const site = publicEnv.siteUrl();
  const all = (tokens ?? []) as unknown as Tok[];
  const personal = all.filter((t) => t.person);

  return (
    <>
      <PageHeader
        eyebrow="Para imprimir ou mostrar"
        title={vault.kind === "event" ? "QR code da festa" : "QR codes e ursinhos"}
        description="O QR da mesa é para os convidados: escaneiam, dizem o nome e mandam fotos. O QR de cada pessoa é a chave dela: entregue só para ela."
      />
      {sp.criado && <div className="mb-4"><Alert tone="success">QR criado. Já dá para imprimir.</Alert></div>}

      <section className="space-y-4">
        <h2 className="text-3xl">🎉 Festas e eventos</h2>
        {(events ?? []).length === 0 && (
          <Card className="p-6 text-center">
            <p className="text-[15px] text-taupe">Nenhuma festa ainda. Crie uma e o QR da mesa sai pronto.</p>
            <ButtonLink href="/admin/eventos" className="mt-3">Criar festa ou evento</ButtonLink>
          </Card>
        )}
        {((events ?? []) as Ev[]).map((e) => {
          const table = all.filter((t) => t.event_id === e.id && !t.person);
          const kind = isKey(EVENT_KINDS, e.kind) ? EVENT_KINDS[e.kind] : EVENT_KINDS.party;
          return (
            <Card key={e.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-4xl">{kind.emoji} {e.name}</h3>
                  <p className="text-sm text-taupe">{e.event_date ? formatDate(e.event_date) : "Sem data"} · {e.status === "open" ? "recebendo convidados" : "encerrado (o QR não aceita novos convidados)"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={`/festa/${e.id}/telao`} size="sm" variant="secondary">📺 Telão</ButtonLink>
                  <ButtonLink href={`/admin/eventos/${e.id}`} size="sm" variant="secondary">🎨 Cores e moldura</ButtonLink>
                </div>
              </div>
              {table.length === 0 ? (
                e.status === "open" && (
                  <form action={createTableToken} className="mt-4">
                    <input type="hidden" name="eventId" value={e.id} />
                    <input type="hidden" name="returnTo" value="/admin/qr" />
                    <Button type="submit">Criar o QR da mesa</Button>
                  </form>
                )
              ) : (
                table.map((t, i) => {
                  const url = `${site}/m/${t.public_id}`;
                  return (
                    <div key={t.id} className="mt-4">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold">🍽️ {t.label ?? "Mesa"}</span>
                        <code className="min-w-0 flex-1 break-all text-xs text-taupe">{url}</code>
                        <CopyButton text={url} label="Copiar link" />
                      </div>
                      <TokenQr tokenId={t.id} url={url} personal={false} open={i === 0} big />
                    </div>
                  );
                })
              )}
              {table.length > 0 && e.status === "open" && (
                <form action={createTableToken} className="mt-3 text-sm">
                  <input type="hidden" name="eventId" value={e.id} />
                  <input type="hidden" name="returnTo" value="/admin/qr" />
                  <input type="hidden" name="label" value={`Mesa ${table.length + 1}`} />
                  <button type="submit" className="text-rose-deep underline-offset-4 hover:underline">+ Mais um QR de mesa</button>
                </form>
              )}
            </Card>
          );
        })}
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-3xl">🧸 Chave de cada pessoa</h2>
        <p className="text-[15px] text-taupe">
          Quem escanear entra direto como a pessoa, sem senha. Para criar a chave de alguém, use{" "}
          <Link href="/admin/tokens" className="text-rose-deep underline underline-offset-4">Ursinhos NFC</Link> e escolha a pessoa.
        </p>
        {personal.length === 0 ? (
          <p className="text-sm text-taupe">Nenhuma chave pessoal ainda.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {personal.map((t) => {
              const url = `${site}/m/${t.public_id}`;
              return (
                <Card key={t.id} className="p-4">
                  <p className="font-semibold">{t.person?.display_name}{t.label ? <span className="font-normal text-taupe"> · {t.label}</span> : null}</p>
                  <TokenQr tokenId={t.id} url={url} personal />
                </Card>
              );
            })}
          </div>
        )}
        <p className="text-sm"><Link href="/admin/tokens" className="text-taupe underline underline-offset-4">Gerenciar, substituir ou desativar chaves (avançado) →</Link></p>
      </section>
    </>
  );
}
