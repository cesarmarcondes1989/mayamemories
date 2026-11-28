import Link from "next/link";
import { Logo } from "@/components/ui/misc";
import { NavLinks } from "./nav-links";
import { BottomTabs } from "./bottom-tabs";

const LINKS = [
  { href: "/inicio", label: "Início" },
  { href: "/linha-do-tempo", label: "Linha do tempo" },
  { href: "/capsulas", label: "Cápsulas" },
  { href: "/minhas-memorias", label: "Minhas memórias" },
  { href: "/perfil", label: "Perfil" },
];

export function ContributorNav({ isAdmin, vaultTitle, showVaults, avatarUrl }: { isAdmin: boolean; vaultTitle?: string | null; showVaults?: boolean; avatarUrl?: string | null }) {
  const base = showVaults ? [...LINKS, { href: "/baus", label: "Meus baús" }] : LINKS;
  const links = isAdmin ? [...base, { href: "/admin", label: "Administração" }] : base;
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/inicio" className="flex shrink-0 items-center gap-2" aria-label="Início">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="size-9 rounded-full border-2 border-white object-cover shadow-[var(--shadow-soft)]" />
            ) : (
              <Logo className="size-8" />
            )}
            <span className="max-w-[46vw] truncate font-display text-2xl text-rose-deep">{vaultTitle ?? "Guardei pra você"}</span>
          </Link>
          {/* Computador: menu completo no topo */}
          <div className="hidden min-w-0 flex-1 md:block">
            <NavLinks links={links} />
          </div>
          {/* Celular: atalhos que não cabem na barra de baixo */}
          <div className="flex items-center gap-2 md:hidden">
            {isAdmin && (
              <Link href="/admin" className="inline-flex h-9 items-center rounded-full bg-rose-deep px-3 text-sm font-semibold text-white">
                ⚙︎ Admin
              </Link>
            )}
            {showVaults && (
              <Link href="/baus" aria-label="Meus baús" className="grid size-9 place-items-center rounded-full border border-rose/70 bg-paper text-lg">
                🧸
              </Link>
            )}
            <Link href="/perfil" aria-label="Perfil" className="grid size-9 place-items-center rounded-full border border-rose/70 bg-paper text-lg">
              👤
            </Link>
          </div>
        </div>
      </header>
      <BottomTabs />
    </>
  );
}
