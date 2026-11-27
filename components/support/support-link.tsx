"use client";

import { useState } from "react";

/** Link de uso único do modo suporte: copiar para uma janela anônima (recomendado) ou abrir aqui. */
export function SupportLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div id="suporte" className="space-y-3 rounded-3xl border-2 border-ink bg-paper p-5">
      <p className="text-xl font-semibold">🛟 Link do modo suporte pronto (vale 3 minutos, uma vez só)</p>
      <ol className="list-decimal space-y-1 pl-5 text-[15px]">
        <li>Abra uma <strong>janela anônima</strong> (Ctrl+Shift+N / ⌘+Shift+N).</li>
        <li>Cole o link lá. Você entra como o dono do baú, <strong>só leitura</strong>, por 30 minutos.</li>
        <li>Nesta janela você continua logado como dono da plataforma.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
          className="h-11 rounded-full bg-ink px-5 font-semibold text-paper"
        >
          {copied ? "Copiado ✓" : "Copiar link"}
        </button>
        <a href={url} className="h-11 rounded-full border border-line px-5 leading-[44px] text-taupe">
          Abrir aqui mesmo (sai da sua conta)
        </a>
      </div>
    </div>
  );
}
