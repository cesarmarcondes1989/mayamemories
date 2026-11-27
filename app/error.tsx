"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app] erro na página:", error);
  }, [error]);
  // Código discreto para o suporte achar o erro nos registros
  const code = error.digest ?? (error.message ? error.message.slice(0, 160) : null);
  // Envio recusado pelo servidor (ex.: modo suporte, só leitura)
  const refused = /unexpected response/i.test(error.message ?? "");
  return (
    <main className="grid min-h-[60dvh] place-items-center px-5 text-center">
      <div className="max-w-md">
        <h1 className="text-4xl">{refused ? "Isso não foi salvo." : "Algo não saiu como esperado."}</h1>
        <p className="mt-3 text-taupe">
          {refused
            ? "O servidor recusou este envio. Se você está no modo suporte, é isso mesmo: lá tudo é só leitura."
            : "Nada do que você enviou foi perdido. Tente novamente em instantes."}
        </p>
        <Button className="mt-6" onClick={reset}>
          Tentar novamente
        </Button>
        {code && <p className="mt-6 text-xs break-all text-taupe/70">Código: {code}</p>}
      </div>
    </main>
  );
}
