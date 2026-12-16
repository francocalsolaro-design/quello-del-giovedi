// Mostrato subito al tocco di un link, mentre il server prepara la pagina:
// così l'app risponde immediatamente invece di sembrare "ferma".
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Caricamento" className="animate-pulse space-y-4">
      <div className="h-8 w-2/3 rounded-lg bg-panel-2" />
      <div className="h-4 w-1/2 rounded bg-panel-2" />
      <div className="grid grid-cols-3 gap-3">
        <div className="h-20 rounded-2xl bg-panel" />
        <div className="h-20 rounded-2xl bg-panel" />
        <div className="h-20 rounded-2xl bg-panel" />
      </div>
      <div className="h-40 rounded-2xl bg-panel" />
      <div className="h-28 rounded-2xl bg-panel" />
    </div>
  );
}
