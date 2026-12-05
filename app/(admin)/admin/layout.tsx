import Link from "next/link";
import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/navigation/admin-nav";
import { VaultSwitcher } from "@/components/navigation/vault-switcher";
import { HelpChat } from "@/components/help/help-chat";
import { adminSections } from "@/lib/admin-nav";
import { MobileMenu } from "@/components/navigation/mobile-menu";
import { Logo } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const { vault } = viewer;
  const V = vault.id;
  const vaultTitle = vault.title;
  const supabase = await createClient();
  const [{ count: pendingMemories }, { count: pendingComments }, { count: pendingDeletions }] = await Promise.all([
    supabase.from("memories").select("id", { count: "exact", head: true }).eq("vault_id", V).eq("moderation_status", "pending_review").is("deleted_at", null),
    supabase.from("memory_comments").select("id", { count: "exact", head: true }).eq("vault_id", V).eq("status", "pending_review").is("deleted_at", null),
    supabase.from("data_deletion_requests").select("id", { count: "exact", head: true }).eq("vault_id", V).eq("status", "pending"),
  ]);
  const pending = (pendingMemories ?? 0) + (pendingComments ?? 0) + (pendingDeletions ?? 0);
  const sections = adminSections({ kind: vault.kind, pending });
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <Link href="/admin" className="flex items-center gap-2">
            <Logo className="size-8" />
            <span className="flex flex-col leading-none"><span className="font-display text-2xl text-rose-deep">Administração</span><span className="max-w-[40vw] truncate text-xs font-semibold text-taupe">{vaultTitle}</span></span>
          </Link>
          <div className="lg:hidden">
            <MobileMenu
              badge={pending}
              footer={
                <Link href="/inicio" className="block rounded-full border border-rose/70 bg-paper px-5 py-3.5 text-center text-[15px] font-semibold text-rose-deep">
                  ← Voltar para a visão de usuário
                </Link>
              }
            >
              <div className="mb-3"><VaultSwitcher current={vault.id} vaults={viewer.vaults} /></div>
              <AdminNav sections={sections} large />
            </MobileMenu>
          </div>
        </div>
        <div className="hidden px-3 pb-6 lg:block">
          <div className="mb-3"><VaultSwitcher current={vault.id} vaults={viewer.vaults} /></div>
          <AdminNav sections={sections} />
          <Link href="/inicio" className="mt-6 block px-3 text-sm text-taupe hover:text-ink">
            ← Visão do contribuinte
          </Link>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pt-8 pb-28 lg:px-10">{children}</main>
      <HelpChat kind={vault.kind} />
    </div>
  );
}
