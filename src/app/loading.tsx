import { BallMark } from "@/components/logo";

// Prima schermata all'apertura dell'app: parte subito, mentre il server
// verifica l'accesso e prepara la Home. Evita la schermata bianca.
export default function AppStartLoading() {
  return (
    <div aria-busy="true" aria-label="Caricamento" className="flex min-h-dvh items-center justify-center bg-ink">
      <BallMark className="h-16 w-16 animate-pulse" />
    </div>
  );
}
