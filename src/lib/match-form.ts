// Modello della procedura guidata "Nuova partita" e controlli lato app.
// Gli stessi controlli sono ripetuti nel database (validate_match), che
// resta l'ultima garanzia: qui servono per mostrare subito errori chiari.

import type { Side, ValidationIssue } from "./types";

export interface DraftGoal {
  key: string;
  side: Side;
  scorer_id: string | null;
  assist_id: string | null;
  is_own_goal: boolean;
  minute: number | null;
}

export interface DraftKeeper {
  key: string;
  side: Side;
  player_id: string | null;
  goals_conceded: number;
  from_minute: number | null;
  to_minute: number | null;
}

export interface DraftRating {
  rating: number | null;
  comment: string;
}

export interface MatchDraft {
  id: string | null;
  played_on: string;
  kickoff_time: string;
  venue: string;
  notes: string;
  /** giocatori presenti, nell'ordine di selezione */
  players: { player_id: string; side: Side | null }[];
  score_a: number | null;
  score_b: number | null;
  goals: DraftGoal[];
  goalkeepers: DraftKeeper[];
  ratings: Record<string, DraftRating>;
  ratings_locked: boolean;
}

let keySeq = 0;
export function newKey(prefix = "k"): string {
  keySeq += 1;
  return `${prefix}${Date.now().toString(36)}${keySeq}`;
}

export function emptyDraft(played_on: string, kickoff_time = "", venue = ""): MatchDraft {
  return {
    id: null,
    played_on,
    kickoff_time,
    venue,
    notes: "",
    players: [],
    score_a: null,
    score_b: null,
    goals: [],
    goalkeepers: [],
    ratings: {},
    ratings_locked: false,
  };
}

export function sideOf(draft: MatchDraft, playerId: string | null): Side | null {
  if (!playerId) return null;
  return draft.players.find((p) => p.player_id === playerId)?.side ?? null;
}

export function teamPlayers(draft: MatchDraft, side: Side): string[] {
  return draft.players.filter((p) => p.side === side).map((p) => p.player_id);
}

/**
 * Allinea il numero di righe-gol di una squadra al punteggio:
 * se il punteggio sale aggiunge righe vuote, se scende toglie le ultime.
 */
export function syncGoalsWithScore(goals: DraftGoal[], side: Side, score: number | null): DraftGoal[] {
  const target = Math.max(0, score ?? 0);
  const mine = goals.filter((g) => g.side === side);
  const others = goals.filter((g) => g.side !== side);
  let next = mine.slice(0, target);
  while (next.length < target) {
    next = [...next, { key: newKey("g"), side, scorer_id: null, assist_id: null, is_own_goal: false, minute: null }];
  }
  return side === "A" ? [...next, ...others] : [...others, ...next];
}

/** Se una squadra ha un solo portiere, i suoi gol subiti sono il punteggio avversario. */
export function autoFillConceded(draft: MatchDraft): DraftKeeper[] {
  return draft.goalkeepers.map((k) => {
    const sameSide = draft.goalkeepers.filter((x) => x.side === k.side);
    if (sameSide.length !== 1) return k;
    const opp = k.side === "A" ? draft.score_b : draft.score_a;
    return { ...k, goals_conceded: opp ?? 0 };
  });
}

/** Rimuove dai gol, portieri e voti i riferimenti a giocatori non più presenti o cambiati di squadra. */
export function cleanupAfterLineupChange(draft: MatchDraft): MatchDraft {
  const present = new Set(draft.players.map((p) => p.player_id));
  const goals = draft.goals.map((g) => {
    const scorerSide = sideOf(draft, g.scorer_id);
    const assistSide = sideOf(draft, g.assist_id);
    const scorerOk =
      g.scorer_id === null ||
      (present.has(g.scorer_id) && (g.is_own_goal ? scorerSide !== g.side : scorerSide === g.side) && scorerSide !== null);
    const assistOk = g.assist_id === null || (present.has(g.assist_id) && assistSide === g.side);
    return {
      ...g,
      scorer_id: scorerOk ? g.scorer_id : null,
      is_own_goal: scorerOk ? g.is_own_goal : false,
      assist_id: assistOk ? g.assist_id : null,
    };
  });
  const goalkeepers = draft.goalkeepers.map((k) =>
    k.player_id && (!present.has(k.player_id) || sideOf(draft, k.player_id) !== k.side) ? { ...k, player_id: null } : k,
  );
  const ratings = Object.fromEntries(Object.entries(draft.ratings).filter(([pid]) => present.has(pid)));
  return { ...draft, goals, goalkeepers, ratings };
}

