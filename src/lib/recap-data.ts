import "server-only";
import { createClient } from "./supabase/server";
import type { Goal, MatchRow, PlayerMatchRow } from "./types";
import type { RecapInput } from "./season-recap";

// Letture per il riepilogo della stagione. Tenute separate da data.ts per
// non intrecciarsi con le altre modifiche in corso su quel file.

const PAGE = 1000; // Supabase restituisce al massimo 1000 righe per richiesta

async function readAll<T>(
  what: string,
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(`Impossibile leggere ${what}: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Partite completate, presenze e gol del periodo (una stagione o tutto lo storico). */
export async function getRecapInput(seasonId: string | null): Promise<RecapInput> {
  const sb = await createClient();
  const matches = await readAll<MatchRow>("le partite", (from, to) => {
    let q = sb.from("matches_view").select("*").eq("status", "completed");
    if (seasonId) q = q.eq("season_id", seasonId);
    return q.order("played_on").order("id").range(from, to);
  });
  const rows = await readAll<PlayerMatchRow>("le presenze", (from, to) => {
    let q = sb.from("player_match_rows").select("*");
    if (seasonId) q = q.eq("season_id", seasonId);
    return q.order("played_on").order("match_id").order("player_id").range(from, to);
  });
  const ids = new Set(matches.map((m) => m.id));
  if (ids.size === 0) return { matches, rows: [], goals: [] };
  const goals = await readAll<Goal>("i gol", (from, to) => {
    let q = sb.from("goals").select("*");
    if (seasonId) q = q.in("match_id", [...ids]);
    return q.order("id").range(from, to);
  });
  return {
    matches,
    rows: rows.map((r) => ({ ...r, rating: r.rating === null ? null : Number(r.rating) })),
    goals: goals.filter((g) => ids.has(g.match_id)),
  };
}
