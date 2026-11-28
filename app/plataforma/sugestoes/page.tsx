import { requirePlatformAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

type Row = { id: string; message: string; name: string | null; contact: string | null; page: string | null; created_at: string; event: { name: string } | null };

/** O que convidados e famílias acham do app (enviado pelo rodapé das festas). */
export default async function FeedbackPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_feedback")
    .select("id, message, name, contact, page, created_at, event:vault_events(name)")
    .order("created_at", { ascending: false })
    .limit(300);
  const rows = (data ?? []) as unknown as Row[];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Ouvir quem usa" title="Sugestões" description="Comentários enviados pelo rodapé das páginas de festa. Quem deixou contato pode ser respondido." />
      {error && <Alert tone="warn">Aplique a migração 027 no Supabase para receber sugestões.</Alert>}
      {!error && rows.length === 0 && <EmptyState title="Nenhuma sugestão ainda" />}
      <div className="space-y-3">
        {rows.map((r) => (
          <Card key={r.id} className="p-5">
            <p className="whitespace-pre-wrap text-[15px]">{r.message}</p>
            <p className="mt-2 text-sm text-taupe">
              {r.name ?? "Anônimo"}
              {r.contact && <> · <strong className="text-ink">{r.contact}</strong></>}
              {r.event && <> · na festa “{r.event.name}”</>} · {formatDateTime(r.created_at)}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