export function isValidRating(r: number): boolean {
  return r >= 1 && r <= 10 && Number.isInteger(r * 2);
}

/** Controlli completi. Gli errori bloccano la conferma, gli avvisi no. */
export function validateDraft(draft: MatchDraft): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (code: string, message: string) => issues.push({ level: "error", code, message });
  const warn = (code: string, message: string) => issues.push({ level: "warning", code, message });

  if (!draft.played_on) err("no_date", "Indica la data della partita.");

  const ids = draft.players.map((p) => p.player_id);
  if (new Set(ids).size !== ids.length) err("duplicate_player", "Un giocatore è inserito due volte.");

  const unassigned = draft.players.filter((p) => p.side === null).length;
  if (unassigned > 0) err("unassigned", `${unassigned} giocatori presenti non sono assegnati a nessuna squadra.`);

  const nA = teamPlayers(draft, "A").length;
  const nB = teamPlayers(draft, "B").length;
  if (nA === 0 || nB === 0) err("empty_team", "Ogni squadra deve avere almeno un giocatore.");
  else if (Math.abs(nA - nB) > 1) warn("unbalanced", `Squadre con numero di giocatori diverso (${nA} contro ${nB}).`);

  if (draft.score_a === null || draft.score_b === null) {
    err("no_score", "Manca il risultato finale.");
  } else {
    const gA = draft.goals.filter((g) => g.side === "A").length;
    const gB = draft.goals.filter((g) => g.side === "B").length;
    if (gA !== draft.score_a || gB !== draft.score_b) {
      err(
        "score_mismatch",
        `Il risultato (${draft.score_a}-${draft.score_b}) non corrisponde ai gol registrati (${gA}-${gB}).`,
      );
    }
    for (const side of ["A", "B"] as Side[]) {
      const keepers = draft.goalkeepers.filter((k) => k.side === side);
      if (keepers.length === 0) continue;
      const conceded = keepers.reduce((s, k) => s + (k.goals_conceded || 0), 0);
      const opp = side === "A" ? draft.score_b : draft.score_a;
      if (conceded !== opp) {
        err(
          `gk_mismatch_${side}`,
          `I gol subiti dai portieri della squadra ${side} (${conceded}) non corrispondono ai gol avversari (${opp}).`,
        );
      }
    }
  }

  const present = new Set(ids);
  let wrongSide = 0;
  let unattributed = 0;
  for (const g of draft.goals) {
    if (g.scorer_id === null) {
      if (g.is_own_goal) err("own_goal_no_player", "Indica chi ha commesso l'autogol.");
      else unattributed += 1;
    } else if (!present.has(g.scorer_id)) {
      err("scorer_absent", "Un marcatore non risulta tra i presenti.");
    } else {
      const s = sideOf(draft, g.scorer_id);
      if (g.is_own_goal ? s === g.side : s !== g.side) wrongSide += 1;
    }
    if (g.assist_id !== null) {
      if (!present.has(g.assist_id)) err("assist_absent", "Un assist è di un giocatore non presente.");
      else if (sideOf(draft, g.assist_id) !== g.side) wrongSide += 1;
      if (g.assist_id === g.scorer_id) err("assist_self", "Marcatore e assist non possono essere la stessa persona.");
      if (g.is_own_goal) err("own_goal_assist", "Un autogol non può avere un assist.");
    }
  }
  if (wrongSide > 0) err("goal_side", "Alcuni gol o assist sono assegnati a giocatori della squadra sbagliata.");
  if (unattributed > 0) warn("unattributed", `${unattributed} gol senza marcatore indicato.`);

  for (const k of draft.goalkeepers) {
    if (!k.player_id) err("gk_no_player", `Scegli il portiere della squadra ${k.side} o elimina il turno vuoto.`);
    else if (!present.has(k.player_id) || sideOf(draft, k.player_id) !== k.side)
      err("gk_wrong", "Un portiere non è nella squadra indicata.");
  }
  if (!draft.goalkeepers.some((k) => k.side === "A") || !draft.goalkeepers.some((k) => k.side === "B")) {
    warn("no_goalkeeper", "Non sono stati indicati i portieri di entrambe le squadre.");
  }

  let unrated = 0;
  for (const pid of ids) {
    const r = draft.ratings[pid]?.rating;
    if (r === null || r === undefined) unrated += 1;
    else if (!isValidRating(r)) err("bad_rating", "I voti devono essere tra 1 e 10, con mezzi voti.");
  }
  if (unrated > 0 && ids.length > 0) warn("unrated", `${unrated} giocatori senza voto in pagella.`);

  return issues;
}

