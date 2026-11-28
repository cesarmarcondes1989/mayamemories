"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { submitFeedback, type FeedbackState } from "@/features/feedback/actions";

/**
 * Rodapé das páginas da festa: "quer fazer a sua?" (o melhor canal de vendas:
 * quem está vendo o produto funcionando numa festa de verdade) e sugestões.
 */
export function EventFooter({ eventId, defaultName }: { eventId?: string | null; defaultName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitFeedback, { ok: false });
  const pathname = usePathname();
  return (
    <div className="mt-10 space-y-3 text-center">
      <Link
        href="/?utm_source=festa&utm_medium=qr&utm_campaign=convidado#quero"
        className="block rounded-3xl border border-rose/40 bg-paper/90 px-5 py-4 shadow-[var(--shadow-soft)]"
      >
        <span className="block text-lg font-semibold text-rose-deep">🎉 Quer fazer uma festa assim?</span>
        <span className="text-sm text-taupe">Fotos, vídeos e recados dos convidados num só lugar. Clique aqui ›</span>
      </Link>
      {!open && !state.ok && (
        <button type="button" onClick={() => setOpen(true)} className="text-sm text-taupe underline underline-offset-4">
          💬 Sugestão ou comentário sobre o app
        </button>
      )}
      {state.ok && <p className="text-sm text-taupe">Obrigado! Sua mensagem chegou para a gente ♡</p>}
      {open && !state.ok && (
        <form action={action} className="space-y-2 rounded-3xl bg-paper/95 p-4 text-left shadow-[var(--shadow-soft)]" data-support-ok>
          <input type="hidden" name="event" value={eventId ?? ""} />
          <input type="hidden" name="page" value={pathname} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <label className="block text-sm font-semibold" htmlFor="fb-msg">O que você achou? O que podemos melhorar?</label>
          <textarea id="fb-msg" name="message" required minLength={3} maxLength={1000} className="min-h-24 w-full rounded-2xl border border-line bg-paper p-3 text-[15px]" />
          <div className="grid gap-2 sm:grid-cols-2">
            <input name="name" defaultValue={defaultName ?? ""} maxLength={120} placeholder="Seu nome (opcional)" className="h-11 rounded-2xl border border-line bg-paper px-3 text-[15px]" />
            <input name="contact" maxLength={160} placeholder="E-mail ou WhatsApp (opcional)" className="h-11 rounded-2xl border border-line bg-paper px-3 text-[15px]" />
          </div>
          {state.error && <p className="text-sm text-danger">{state.error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="h-11 flex-1 rounded-full bg-rose-deep font-semibold text-white disabled:opacity-60">
              {pending ? "Enviando…" : "Enviar"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-full px-4 text-sm text-taupe">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
