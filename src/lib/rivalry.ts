// Rivalità tra due giocatori: tutto calcolato dalle righe partita per partita
// (vista player_match_rows, che contiene solo le partite completate).
// Nessun numero viene salvato: si ricalcola a ogni apertura della pagina.

import type { PlayerMatchRow, Side } from "./types";

export type RivalryRow = Pick<
  PlayerMatchRow,
  | "match_id"
  | "player_id"
  | "side"
  | "played_on"
  | "match_number"
  | "season_id"
  | "goals_for"
  | "goals_against"
  | "team_result"
  | "goals"
  | "assists"
  | "own_goals"
  | "rating"
>;

/** Gol di una partita, per sapere chi ha servito l'assist a chi. */
export interface RivalryGoal {
  match_id: string;
  scorer_id: string | null;
  assist_id: string | null;
  is_own_goal: boolean;
}

export interface SharedMatch {
  match_id: string;
  played_on: string;
  match_number: number | null;
  season_id: string | null;
  together: boolean;
  a: RivalryRow;
  b: RivalryRow;
  /** Solo negli scontri diretti: chi ha vinto ("a", "b") o pareggio ("x"). */
  winner: "a" | "b" | "x" | null;
}

export interface SideTotals {
  wins: number;
  goals: number;
  assists: number;
  ownGoals: number;
  ratingSum: number;
  ratingCount: number;
  avgRating: number | null;
  /** Vittoria con più gol di scarto (a parità, la più recente). */
  biggestWin: SharedMatch | null;
}

export interface Rivalry {
  aId: string;
  bId: string;
  /** Scontri diretti (squadre opposte), dal più recente. */
  versus: SharedMatch[];
  /** Partite giocate nella stessa squadra, dal più recente. */
  together: SharedMatch[];
  draws: number;
  a: SideTotals;
  b: SideTotals;
  /** Serie aperta di vittorie consecutive negli scontri diretti. */
  streak: { who: "a" | "b"; length: number } | null;
  /** Insieme: risultati di squadra e assist dell'uno per l'altro. */
  team: { wins: number; draws: number; losses: number; assistsAtoB: number; assistsBtoA: number };
}

const byRecent = (x: SharedMatch, y: SharedMatch) =>
  y.played_on.localeCompare(x.played_on) || (y.match_number ?? 0) - (x.match_number ?? 0);

function emptyTotals(): SideTotals {
  return { wins: 0, goals: 0, assists: 0, ownGoals: 0, ratingSum: 0, ratingCount: 0, avgRating: null, biggestWin: null };
}

const margin = (m: SharedMatch) => Math.abs(m.a.goals_for - m.a.goals_against);

export function computeRivalry(aId: string, bId: string, rows: RivalryRow[], goals: RivalryGoal[] = []): Rivalry {
  const aRows = new Map(rows.filter((r) => r.player_id === aId).map((r) => [r.match_id, r]));
  const shared: SharedMatch[] = [];
  for (const b of rows) {
    if (b.player_id !== bId) continue;
    const a = aRows.get(b.match_id);
    if (!a) continue;
    const together = a.side === b.side;
    const winner = together ? null : a.team_result === "V" ? "a" : b.team_result === "V" ? "b" : "x";
    shared.push({
      match_id: a.match_id,
      played_on: a.played_on,
      match_number: a.match_number,
      season_id: a.season_id,
      together,
      a,
      b,
      winner,
    });
  }
  shared.sort(byRecent);
  const versus = shared.filter((m) => !m.together);
  const together = shared.filter((m) => m.together);

  const A = emptyTotals();
  const B = emptyTotals();
  let draws = 0;
  for (const m of versus) {
    for (const [t, r] of [[A, m.a], [B, m.b]] as const) {
      t.goals += r.goals;
      t.assists += r.assists;
      t.ownGoals += r.own_goals;
      if (r.rating !== null && r.rating !== undefined) {
        t.ratingSum += Number(r.rating);
        t.ratingCount += 1;
      }
    }
    if (m.winner === "x") draws += 1;
    else {
      const t = m.winner === "a" ? A : B;
      t.wins += 1;
      if (!t.biggestWin || margin(m) > margin(t.biggestWin)) t.biggestWin = m;
    }
  }
  for (const t of [A, B]) t.avgRating = t.ratingCount ? Math.round((t.ratingSum / t.ratingCount) * 100) / 100 : null;

  let streak: Rivalry["streak"] = null;
  for (const m of versus) {
    if (m.winner === "x" || m.winner === null) break;
    if (!streak) streak = { who: m.winner, length: 1 };
    else if (streak.who === m.winner) streak.length += 1;
    else break;
  }

  const togetherIds = new Set(together.map((m) => m.match_id));
  const team = { wins: 0, draws: 0, losses: 0, assistsAtoB: 0, assistsBtoA: 0 };
  for (const m of together) {
    if (m.a.team_result === "V") team.wins += 1;
    else if (m.a.team_result === "P") team.draws += 1;
    else team.losses += 1;
  }
  for (const g of goals) {
    if (g.is_own_goal || !togetherIds.has(g.match_id)) continue;
    if (g.assist_id === aId && g.scorer_id === bId) team.assistsAtoB += 1;
    if (g.assist_id === bId && g.scorer_id === aId) team.assistsBtoA += 1;
  }

  return { aId, bId, versus, together, draws, a: A, b: B, streak, team };
}

