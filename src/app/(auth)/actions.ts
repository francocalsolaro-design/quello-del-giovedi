"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";

export interface FormState {
  error?: string;
  success?: string;
}

function authError(message: string): string {
  if (/invalid login credentials/i.test(message)) return "Email o password non corretti.";
  if (/email not confirmed/i.test(message)) return "Devi prima confermare l'email: controlla la posta (anche lo spam).";
  if (/already registered|already exists/i.test(message)) return "Esiste già un account con questa email. Prova ad accedere.";
  if (/password.*(at least|characters|weak)/i.test(message)) return "Password troppo debole: usa almeno 8 caratteri.";
  if (/rate limit|too many/i.test(message)) return "Troppi tentativi. Aspetta qualche minuto e riprova.";
  if (/signups not allowed|signup is disabled/i.test(message)) return "Le registrazioni sono chiuse. Chiedi all'amministratore.";
  return message;
}

function safeNext(next: FormDataEntryValue | null): string {
  const n = typeof next === "string" ? next : "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Inserisci email e password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: authError(error.message) };
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("display_name") ?? "").trim();
  if (!email || !password || !displayName) return { error: "Compila tutti i campi." };
  if (password.length < 8) return { error: "La password deve avere almeno 8 caratteri." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${await siteUrl()}/auth/callback`,
    },
  });
  if (error) return { error: authError(error.message) };
  if (data.session) redirect("/");
  return {
    success:
      "Account creato! Ti abbiamo inviato un'email: apri il link per confermare l'indirizzo, poi accedi. Un amministratore dovrà approvare il tuo account.",
  };
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Inserisci la tua email." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent("/account?nuova-password=1")}`,
  });
  if (error) return { error: authError(error.message) };
  return { success: "Se l'email è registrata riceverai un link per scegliere una nuova password." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
