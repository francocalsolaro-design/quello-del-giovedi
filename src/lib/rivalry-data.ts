import "server-only";
import { createClient } from "./supabase/server";
import type { RivalryGoal, RivalryRow } from "./rivalry";

// Letture per la pagina Rivalità. Tenute qui (e non in data.ts) per non
// intrecciarsi con altre modifiche in corso su quel file.

const ROW_FIELDS =
  "match_id, player_id, side, played_on, match_number, season_id, goals_for, goals_against, team_result, goals, assists, own_goals, rating";

function rowsOrThrow<T>(res: { data: T[] | null; error: { message: string } | null }, what: string): T[] {
  if (res.error) throw new Error(`Impossibile leggere ${what}: ${res.error.message}`);
  return res.data ?? [];
}

const normalize = (r: RivalryRow): RivalryRow => ({ ...r, rating: r.rating === null ? null : Number(r.rating) });

/** Righe partita per partita (solo partite completate) dei giocatori indicati, o di tutti. */
export async function getRivalryRows(playerIds?: string[]): Promise<RivalryRow[]> {
  const sb = await createClient();
  let q = sb.from("player_match_rows").select(ROW_FIELDS).order("played_on", { ascending: false }).limit(10000);
  if (playerIds) q = q.in("player_id", playerIds);
  return rowsOrThrow(await q, "le partite dei giocatori").map((r) => normalize(r as RivalryRow));
}

/** Gol segnati da uno dei due giocatori su assist dell'altro (le bozze vengono scartate dal calcolo). */
export async function getRivalryGoals(playerIds: string[]): Promise<RivalryGoal[]> {
  const sb = await createClient();
  return rowsOrThrow(
    await sb
      .from("goals")
      .select("match_id, scorer_id, assist_id, is_own_goal")
      .in("scorer_id", playerIds)
      .in("assist_id", playerIds),
    "i gol",
  ) as RivalryGoal[];
}
