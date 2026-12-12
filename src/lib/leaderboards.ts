import type { PlayerStats } from "./types";

export type LeaderboardKey =
  | "goals"
  | "assists"
  | "appearances"
  | "own_goals"
  | "avg_rating"
  | "goals_per_match"
  | "goalkeepers";

export interface LeaderboardDef {
  key: LeaderboardKey;
  label: string;
  short: string;
  /** valore principale mostrato */
  value: (s: PlayerStats) => number | null;
  /** criterio di partecipazione: chi entra in classifica */
  eligible: (s: PlayerStats, minApps: number) => boolean;
  /** ordinamento: true = valore più alto prima */
  desc: boolean;
  decimals: number;
  /** spiegazione mostrata sotto la classifica */
  note: string;
}

export const LEADERBOARDS: LeaderboardDef[] = [
  {
    key: "goals",
    label: "Marcatori",
    short: "Gol",
    value: (s) => s.goals,
    eligible: (s) => s.goals > 0,
    desc: true,
    decimals: 0,
    note: "Gol segnati (autogol esclusi). A parità, meno presenze prima.",
  },
  {
    key: "assists",
    label: "Assist",
    short: "Assist",
    value: (s) => s.assists,
    eligible: (s) => s.assists > 0,
    desc: true,
    decimals: 0,
    note: "Passaggi decisivi registrati.",
  },
  {
    key: "appearances",
    label: "Presenze",
    short: "Pres.",
    value: (s) => s.appearances,
    eligible: (s) => s.appearances > 0,
    desc: true,
    decimals: 0,
    note: "Partite effettivamente disputate.",
  },
  {
    key: "own_goals",
    label: "Autogol",
    short: "Autogol",
    value: (s) => s.own_goals,
    eligible: (s) => s.own_goals > 0,
    desc: true,
    decimals: 0,
    note: "La classifica che nessuno vuole vincere.",
  },
  {
    key: "avg_rating",
    label: "Media voto",
    short: "Media",
    value: (s) => (s.avg_rating === null ? null : Number(s.avg_rating)),
    eligible: (s, min) => s.ratings_count > 0 && s.ratings_count >= min,
    desc: true,
    decimals: 2,
    note: "Media calcolata solo sui voti ricevuti. Il minimo si applica al numero di voti.",
  },
  {
    key: "goals_per_match",
    label: "Media gol",
    short: "Gol/p",
    value: (s) => (s.goals_per_match === null ? null : Number(s.goals_per_match)),
    eligible: (s, min) => s.appearances > 0 && s.goals > 0 && s.appearances >= min,
    desc: true,
    decimals: 2,
    note: "Gol diviso presenze. Il minimo si applica alle presenze.",
  },
  {
    key: "goalkeepers",
    label: "Portieri",
    short: "Subiti/p",
    value: (s) => (s.gk_conceded_per_match === null ? null : Number(s.gk_conceded_per_match)),
    eligible: (s, min) => s.gk_appearances > 0 && s.gk_appearances >= min,
    desc: false,
    decimals: 2,
    note: "Media gol subiti a partita quando in porta (meno è meglio). Il minimo si applica alle partite in porta.",
  },
];

export interface RankedRow {
  rank: number;
  stats: PlayerStats;
  value: number;
}

/**
 * Ordina e assegna la posizione (pari merito = stessa posizione).
 * A parità di valore vince chi ha meno presenze (per i totali) o più presenze (per le medie).
 */
export function rank(def: LeaderboardDef, rows: PlayerStats[], minApps = 0): RankedRow[] {
  const items = rows
    .filter((s) => def.eligible(s, minApps))
    .map((s) => ({ stats: s, value: def.value(s) as number }))
    .filter((r) => r.value !== null && !Number.isNaN(r.value));

  const isAverage = def.decimals > 0;
  const tiebreak = (s: PlayerStats) =>
    def.key === "avg_rating" ? s.ratings_count : def.key === "goalkeepers" ? s.gk_appearances : s.appearances;

  items.sort((a, b) => {
    if (a.value !== b.value) return def.desc ? b.value - a.value : a.value - b.value;
    return isAverage ? tiebreak(b.stats) - tiebreak(a.stats) : tiebreak(a.stats) - tiebreak(b.stats);
  });

  let lastValue: number | null = null;
  let lastRank = 0;
  return items.map((r, i) => {
    if (r.value !== lastValue) {
      lastRank = i + 1;
      lastValue = r.value;
    }
    return { rank: lastRank, stats: r.stats, value: r.value };
  });
}

/** Scarpa d'Oro: tutti i giocatori con il massimo dei gol (ex aequo possibili). */
export function goldenBoot(rows: PlayerStats[]): PlayerStats[] {
  const max = Math.max(0, ...rows.map((r) => r.goals));
  if (max === 0) return [];
  return rows.filter((r) => r.goals === max);
}
