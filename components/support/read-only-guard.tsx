"use client";

import { useEffect, useState } from "react";

/**
 * Modo suporte: barra o envio de qualquer formulário ANTES de sair do
 * navegador e avisa por quê (o servidor também recusa, mas sem esta trava a
 * pessoa via uma tela de erro genérica). Só o "Sair do modo suporte" passa.
 */
export function ReadOnlyGuard() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      // Sair do modo suporte e o chat de ajuda (não grava nada no baú) continuam funcionando
      if (form?.getAttribute("action") === "/suporte/sair" || form?.hasAttribute("data-support-ok")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setShown(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShown(false), 4000);
    };
    window.addEventListener("submit", onSubmit, true);
    return () => {
      window.removeEventListener("submit", onSubmit, true);
      clearTimeout(timer);
    };
  }, []);
  if (!shown) return null;
  return (
    <div role="status" className="fixed inset-x-4 bottom-6 z-[70] mx-auto max-w-md rounded-2xl bg-ink px-5 py-4 text-center text-[15px] text-paper shadow-lg">
      🛟 <strong>Modo suporte é só leitura.</strong> Nada foi enviado nem salvo. Para testar envios, use uma conta de teste.
    </div>
  );
}
