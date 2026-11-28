import { ContributorNav } from "@/components/navigation/contributor-nav";
import { getViewer } from "@/lib/permissions/viewer";
import { vaultEventCover } from "@/features/events/look";

export const dynamic = "force-dynamic";

export default async function ContributorLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  // Baú de festa: a foto da festa aparece pequena no topo (inclusive na hora de enviar)
  const avatarUrl = viewer?.vault?.kind === "event" ? await vaultEventCover(viewer.vault.id).catch(() => null) : null;
  return (
    <div className="min-h-dvh">
      <ContributorNav
        isAdmin={Boolean(viewer?.isAdmin)}
        vaultTitle={viewer?.vault?.title}
        avatarUrl={avatarUrl}
        showVaults={Boolean(viewer && (viewer.vaults.length > 1 || viewer.isPlatformAdmin))}
      />
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-32 md:pb-20">{children}</main>
    </div>
  );
}