/** Limita la rivalità a una stagione (null = tutto lo storico). */
export function filterSeason(rows: RivalryRow[], seasonId: string | null): RivalryRow[] {
  return seasonId ? rows.filter((r) => r.season_id === seasonId) : rows;
}

export interface HotRivalry {
  aId: string;
  bId: string;
  played: number;
  aWins: number;
  bWins: number;
  draws: number;
}

/**
 * Le coppie che si sono affrontate più spesso (squadre opposte).
 * A parità di sfide, prima le più equilibrate. In ogni coppia "a" è chi conduce.
 */
export function hotRivalries(rows: RivalryRow[], limit = 8): HotRivalry[] {
  const byMatch = new Map<string, RivalryRow[]>();
  for (const r of rows) {
    const list = byMatch.get(r.match_id) ?? [];
    list.push(r);
    byMatch.set(r.match_id, list);
  }
  const pairs = new Map<string, HotRivalry>();
  for (const list of byMatch.values()) {
    const sides: Record<Side, RivalryRow[]> = { A: [], B: [] };
    for (const r of list) sides[r.side].push(r);
    for (const x of sides.A) {
      for (const y of sides.B) {
        const [p, q] = x.player_id < y.player_id ? [x, y] : [y, x];
        const key = `${p.player_id}|${q.player_id}`;
        const h = pairs.get(key) ?? { aId: p.player_id, bId: q.player_id, played: 0, aWins: 0, bWins: 0, draws: 0 };
        h.played += 1;
        if (p.team_result === "V") h.aWins += 1;
        else if (q.team_result === "V") h.bWins += 1;
        else h.draws += 1;
        pairs.set(key, h);
      }
    }
  }
  return [...pairs.values()]
    .map((h) => (h.bWins > h.aWins ? { ...h, aId: h.bId, bId: h.aId, aWins: h.bWins, bWins: h.aWins } : h))
    .sort((x, y) => y.played - x.played || x.aWins - x.bWins - (y.aWins - y.bWins) || x.aId.localeCompare(y.aId) || x.bId.localeCompare(y.bId))
    .slice(0, limit);
}

const num = (n: number) => Number(n).toFixed(1).replace(".", ",");
const times = (n: number) => (n === 1 ? "1 volta" : `${n} volte`);
const wins = (n: number) => (n === 1 ? "1 vittoria" : `${n} vittorie`);

/**
 * Sfottò automatici, in ordine di "cattiveria". Frasi scelte in base ai numeri,
 * sempre le stesse a parità di dati (niente casualità: nessuno può dire che è truccato).
 */
