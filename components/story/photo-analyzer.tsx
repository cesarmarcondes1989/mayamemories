"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ProgressBar } from "@/components/ui/misc";
import { buttonClasses } from "@/components/ui/button";

/** Avalia as fotos em lotes (cada chamada roda ~40 s no servidor) até acabar. */
export function PhotoAnalyzer({ total, pending, ai }: { total: number; pending: number; ai: boolean }) {
  const [left, setLeft] = useState(pending);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const done = total - left;

  async function run() {
    setRunning(true);
    setError(null);
    try {
      for (let guard = 0; guard < 200; guard++) {
        const res = await fetch("/api/admin/fotos/avaliar", { method: "POST" });
        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, 8000));
          continue;
        }
        if (!res.ok) throw new Error(String(res.status));
        const r = (await res.json()) as { analyzed: number; remaining: number };
        setLeft(r.remaining);
        if (r.remaining === 0 || r.analyzed === 0) break;
      }
      router.refresh();
    } catch {
      setError("Parou no meio (conexão ou servidor). Clique de novo para continuar de onde parou.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <ProgressBar value={total ? (done / total) * 100 : 100} />
      <p className="text-sm text-taupe">
        {done} de {total} fotos avaliadas{left > 0 ? ` · faltam ${left}` : " ✓"}
        {ai && left > 0 && ` · custo estimado da IA: menos de US$ ${Math.max(0.01, left * 0.0001).toFixed(2)}`}
      </p>
      {error && <p className="text-sm text-danger">{error}</p>}
      {left > 0 && (
        <button type="button" onClick={run} disabled={running} className={buttonClasses("primary")}>
          {running ? "Avaliando… pode deixar a tela aberta" : `Avaliar ${left} fotos agora`}
        </button>
      )}
    </div>
  );
}
