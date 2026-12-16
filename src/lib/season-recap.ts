import type { Goal, MatchRow, PlayerMatchRow } from "./types";

// Riepilogo della stagione ("Wrapped"): record e momenti migliori.
// Tutto è calcolato al volo dalle sole partite completate: niente viene
// salvato nel database, quindi correggere una partita aggiorna anche il riepilogo.

export interface RecapInput {
  /** Partite completate del periodo */
  matches: MatchRow[];
  /** Righe giocatore-partita (vista player_match_rows) del periodo */
  rows: PlayerMatchRow[];
  /** Gol delle partite del periodo */
  goals: Goal[];
}

/** Uno o più giocatori a pari merito con lo stesso valore. */
export interface Leader {
  playerIds: string[];
  value: number;
  /** dato di contorno (es. presenze o numero di voti) */
  extra?: number;
}

export interface MatchMoment {
  matchId: string;
  playedOn: string;
  matchNumber: number | null;
  scoreA: number;
  scoreB: number;
}

export interface PlayerMoment {
  playerId: string;
  matchId: string;
  playedOn: string;
  value: number;
  comment?: string | null;
}

export interface Duo {
  playerIds: [string, string];
  goals: number;
}

export interface SeasonRecap {
  totals: {
    matches: number;
    goals: number;
    goalsPerMatch: number;
    players: number;
    winsA: number;
    winsB: number;
    draws: number;
    hatTricks: number;
    ownGoals: number;
    firstDate: string | null;
    lastDate: string | null;
  };
  topScorer: Leader | null;
  topAssist: Leader | null;
  mostPresent: Leader | null;
  /** chi non ha saltato nessuna partita */
  alwaysPresent: string[];
  bestAverage: Leader | null;
  /** minimo di voti usato per la media voto */
  minRatings: number;
  bestWinRate: Leader | null;
  minAppsForWinRate: number;
  goalkeeper: Leader | null;
  ownGoalKing: Leader | null;
  winStreak: Leader | null;
  attendanceStreak: Leader | null;
  goalFest: MatchMoment | null;
  widestWin: MatchMoment | null;
  bestNight: PlayerMoment[];
  hatTricks: PlayerMoment[];
  topRating: PlayerMoment[];
  bestDuo: Duo | null;
}

const byDate = (a: { played_on: string }, b: { played_on: string }) => a.played_on.localeCompare(b.played_on);

/** Tutti i giocatori con il valore migliore (più alto, o più basso se lowerIsBetter). */
function leaderOf(values: Map<string, number>, lowerIsBetter = false, extra?: Map<string, number>): Leader | null {
  let best: number | null = null;
  for (const v of values.values()) {
    if (best === null || (lowerIsBetter ? v < best : v > best)) best = v;
  }
  if (best === null) return null;
  if (!lowerIsBetter && best <= 0) return null;
  const ids = [...values.entries()].filter(([, v]) => v === best).map(([id]) => id).sort();
  const first = ids[0];
  return { playerIds: ids, value: best, extra: extra?.get(first) };
}

function sum<K>(map: Map<K, number>, key: K, n: number) {
  map.set(key, (map.get(key) ?? 0) + n);
}

function moment(m: MatchRow): MatchMoment {
  return {
    matchId: m.id,
    playedOn: m.played_on,
    matchNumber: m.match_number,
    scoreA: m.score_a ?? 0,
    scoreB: m.score_b ?? 0,
  };
}

/** Partita "migliore" secondo un punteggio; a parità vince la più recente. */
function topMatch(matches: MatchRow[], score: (m: MatchRow) => number): MatchMoment | null {
  let best: MatchRow | null = null;
  for (const m of matches) {
    if (!best || score(m) > score(best) || (score(m) === score(best) && m.played_on > best.played_on)) best = m;
  }
  return best && score(best) > 0 ? moment(best) : null;
}

