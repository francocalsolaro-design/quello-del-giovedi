import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type {
  Announcement,
  AppSettings,
  Award,
  AwardWinner,
  Goal,
  GoalkeeperSpell,
  MatchPlayer,
  MatchRow,
  Player,
  PlayerMatchRow,
  PlayerStats,
  Poll,
  Rating,
  Season,
  Team,
  TeamStats,
  ValidationIssue,
} from "./types";

// Tutte le letture passano dal client autenticato: le regole RLS del
// database decidono cosa può vedere l'utente.

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Impossibile leggere ${what}: ${res.error.message}`);
  return (res.data ?? ([] as unknown as T)) as T;
}

export const getPlayers = cache(async (): Promise<Player[]> => {
  const sb = await createClient();
  return must(
    await sb.from("players").select("*").order("first_name").order("last_name"),
    "i giocatori",
  ) as Player[];
});

export const getPlayersById = cache(async () => new Map((await getPlayers()).map((p) => [p.id, p])));

export const getTeams = cache(async (): Promise<Record<"A" | "B", Team>> => {
  const sb = await createClient();
  const rows = must(await sb.from("teams").select("side, name, color"), "le squadre") as Team[];
  const fallback = (side: "A" | "B"): Team => ({ side, name: `Squadra ${side}`, color: side === "A" ? "#c6ff3d" : "#f5f5f4" });
  return {
    A: rows.find((t) => t.side === "A") ?? fallback("A"),
    B: rows.find((t) => t.side === "B") ?? fallback("B"),
  };
});

export const getSeasons = cache(async (): Promise<Season[]> => {
  const sb = await createClient();
  return must(await sb.from("seasons").select("*").order("start_date", { ascending: false }), "le stagioni") as Season[];
});

/** Stagione che contiene la data indicata (di solito oggi). */
export async function getCurrentSeason(today: string): Promise<Season | null> {
  const seasons = await getSeasons();
  return seasons.find((s) => s.start_date <= today && s.end_date >= today) ?? null;
}

export const getSettings = cache(async (): Promise<AppSettings> => {
  const sb = await createClient();
  const { data } = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle();
  return (data as AppSettings) ?? {
    match_weekday: 4,
    kickoff_time: "21:00",
    default_venue: null,
    next_match_date: null,
    next_match_note: null,
  };
});

export const getPlayerStats = cache(async (seasonId: string | null): Promise<PlayerStats[]> => {
  const sb = await createClient();
  return must(
    await sb.rpc("player_stats", seasonId ? { p_season_id: seasonId } : {}),
    "le statistiche",
  ) as PlayerStats[];
});

export const getTeamStats = cache(async (seasonId: string | null): Promise<TeamStats[]> => {
  const sb = await createClient();
  return must(
    await sb.rpc("team_stats", seasonId ? { p_season_id: seasonId } : {}),
    "le statistiche di squadra",
  ) as TeamStats[];
});

export interface MatchFilters {
  seasonId?: string | null;
  playerId?: string | null;
  side?: "A" | "B" | null;
  from?: string | null;
  to?: string | null;
  includeDrafts?: boolean;
}

export async function getMatches(filters: MatchFilters = {}): Promise<MatchRow[]> {
  const sb = await createClient();
  let q = sb.from("matches_view").select("*").order("played_on", { ascending: false }).order("created_at", { ascending: false });
  if (!filters.includeDrafts) q = q.eq("status", "completed");
  if (filters.seasonId) q = q.eq("season_id", filters.seasonId);
  if (filters.from) q = q.gte("played_on", filters.from);
  if (filters.to) q = q.lte("played_on", filters.to);
  if (filters.playerId) {
    const mp = must(
      await sb.from("match_players").select("match_id, side").eq("player_id", filters.playerId),
      "le presenze",
    ) as { match_id: string; side: string }[];
    const ids = mp.filter((r) => !filters.side || r.side === filters.side).map((r) => r.match_id);
    if (ids.length === 0) return [];
    q = q.in("id", ids);
  }
  return must(await q, "le partite") as MatchRow[];
}

export async function getDrafts(): Promise<MatchRow[]> {
  const sb = await createClient();
  return must(
    await sb.from("matches_view").select("*").eq("status", "draft").order("played_on", { ascending: false }),
    "le bozze",
  ) as MatchRow[];
}

export interface MatchDetail {
  match: MatchRow;
  players: MatchPlayer[];
  goals: Goal[];
  keepers: GoalkeeperSpell[];
  ratings: Rating[];
  issues: ValidationIssue[];
}

export async function getMatchDetail(id: string): Promise<MatchDetail | null> {
  const sb = await createClient();
  const { data: match } = await sb.from("matches_view").select("*").eq("id", id).maybeSingle();
  if (!match) return null;
  const [players, goals, keepers, ratings, issues] = await Promise.all([
    sb.from("match_players").select("*").eq("match_id", id),
    sb.from("goals").select("*").eq("match_id", id).order("side").order("minute", { nullsFirst: false }).order("created_at"),
    sb.from("goalkeeper_spells").select("*").eq("match_id", id).order("side").order("from_minute", { nullsFirst: true }),
    sb.from("ratings").select("match_id, player_id, rating, comment").eq("match_id", id),
    sb.rpc("validate_match", { p_match_id: id }),
  ]);
  return {
    match: match as MatchRow,
    players: must(players, "la formazione") as MatchPlayer[],
    goals: must(goals, "i gol") as Goal[],
    keepers: must(keepers, "i portieri") as GoalkeeperSpell[],
    ratings: (must(ratings, "le pagelle") as Rating[]).map((r) => ({ ...r, rating: Number(r.rating) })),
    issues: (issues.data ?? []) as ValidationIssue[],
  };
}

export async function getPlayerRows(playerId: string): Promise<PlayerMatchRow[]> {
  const sb = await createClient();
  const rows = must(
    await sb.from("player_match_rows").select("*").eq("player_id", playerId).order("played_on", { ascending: false }),
    "lo storico",
  ) as PlayerMatchRow[];
  return rows.map((r) => ({ ...r, rating: r.rating === null ? null : Number(r.rating) }));
}

/** Righe partita per partita di tutti i giocatori in una partita (per la Home e le schede). */
export async function getMatchRows(matchId: string): Promise<PlayerMatchRow[]> {
  const sb = await createClient();
  const rows = must(await sb.from("player_match_rows").select("*").eq("match_id", matchId), "le statistiche partita") as PlayerMatchRow[];
  return rows.map((r) => ({ ...r, rating: r.rating === null ? null : Number(r.rating) }));
}

export const getAwards = cache(async (): Promise<Award[]> => {
  const sb = await createClient();
  return must(await sb.from("awards").select("*").order("sort_order"), "i premi") as Award[];
});

export async function getPolls(): Promise<Poll[]> {
  const sb = await createClient();
  return must(await sb.from("polls").select("*").order("closes_at", { ascending: false }), "le votazioni") as Poll[];
}

export async function getWinners(): Promise<AwardWinner[]> {
  const sb = await createClient();
  return must(
    await sb.from("award_winners").select("*").order("awarded_on", { ascending: false }),
    "l'albo d'oro",
  ) as AwardWinner[];
}

export async function getAnnouncements(limit = 5): Promise<Announcement[]> {
  const sb = await createClient();
  return must(
    await sb
      .from("announcements")
      .select("*")
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit),
    "le notizie",
  ) as Announcement[];
}

/** Link firmati (validi 1 ora) per le foto nel bucket privato. */
export async function getPhotoUrls(players: Player[]): Promise<Record<string, string>> {
  // Nessuna chiamata a Supabase qui: le miniature le serve /api/foto/[id],
  // con un indirizzo stabile che il telefono tiene in memoria.
  const out: Record<string, string> = {};
  for (const p of players) {
    if (p.photo_url) out[p.id] = `/api/foto/${p.id}?v=${encodeURIComponent(p.photo_url.split("/").pop() ?? "")}`;
  }
  return out;
}

/** Squadra in cui ogni giocatore ha giocato l'ultima volta (per proporre le formazioni). */
export async function getLastSides(): Promise<Record<string, "A" | "B">> {
  const sb = await createClient();
  const rows = must(
    await sb.from("player_match_rows").select("player_id, side, played_on").order("played_on", { ascending: false }).limit(2000),
    "le ultime formazioni",
  ) as { player_id: string; side: "A" | "B" }[];
  const out: Record<string, "A" | "B"> = {};
  for (const r of rows) if (!(r.player_id in out)) out[r.player_id] = r.side;
  return out;
}

/**
 * Foto delle partite: indirizzo (stabile, con versione) servito da /api/foto-partita/[id].
 * Senza elenco di id restituisce tutte le foto (una riga per partita: tabella piccola).
 * Se la tabella non esiste ancora (migrazione 6 non eseguita) restituisce un elenco vuoto
 * invece di bloccare la pagina.
 */
export async function getMatchPhotoUrls(matchIds?: string[]): Promise<Record<string, string>> {
  if (matchIds?.length === 0) return {};
  const sb = await createClient();
  const q = sb.from("match_photos").select("match_id, path");
  const { data } = await (matchIds ? q.in("match_id", matchIds) : q);
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as { match_id: string; path: string }[]) {
    out[r.match_id] = `/api/foto-partita/${r.match_id}?v=${encodeURIComponent(r.path.split("/").pop() ?? "")}`;
  }
  return out;
}