/** Converte la bozza nel formato atteso dalla funzione save_match del database. */
export function toPayload(draft: MatchDraft, status: "draft" | "completed") {
  const payload: Record<string, unknown> = {
    id: draft.id,
    played_on: draft.played_on,
    kickoff_time: draft.kickoff_time || null,
    venue: draft.venue || null,
    notes: draft.notes || null,
    status,
    score_a: draft.score_a,
    score_b: draft.score_b,
    players: draft.players.filter((p) => p.side !== null).map((p) => ({ player_id: p.player_id, side: p.side })),
    goals: draft.goals.map((g) => ({
      side: g.side,
      scorer_id: g.scorer_id,
      assist_id: g.is_own_goal ? null : g.assist_id,
      is_own_goal: g.is_own_goal,
      minute: g.minute,
    })),
    goalkeepers: draft.goalkeepers
      .filter((k) => k.player_id)
      .map((k) => ({
        player_id: k.player_id,
        side: k.side,
        goals_conceded: k.goals_conceded,
        from_minute: k.from_minute,
        to_minute: k.to_minute,
      })),
  };
  if (!draft.ratings_locked) {
    payload.ratings = Object.entries(draft.ratings)
      .filter(([, r]) => r.rating !== null)
      .map(([player_id, r]) => ({ player_id, rating: r.rating, comment: r.comment || null }));
  }
  return payload;
}

/** Valori ammessi per un voto: 1, 1.5, ... 10 */
export const RATING_VALUES: number[] = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5);

/** Ricostruisce la bozza modificabile da una partita salvata. */
export function draftFromSaved(input: {
  match: {
    id: string;
    played_on: string;
    kickoff_time: string | null;
    venue: string | null;
    notes: string | null;
    score_a: number | null;
    score_b: number | null;
    ratings_locked: boolean;
  };
  players: { player_id: string; side: Side }[];
  goals: { side: Side; scorer_id: string | null; assist_id: string | null; is_own_goal: boolean; minute: number | null }[];
  keepers: { side: Side; player_id: string; goals_conceded: number; from_minute: number | null; to_minute: number | null }[];
  ratings: { player_id: string; rating: number; comment: string | null }[];
}): MatchDraft {
  const m = input.match;
  return {
    id: m.id,
    played_on: m.played_on,
    kickoff_time: m.kickoff_time ? m.kickoff_time.slice(0, 5) : "",
    venue: m.venue ?? "",
    notes: m.notes ?? "",
    players: input.players.map((p) => ({ player_id: p.player_id, side: p.side })),
    score_a: m.score_a,
    score_b: m.score_b,
    // A prima, poi B (come nella procedura)
    goals: [...input.goals]
      .sort((a, b) => (a.side === b.side ? 0 : a.side === "A" ? -1 : 1))
      .map((g) => ({ key: newKey("g"), ...g })),
    goalkeepers: input.keepers.map((k) => ({ key: newKey("k"), ...k })),
    ratings: Object.fromEntries(
      input.ratings.map((r) => [r.player_id, { rating: Number(r.rating), comment: r.comment ?? "" }]),
    ),
    ratings_locked: m.ratings_locked,
  };
}
