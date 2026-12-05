import Link from "next/link";
import { ReadOnlyGuard } from "./read-only-guard";

/** Faixa fixa do modo suporte: deixa claro que é só leitura, até quando e por quê. */
export function SupportBanner({ expiresAt, reason }: { expiresAt: string; reason: string }) {
  const until = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(expiresAt));
  return (
    <div className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-ink px-4 py-2 text-center text-sm text-paper">
      <span>
        🛟 <strong>Modo suporte</strong> · você está na conta do cliente · <strong>só leitura</strong> (nada é salvo) · até {until}
      </span>
      <span className="max-w-[40ch] truncate opacity-75" title={reason}>Motivo: {reason}</span>
      <ReadOnlyGuard />
      <Link href="/baus" className="rounded-full border border-paper/40 px-3 py-1 font-semibold">Trocar de baú</Link>
      <form action="/suporte/sair" method="post">
        <button type="submit" className="rounded-full bg-paper px-3 py-1 font-semibold text-ink">Sair do modo suporte</button>
      </form>
    </div>
  );
}
