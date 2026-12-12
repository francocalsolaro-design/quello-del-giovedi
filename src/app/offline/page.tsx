import { Logo } from "@/components/logo";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo size="lg" />
      <div>
        <h1 className="h-display text-2xl">Sei offline</h1>
        <p className="mt-2 text-muted">Serve una connessione per vedere i dati aggiornati. Riprova appena torna la rete.</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ricarica completa voluta (offline) */}
      <a href="/" className="btn-primary">Riprova</a>
    </main>
  );
}
