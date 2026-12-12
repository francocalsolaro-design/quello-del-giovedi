"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveRatingsAction } from "@/app/(app)/partite/actions";
import { RatingRows } from "./match-wizard";
import { Notice, TeamDot } from "./ui";
import type { Side, Team } from "@/lib/types";

/** Inserimento pagelle per il pagellista (senza toccare il resto della partita). */
export function RatingsEditor({
  matchId,
  lineup,
  names,
  teams,
  initial,
}: {
  matchId: string;
  lineup: { player_id: string; side: Side }[];
  names: Record<string, string>;
  teams: Record<Side, Team>;
  initial: Record<string, { rating: number | null; comment: string }>;
}) {
  const router = useRouter();
  const [ratings, setRatings] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (pid: string, patch: Partial<{ rating: number | null; comment: string }>) =>
    setRatings((r) => ({ ...r, [pid]: { ...(r[pid] ?? { rating: null, comment: "" }), ...patch } }));
  const name = (id: string | null) => (id ? names[id] ?? "" : "");

  return (
    <div className="space-y-6">
      {(["A", "B"] as Side[]).map((side) => (
        <div key={side}>
          <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold uppercase">
            <TeamDot team={teams[side]} /> {teams[side].name}
          </h3>
          <RatingRows
            ids={lineup.filter((p) => p.side === side).map((p) => p.player_id).sort((a, b) => name(a).localeCompare(name(b)))}
            name={name}
            ratings={ratings}
            set={set}
          />
        </div>
      ))}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] -mx-4 border-t border-line bg-ink/95 px-4 py-3 backdrop-blur">
        <button
          type="button"
          className="btn-primary w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await saveRatingsAction(
                matchId,
                Object.entries(ratings).map(([player_id, r]) => ({ player_id, rating: r.rating, comment: r.comment || null })),
              );
              if (res.error) setError(res.error);
              else {
                router.push(`/partite/${matchId}`);
                router.refresh();
              }
            })
          }
        >
          {pending ? "Salvataggio…" : "Salva pagelle"}
        </button>
      </div>
    </div>
  );
}