export function taunts(r: Rivalry, nameA: string, nameB: string, max = 4): string[] {
  const out: string[] = [];
  const n = r.versus.length;
  const name = (w: "a" | "b") => (w === "a" ? nameA : nameB);
  const other = (w: "a" | "b") => (w === "a" ? nameB : nameA);
  const tot = (w: "a" | "b") => (w === "a" ? r.a : r.b);

  if (n === 0) {
    out.push(
      r.together.length > 0
        ? `${nameA} e ${nameB} non si sono mai affrontati: sempre nella stessa squadra. Paura di perdere l'amicizia?`
        : `${nameA} e ${nameB} non si sono mai affrontati. Qualcuno sta evitando qualcuno…`,
    );
  } else {
    const diff = r.a.wins - r.b.wins;
    const lead: "a" | "b" = diff >= 0 ? "a" : "b";
    const lw = tot(lead).wins;
    const tw = tot(lead === "a" ? "b" : "a").wins;
    if (diff === 0 && lw === 0) out.push(`${times(n)} uno contro l'altro e mai un vincitore. Più che una rivalità, un patto di non aggressione.`);
    else if (diff === 0) out.push(`Parità assoluta: ${wins(lw)} a testa. Serve la bella, e possibilmente un arbitro.`);
    else if (tw === 0 && lw >= 2) out.push(`${name(lead)} contro ${other(lead)} non ha mai perso: ${wins(lw)} su ${lw}. Più che un rivale, un cliente fisso.`);
    else if (Math.abs(diff) >= 3) out.push(`${name(lead)} ha ${other(lead)} in tasca: ${wins(lw)} a ${tw}.`);
    else out.push(`Testa a testa tirato, ma per ora comanda ${name(lead)}: ${wins(lw)} a ${tw}.`);

    if (r.streak && r.streak.length >= 2) {
      out.push(`${name(r.streak.who)} vince da ${r.streak.length} sfide di fila. ${other(r.streak.who)}, tutto bene a casa?`);
    }

    const ga = r.a.goals;
    const gb = r.b.goals;
    if (n >= 2 && (ga === 0) !== (gb === 0)) {
      const dry: "a" | "b" = ga === 0 ? "a" : "b";
      out.push(`${name(dry)} negli scontri diretti non ha mai segnato. Mai. ${other(dry)} invece ${tot(dry === "a" ? "b" : "a").goals}.`);
    } else if (ga !== gb && Math.max(ga, gb) >= 2) {
      const top: "a" | "b" = ga > gb ? "a" : "b";
      out.push(`Gol negli scontri diretti: ${name(top)} ${Math.max(ga, gb)}, ${other(top)} ${Math.min(ga, gb)}. I numeri non mentono.`);
    }

    for (const w of ["a", "b"] as const) {
      const og = tot(w).ownGoals;
      if (og > 0) out.push(`${name(w)} contro ${other(w)} ha segnato anche ${og === 1 ? "un autogol" : `${og} autogol`}. Un regalo, si sa, fa sempre piacere.`);
    }

    const ra = r.a.avgRating;
    const rb = r.b.avgRating;
    if (ra !== null && rb !== null && Math.abs(ra - rb) >= 0.5) {
      const best: "a" | "b" = ra > rb ? "a" : "b";
      out.push(`In pagella non c'è storia: ${name(best)} ${num(Math.max(ra, rb))} di media, ${other(best)} ${num(Math.min(ra, rb))}.`);
    }

    for (const w of ["a", "b"] as const) {
      const m = tot(w).biggestWin;
      if (m && margin(m) >= 4) {
        const row = w === "a" ? m.a : m.b;
        out.push(`${other(w)} si ricorda ancora il ${row.goals_for}-${row.goals_against} della partita #${m.match_number ?? "?"}. ${name(w)} pure, e lo racconta a tutti.`);
      }
    }
  }

  const t = r.team;
  const tp = t.wins + t.draws + t.losses;
  if (t.assistsAtoB + t.assistsBtoA > 0) {
    const giver: "a" | "b" = t.assistsAtoB >= t.assistsBtoA ? "a" : "b";
    const k = giver === "a" ? t.assistsAtoB : t.assistsBtoA;
    out.push(`Eppure ${name(giver)} ha servito ${k === 1 ? "un assist" : `${k} assist`} a ${other(giver)}. Nemici sì, ma con riguardo.`);
  } else if (tp >= 3 && t.wins > t.losses * 2) {
    out.push(`Però insieme funzionate: ${wins(t.wins)} su ${tp} nella stessa squadra. Forse è meglio non separarvi.`);
  } else if (tp >= 3 && t.losses > t.wins * 2) {
    out.push(`E quando giocate insieme è anche peggio: ${t.losses} sconfitte su ${tp}. Meglio tenervi in squadre diverse.`);
  }

  return out.slice(0, max);
}
