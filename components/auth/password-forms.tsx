"use client";

import { useActionState, useState } from "react";
import { loginWithPassword, setPassword, type PasswordState } from "@/features/auth/actions";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/misc";

/** "Entrar com senha" — escondido atrás de um link, para não confundir quem usa só o link do e-mail. */
export function PasswordLogin({ next }: { next: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<PasswordState, FormData>(loginWithPassword, { status: "idle" });
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 w-full text-center text-sm text-taupe underline underline-offset-4">
        🔑 Entrar com senha
      </button>
    );
  }
  return (
    <form action={action} className="mt-5 space-y-3 border-t border-line pt-5">
      <input type="hidden" name="next" value={next} />
      <Field label="E-mail" htmlFor="pw-email">
        <Input id="pw-email" name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Senha" htmlFor="pw-pass">
        <Input id="pw-pass" name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state.status === "error" && <Alert tone="error">{state.message}</Alert>}
      <SubmitButton className="w-full" pendingText="Entrando…">Entrar</SubmitButton>
      <p className="text-center text-xs text-taupe">Ainda não tem senha? Entre pelo link ou código e crie em Perfil.</p>
    </form>
  );
}

/** Criar/trocar a senha no Perfil. */
export function SetPasswordForm() {
  const [state, action] = useActionState<PasswordState, FormData>(setPassword, { status: "idle" });
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nova senha" htmlFor="new-pass" hint="Pelo menos 10 caracteres.">
          <Input id="new-pass" name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Repita a senha" htmlFor="new-pass2">
          <Input id="new-pass2" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
      </div>
      {state.status !== "idle" && <Alert tone={state.status === "ok" ? "success" : "error"}>{state.message}</Alert>}
      <SubmitButton pendingText="Salvando…">Salvar senha</SubmitButton>
    </form>
  );
}
