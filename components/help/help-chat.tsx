"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";

type Msg = { role: "user" | "assistant"; content: string };

const STARTERS: Record<"child" | "event", string[]> = {
  event: ["Onde está o QR code da festa?", "Como passo as fotos no telão?", "Como os convidados mandam fotos sem eu aprovar?", "Como excluo uma foto?"],
  child: ["Como chamo a família para o baú?", "Como aprovo o que mandaram?", "Como gero o livro do ano?", "Como coloco fotos num álbum?"],
};

/** Texto do assistente com **negrito**, quebras de linha e links internos [x](/caminho). */
function Rich({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, li) => (
        <p key={li} className={cn(line.trim() === "" ? "h-2" : "")}>
          {line.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g).map((part, pi) => {
            const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
            // Só links internos (começam com "/"): nada de mandar a pessoa para fora
            if (link && link[2].startsWith("/") && !link[2].startsWith("//")) {
              return <Link key={pi} href={link[2]} className="font-semibold text-rose-deep underline underline-offset-2">{link[1]}</Link>;
            }
            if (link) return <span key={pi}>{link[1]}</span>;
            if (part.startsWith("**") && part.endsWith("**")) return <strong key={pi}>{part.slice(2, -2)}</strong>;
            return <span key={pi}>{part}</span>;
          })}
        </p>
      ))}
    </>
  );
}

/** Botão "Ajuda" + conversa com o assistente que conhece o painel. */
export function HelpChat({ kind }: { kind: "child" | "event" }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const pathname = usePathname();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [msgs, busy]);

  async function ask(q: string) {
    const question = q.trim().slice(0, 1500);
    if (!question || busy) return;
    const next: Msg[] = [...msgs, { role: "user" as const, content: question }].slice(-12);
    // A conversa enviada sempre começa por uma pergunta
    while (next.length && next[0].role !== "user") next.shift();
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/ajuda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: pathname, messages: next }) });
      const data = (await res.json().catch(() => ({}))) as { answer?: string };
      setMsgs((m) => [...m, { role: "assistant", content: data.answer ?? "Não consegui responder agora. Tente de novo?" }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "Sem conexão agora. Tente de novo em instantes." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-5 font-semibold text-paper shadow-lg"
        >
          💬 Ajuda
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-label="Ajuda"
          className="fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-[80] flex max-h-[75dvh] flex-col overflow-hidden rounded-3xl border border-line bg-paper shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[400px]"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <div>
              <p className="font-semibold">💬 Como posso ajudar?</p>
              <p className="text-xs text-taupe">Pergunte do seu jeito: eu mostro onde clicar.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-sm text-taupe hover:bg-cream" aria-label="Fechar ajuda">✕</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-[15px] leading-relaxed">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-taupe">Perguntas comuns:</p>
                {STARTERS[kind].map((q) => (
                  <button key={q} type="button" onClick={() => ask(q)} className="block w-full rounded-2xl bg-cream px-4 py-2.5 text-left text-sm hover:bg-rose-soft">
                    {q}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) =>
              m.role === "user" ? (
                <p key={i} className="ml-8 rounded-2xl rounded-br-md bg-rose-deep px-4 py-2.5 text-white">{m.content}</p>
              ) : (
                <div key={i} className="mr-4 space-y-1 rounded-2xl rounded-bl-md bg-cream px-4 py-2.5">
                  <Rich text={m.content} />
                </div>
              ),
            )}
            {busy && <p className="mr-4 w-fit rounded-2xl bg-cream px-4 py-2.5 text-taupe">Procurando…</p>}
            <div ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex gap-2 border-t border-line p-3"
            data-support-ok
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1500}
              placeholder="Ex.: onde imprimo o QR da festa?"
              className="h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-[15px]"
              aria-label="Sua pergunta"
            />
            <button type="submit" disabled={busy || !input.trim()} className="h-11 rounded-full bg-rose-deep px-4 font-semibold text-white disabled:opacity-50">
              Enviar
            </button>
          </form>
        </div>
      )}
    </>
  );
}
