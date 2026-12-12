"use client";
import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, type FormState } from "@/app/(auth)/actions";
import { SubmitButton } from "./submit-button";
import { Notice } from "./ui";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/"} />
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton pendingText="Accesso…">Accedi</SubmitButton>
      <div className="flex justify-between pt-2 text-sm">
        <Link href="/password-dimenticata" className="text-muted hover:text-fg">Password dimenticata?</Link>
        <Link href="/registrati" className="font-semibold text-lime">Crea account</Link>
      </div>
    </form>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});
  if (state.success) return <Notice tone="success">{state.success}</Notice>;
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="display_name">Come ti chiamano al campo?</label>
        <input id="display_name" name="display_name" required maxLength={60} className="input" autoComplete="nickname" />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password (almeno 8 caratteri)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton pendingText="Creazione…">Crea account</SubmitButton>
      <p className="pt-2 text-center text-sm text-muted">
        Hai già un account? <Link href="/login" className="font-semibold text-lime">Accedi</Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  if (state.success) return <Notice tone="success">{state.success}</Notice>;
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email del tuo account</label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required className="input" />
      </div>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton pendingText="Invio…">Invia link</SubmitButton>
      <p className="pt-2 text-center text-sm">
        <Link href="/login" className="text-muted hover:text-fg">Torna all&apos;accesso</Link>
      </p>
    </form>
  );
}
