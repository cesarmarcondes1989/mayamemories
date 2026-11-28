import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/permissions/viewer";
import { Stat } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { formatBytes, formatDate, formatDateTime } from "@/lib/format";
import { VerifyEmailBanner } from "@/components/account/verify-email-banner";
import { Alert } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

export const metadata: Metadata = { title: "Painel" };

type Stats = {
  people: number;
  active_people: number;
  pending_invitations: number;
  confirmed_visits: number;
  pending_review: number;
  pending_comments: number;
  pending_deletions: number;
  photos_videos: number;
  future_letters: number;
  open_capsules: number;
  next_capsules: Array<{ id: string; title: string; opens_at: string }>;
  failed_uploads: number;
  storage_bytes: number;
  recent_admin_activity: Array<{ action: string; resource_type: string; created_at: string; actor: string | null }>;
};

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ novo?: string; email?: string }> }) {
  const viewer = await requireAdmin();
  const { vault } = viewer;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_dashboard_stats", { p_vault_id: vault.id });
  const s = data as Stats;
  const { data: firstEvent } = await supabase.from("vault_events").select("id").eq("vault_id", vault.id).eq("status", "open").neq("kind", "album").order("created_at").limit(1).maybeSingle();
  const pendingAll = s.pending_review + s.pending_comments + s.pending_deletions;
  const approve = { icon: "✅", label: "Aprovar envios", hint: pendingAll ? `${pendingAll} esperando você` : "Nada esperando", href: "/admin/aprovacao", badge: pendingAll, primary: pendingAll > 0 };
  const tasks: Array<{ icon: string; label: string; hint?: string; href: string; badge?: number; primary?: boolean }> =
    vault.kind === "event"
      ? [
          { icon: "📱", label: "QR code da festa", hint: "Ver, baixar e imprimir", href: "/admin/qr", primary: pendingAll === 0 },
          approve,
          { icon: "📺", label: "Abrir o telão", hint: "Fotos ao vivo na TV", href: firstEvent ? `/festa/${firstEvent.id}/telao` : "/admin/eventos" },
          { icon: "📸", label: "Ver as fotos", hint: `${s.photos_videos} até agora`, href: "/admin/memorias" },
          { icon: "🎨", label: "Cores e moldura", hint: "A cara da festa", href: firstEvent ? `/admin/eventos/${firstEvent.id}` : "/admin/eventos" },
          { icon: "📖", label: "Livro e filme", hint: "Montados sozinhos", href: "/admin/historia" },
        ]
      : [
          approve,
          { icon: "📸", label: "Guardar uma memória", hint: "Foto, vídeo, áudio, carta", href: "/enviar/foto", primary: pendingAll === 0 },
          { icon: "👋", label: "Chamar a família", hint: "Cadastrar e convidar", href: "/admin/pessoas/nova" },
          { icon: "📱", label: "QR codes e ursinhos", hint: "A chave de cada pessoa", href: "/admin/qr" },
          { icon: "🗂️", label: "Importar muitas fotos", hint: "Do celular, pasta ou .zip", href: "/admin/importar" },
          { icon: "📖", label: "Livro e filme", hint: "Montados sozinhos", href: "/admin/historia" },
        ];
  return (
    <>
      {!viewer.emailVerified && <VerifyEmailBanner email={viewer.email} />}
      {sp.email === "confirmado" && viewer.emailVerified && (
        <div className="mb-4"><Alert tone="success">E-mail confirmado ♡</Alert></div>
      )}
      {(sp.novo || (s.people <= 1 && s.photos_videos === 0)) && (
        <Card className="mb-8 border-rose-deep/40 bg-rose-soft/50 p-6">
          <p className="text-xs font-bold tracking-[0.16em] text-taupe uppercase">{sp.novo ? "Seu baú está pronto 🎉" : "Primeiros passos"}</p>
          <h2 className="mt-1 text-4xl">{vault.title}</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["📸", "Guarde a primeira memória", "Uma foto, um áudio, uma carta.", "/enviar/foto"],
              ["👵", "Chame a família", "Cadastre as pessoas e gere o QR ou ursinho de cada uma.", "/admin/pessoas/nova"],
              vault.kind === "event"
                ? ["📱", "Imprima o QR da festa", "Coloque nas mesas: os convidados escaneiam e mandam fotos.", "/admin/qr"]
                : ["🎉", "Tem festa vindo?", "Crie um evento com token de mesa para os convidados.", "/admin/eventos"],
            ].map(([icon, title, text, href], i) => (
              <li key={href} className="rounded-3xl bg-paper p-4 shadow-[var(--shadow-soft)]">
                <p className="text-2xl" aria-hidden="true">{icon}</p>
                <p className="mt-1 font-semibold">{i + 1}. {title}</p>
                <p className="text-sm text-taupe">{text}</p>
                <ButtonLink href={href} size="sm" variant={i === 0 ? "primary" : "secondary"} className="mt-3">Fazer agora</ButtonLink>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <h1 className="text-5xl">O que você quer fazer?</h1>
      <p className="mt-1 mb-5 text-[15px] text-taupe">Os atalhos mais usados. Ficou com dúvida? Toque em <strong>💬 Ajuda</strong>, no canto da tela.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tasks.map((t) => (
          <Link
            key={t.href + t.label}
            href={t.href}
            className={cn(
              "group relative flex min-h-28 flex-col justify-between rounded-[var(--radius-card)] border p-4 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-0.5 hover:shadow-md",
              t.primary ? "border-rose-deep bg-rose-deep text-white" : "border-line bg-paper hover:border-rose-deep/50",
            )}
          >
            <span className="text-3xl" aria-hidden="true">{t.icon}</span>
            <span>
              <span className="block text-lg leading-tight font-semibold">{t.label}</span>
              {t.hint && <span className={cn("text-sm", t.primary ? "text-white/85" : "text-taupe")}>{t.hint}</span>}
            </span>
            {t.badge ? <span className="absolute top-3 right-3 rounded-full bg-white px-2 py-0.5 text-sm font-bold text-rose-deep shadow">{t.badge}</span> : null}
          </Link>
        ))}
      </div>

      <h2 className="mt-10 mb-3 text-3xl">Números do baú</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Aguardando aprovação" value={s.pending_review + s.pending_comments} hint={`${s.pending_comments} comentários`} href="/admin/aprovacao" />
        <Stat label="Pessoas" value={s.people} hint={`${s.active_people} com conta ativa`} href="/admin/pessoas" />
        <Stat label="Convites pendentes" value={s.pending_invitations} href="/admin/convites" />
        <Stat label="Visitas confirmadas" value={s.confirmed_visits} href="/admin/visitas" />
        <Stat label="Fotos e vídeos" value={s.photos_videos} href="/admin/memorias?status=all&tipo=midia" />
        <Stat label="Cartas futuras" value={s.future_letters} hint="Ainda lacradas" href="/admin/memorias?status=all&tipo=carta" />
        <Stat label="Cápsulas abertas" value={s.open_capsules} href="/admin/capsulas" />
        <Stat label="Armazenamento" value={formatBytes(s.storage_bytes)} hint="Ver e baixar tudo" href="/admin/exportacao" />
      </div>
      {(s.failed_uploads > 0 || s.pending_deletions > 0) && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {s.failed_uploads > 0 && <Stat label="Uploads com erro" value={s.failed_uploads} hint="Arquivos reprovados na verificação" href="/admin/memorias?status=uploading" />}
          {s.pending_deletions > 0 && <Stat label="Pedidos de exclusão" value={s.pending_deletions} href="/admin/aprovacao?filtro=exclusoes" />}
        </div>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-2xl">Próximas cápsulas</h2>
          {s.next_capsules.length === 0 ? (
            <p className="text-taupe">Nenhuma cápsula programada.</p>
          ) : (
            <ul className="divide-y divide-line">
              {s.next_capsules.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 py-2 text-[15px]">
                  <Link href={`/admin/capsulas/${c.id}`} className="hover:underline">
                    {c.title}
                  </Link>
                  <span className="text-taupe">{formatDate(c.opens_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-2xl">Últimas atividades administrativas</h2>
          <ul className="divide-y divide-line text-sm">
            {s.recent_admin_activity.map((a, i) => (
              <li key={i} className="flex justify-between gap-3 py-2">
                <span>
                  <span className="text-ink">{a.actor ?? "Sistema"}</span> <span className="text-taupe">· {a.action}</span>
                </span>
                <span className="shrink-0 text-taupe">{formatDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
          <Link href="/admin/auditoria" className="mt-3 inline-block text-sm text-rose-deep hover:underline">
            Ver auditoria completa →
          </Link>
        </Card>
      </div>
    </>
  );
}
