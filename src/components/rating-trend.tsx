import { formatRating, formatDateShort } from "@/lib/format";

/** Andamento dei voti delle ultime partite (barre, dalla più vecchia alla più recente). */
export function RatingTrend({ points }: { points: { date: string; rating: number | null }[] }) {
  if (points.length === 0) return <p className="text-sm text-muted">Nessuna partita disputata.</p>;
  return (
    <div className="card p-4">
      <div className="flex h-36 items-end gap-2" role="img" aria-label="Andamento voti ultime partite">
        {points.map((p, i) => {
          const h = p.rating === null ? 0 : (p.rating / 10) * 100;
          const good = p.rating !== null && p.rating >= 6;
          return (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="tabular text-sm font-bold text-fg">{formatRating(p.rating)}</span>
              <div
                className={`w-full max-w-12 rounded-t-md ${p.rating === null ? "border border-dashed border-line" : good ? "bg-lime" : "bg-muted/60"}`}
                style={{ height: p.rating === null ? "8%" : `${h}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {points.map((p, i) => (
          <div key={i} className="flex-1 text-center text-[10px] text-muted">
            {formatDateShort(p.date).replace(/ \d{4}$/, "")}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Barre piene: voto ricevuto. Tratteggio: nessun voto (non conta nella media).</p>
    </div>
  );
}