export function computeSeasonRecap({ matches: allMatches, rows: allRows, goals: allGoals }: RecapInput): SeasonRecap {
  const matches = allMatches
    .filter((m) => m.status === "completed")
    .sort((a, b) => byDate(a, b) || (a.match_number ?? 0) - (b.match_number ?? 0));
  const matchIds = new Set(matches.map((m) => m.id));
  const order = new Map(matches.map((m, i) => [m.id, i]));
  const rows = allRows
    .filter((r) => matchIds.has(r.match_id))
    .sort((a, b) => order.get(a.match_id)! - order.get(b.match_id)!);
  const goals = allGoals.filter((g) => matchIds.has(g.match_id));

  // --- Numeri generali -------------------------------------------------
  const totalGoals = matches.reduce((n, m) => n + (m.score_a ?? 0) + (m.score_b ?? 0), 0);
  const players = new Set(rows.map((r) => r.player_id));

  // --- Totali per giocatore -------------------------------------------
  const apps = new Map<string, number>();
  const goalsBy = new Map<string, number>();
  const assistsBy = new Map<string, number>();
  const ownBy = new Map<string, number>();
  const wins = new Map<string, number>();
  const ratingSum = new Map<string, number>();
  const ratingCount = new Map<string, number>();
  const gkApps = new Map<string, number>();
  const gkConceded = new Map<string, number>();
  for (const r of rows) {
    sum(apps, r.player_id, 1);
    if (r.goals) sum(goalsBy, r.player_id, r.goals);
    if (r.assists) sum(assistsBy, r.player_id, r.assists);
    if (r.own_goals) sum(ownBy, r.player_id, r.own_goals);
    if (r.team_result === "V") sum(wins, r.player_id, 1);
    if (r.rating !== null && r.rating !== undefined) {
      sum(ratingSum, r.player_id, Number(r.rating));
      sum(ratingCount, r.player_id, 1);
    }
    if (r.was_goalkeeper) {
      sum(gkApps, r.player_id, 1);
      sum(gkConceded, r.player_id, r.gk_goals_conceded ?? 0);
    }
  }

  const mostPresent = leaderOf(apps);
  const alwaysPresent =
    matches.length >= 2 ? [...apps.entries()].filter(([, n]) => n === matches.length).map(([id]) => id).sort() : [];

  // Media voto: serve un minimo di voti (un terzo delle partite con pagelle, almeno 1).
  const ratedMatches = new Set(rows.filter((r) => r.rating !== null).map((r) => r.match_id)).size;
  const minRatings = Math.max(1, Math.ceil(ratedMatches / 3));
  const avg = new Map<string, number>();
  for (const [id, n] of ratingCount) {
    if (n >= minRatings) avg.set(id, Math.round(((ratingSum.get(id) ?? 0) / n) * 100) / 100);
  }

  // Percentuale vittorie: almeno metà delle partite giocate.
  const minAppsForWinRate = Math.max(1, Math.ceil(matches.length / 2));
  const winRate = new Map<string, number>();
  for (const [id, n] of apps) {
    if (n >= minAppsForWinRate) winRate.set(id, Math.round(((wins.get(id) ?? 0) / n) * 100));
  }

  // Portiere: meno gol subiti a partita, con almeno 2 partite in porta (o il massimo disponibile).
  const maxGk = Math.max(0, ...gkApps.values());
  const minGk = Math.min(2, maxGk);
  const gkAvg = new Map<string, number>();
  for (const [id, n] of gkApps) {
    if (n >= minGk && n > 0) gkAvg.set(id, Math.round(((gkConceded.get(id) ?? 0) / n) * 100) / 100);
  }

  // --- Strisce ---------------------------------------------------------
  // Vittorie di fila: nelle partite giocate da quel giocatore.
  // Presenze di fila: partite consecutive della stagione senza saltarne una.
  const winRun = new Map<string, number>();
  const bestWinRun = new Map<string, number>();
  const lastIdx = new Map<string, number>();
  const presRun = new Map<string, number>();
  const bestPresRun = new Map<string, number>();
  for (const r of rows) {
    const id = r.player_id;
    const w = r.team_result === "V" ? (winRun.get(id) ?? 0) + 1 : 0;
    winRun.set(id, w);
    bestWinRun.set(id, Math.max(bestWinRun.get(id) ?? 0, w));
    const idx = order.get(r.match_id)!;
    const p = lastIdx.get(id) === idx - 1 ? (presRun.get(id) ?? 0) + 1 : 1;
    presRun.set(id, p);
    lastIdx.set(id, idx);
    bestPresRun.set(id, Math.max(bestPresRun.get(id) ?? 0, p));
  }
  const winStreak = leaderOf(bestWinRun);
  const attendanceStreak = leaderOf(bestPresRun);

  // --- Momenti ---------------------------------------------------------
  const goalFest = topMatch(matches, (m) => (m.score_a ?? 0) + (m.score_b ?? 0));
  const widestWin = topMatch(matches, (m) => Math.abs((m.score_a ?? 0) - (m.score_b ?? 0)));

  const toMoment = (r: PlayerMatchRow, value: number): PlayerMoment => ({
    playerId: r.player_id,
    matchId: r.match_id,
    playedOn: r.played_on,
    value,
    comment: r.rating_comment,
  });
  const maxNight = Math.max(0, ...rows.map((r) => r.goals));
  const bestNight = maxNight > 0 ? rows.filter((r) => r.goals === maxNight).map((r) => toMoment(r, r.goals)) : [];
  const hatTricks = rows
    .filter((r) => r.goals >= 3)
    .map((r) => toMoment(r, r.goals))
    .sort((a, b) => b.value - a.value || a.playedOn.localeCompare(b.playedOn));
  const rated = rows.filter((r) => r.rating !== null);
  const maxRating = rated.length ? Math.max(...rated.map((r) => Number(r.rating))) : null;
  const topRating =
    maxRating === null ? [] : rated.filter((r) => Number(r.rating) === maxRating).map((r) => toMoment(r, maxRating));

  // --- Coppia d'oro: gol nati da un assist tra gli stessi due giocatori ---
  const duos = new Map<string, number>();
  for (const g of goals) {
    if (g.is_own_goal || !g.scorer_id || !g.assist_id || g.scorer_id === g.assist_id) continue;
    sum(duos, [g.scorer_id, g.assist_id].sort().join("|"), 1);
  }
  let bestDuo: Duo | null = null;
  for (const [key, n] of [...duos.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (n >= 2 && (!bestDuo || n > bestDuo.goals)) {
      const [a, b] = key.split("|");
      bestDuo = { playerIds: [a, b], goals: n };
    }
  }

  return {
    totals: {
      matches: matches.length,
      goals: totalGoals,
      goalsPerMatch: matches.length ? Math.round((totalGoals / matches.length) * 10) / 10 : 0,
      players: players.size,
      winsA: matches.filter((m) => m.outcome === "A").length,
      winsB: matches.filter((m) => m.outcome === "B").length,
      draws: matches.filter((m) => m.outcome === "X").length,
      hatTricks: hatTricks.length,
      ownGoals: goals.filter((g) => g.is_own_goal).length,
      firstDate: matches[0]?.played_on ?? null,
      lastDate: matches[matches.length - 1]?.played_on ?? null,
    },
    topScorer: leaderOf(goalsBy, false, apps),
    topAssist: leaderOf(assistsBy, false, apps),
    mostPresent,
    alwaysPresent,
    bestAverage: leaderOf(avg, false, ratingCount),
    minRatings,
    bestWinRate: leaderOf(winRate, false, apps),
    minAppsForWinRate,
    goalkeeper: leaderOf(gkAvg, true, gkApps),
    ownGoalKing: leaderOf(ownBy),
    winStreak,
    attendanceStreak: attendanceStreak && attendanceStreak.value >= 2 ? attendanceStreak : null,
    goalFest,
    widestWin,
    bestNight,
    hatTricks,
    topRating,
    bestDuo,
  };
}
