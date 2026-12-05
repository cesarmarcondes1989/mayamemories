import Link from "next/link";
import type { VaultSummary } from "@/lib/permissions/viewer";

/** "Baú: X ▾" — todos os baús da pessoa, sempre à mão no menu do admin. */
export function VaultSwitcher({ current, vaults }: { current: string; vaults: VaultSummary[] }) {
  const others = vaults.filter((v) => v.vault_id !== current);
  const now = vaults.find((v) => v.vault_id === current);
  return (
    <details className="group rounded-2xl border border-line bg-paper">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm">
        <span className="min-w-0">
          <span className="block text-xs text-taupe">Baú aberto ({vaults.length} no total)</span>
          <span className="block truncate font-semibold">{now?.kind === "event" ? "🎉" : "🧸"} {now?.title ?? "—"}</span>
        </span>
        <span aria-hidden="true" className="text-taupe transition-transform group-open:rotate-180">▾</span>
      </summary>
      <ul className="border-t border-line p-1">
        {others.map((v) => (
          <li key={v.vault_id}>
            {/* <a> e não <Link>: recarrega a página e aplica as cores do outro baú */}
            <a
              href={`/baus/${v.vault_id}?para=${v.roles.includes("admin") ? "admin" : ""}`}
              className="block truncate rounded-xl px-3 py-2 text-sm hover:bg-cream"
            >
              {v.kind === "event" ? "🎉" : "🧸"} {v.title}
              {!v.roles.includes("admin") && <span className="text-xs text-taupe"> · participante</span>}
            </a>
          </li>
        ))}
        <li>
          <Link href="/baus" className="block rounded-xl px-3 py-2 text-sm font-semibold text-rose-deep hover:bg-cream">Ver todos os baús →</Link>
        </li>
      </ul>
    </details>
  );
}
