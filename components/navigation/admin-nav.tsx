"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { isActive, type NavSection } from "@/lib/admin-nav";

/** Menu do admin em seções: principais sempre à vista, o resto em grupos que abrem. */
export function AdminNav({ sections, large = false }: { sections: NavSection[]; large?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu da administração" className="space-y-3">
      {/* Criar é a ação que mais se procura: sempre no topo */}
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/admin/eventos#nova-festa"
          className={cn("flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-rose-deep text-center font-semibold text-white shadow-[var(--shadow-soft)]", large ? "py-4 text-[15px]" : "py-3 text-sm")}
        >
          <span aria-hidden="true" className="text-xl">🎉</span>＋ Nova festa
        </Link>
        <Link
          href="/baus#novo-bau"
          className={cn("flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-rose-deep/50 bg-paper text-center font-semibold text-rose-deep shadow-[var(--shadow-soft)]", large ? "py-4 text-[15px]" : "py-3 text-sm")}
        >
          <span aria-hidden="true" className="text-xl">🧸</span>＋ Novo baú
        </Link>
      </div>
      {sections.map((s) => {
        const list = (
          <ul className="grid gap-1">
            {s.items.map((i) => {
              const active = isActive(pathname, i.href);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl transition-colors",
                      large ? "px-4 py-3.5 text-[16px]" : "px-3 py-2 text-[15px]",
                      active ? "bg-rose-deep font-semibold text-white" : large ? "bg-paper text-ink shadow-[var(--shadow-soft)]" : "text-ink/80 hover:bg-paper hover:text-ink",
                    )}
                  >
                    <span aria-hidden="true" className="w-6 text-center text-lg">{i.icon}</span>
                    <span className="flex-1">{i.label}</span>
                    {i.badge ? (
                      <span className={cn("rounded-full px-2 text-xs font-bold", active ? "bg-white/25" : "bg-rose-deep text-white")}>{i.badge}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        );
        if (!s.title) return <div key="main">{list}</div>;
        const open = s.items.some((i) => isActive(pathname, i.href));
        return (
          <details key={s.title} open={open || undefined} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold tracking-[0.14em] text-taupe uppercase hover:text-ink">
              {s.title}
              <span aria-hidden="true" className="transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="mt-1">{list}</div>
          </details>
        );
      })}
    </nav>
  );
}
