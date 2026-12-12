// Variabili d'ambiente pubbliche di Supabase (si trovano in
// Supabase → Project Settings → API). Vedi docs/INSTALLAZIONE.md.
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Configurazione mancante: imposta NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (vedi docs/INSTALLAZIONE.md).",
    );
  }
  return { url, key };
}
