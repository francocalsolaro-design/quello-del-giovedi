import { describe, expect, it } from "vitest";
import { computeSeasonRecap } from "@/lib/season-recap";
import type { Goal, MatchRow, PlayerMatchRow } from "@/lib/types";

function match(id: string, day: number, a: number, b: number, status: MatchRow["status"] = "completed"): MatchRow {
  return {
    id, played_on: `2026-10-${String(day).padStart(2, "0")}`, kickoff_time: null, venue: null, status,
    score_a: a, score_b: b, ratings_locked: false, notes: null, season_id: "s", season_name: "2026/27",
    match_number: day, outcome: a > b ? "A" : b > a ? "B" : "X",
  };
}

function row(m: MatchRow, player: string, side: "A" | "B", o: Partial<PlayerMatchRow> = {}): PlayerMatchRow {
  const gf = side === "A" ? m.score_a! : m.score_b!;
  const ga = side === "A" ? m.score_b! : m.score_a!;
  return {
    match_id: m.id, player_id: player, side, played_on: m.played_on, match_number: m.match_number, season_id: "s",
    goals_for: gf, goals_against: ga, team_result: gf > ga ? "V" : gf < ga ? "S" : "P",
    goals: 0, assists: 0, own_goals: 0, rating: null, rating_comment: null, was_goalkeeper: false, gk_goals_conceded: null,
    ...o,
  };
}

let gid = 0;
function goal(m: MatchRow, side: "A" | "B", scorer: string, assist: string | null = null, own = false): Goal {
  return { id: `g${++gid}`, match_id: m.id, side, scorer_id: scorer, assist_id: assist, is_own_goal: own, minute: null };
}

// Tre partite: Anna e Bea sempre insieme in A, Carlo sempre in B, Dario solo nella prima.
const m1 = match("m1", 1, 5, 4);
const m2 = match("m2", 8, 3, 1);
const m3 = match("m3", 15, 2, 2);
const draft = match("bozza", 22, 9, 0, "draft");
const rows: PlayerMatchRow[] = [
  row(m1, "anna", "A", { goals: 3, assists: 1, rating: 8 }),
  row(m1, "bea", "A", { goals: 2, assists: 2, rating: 7 }),
  row(m1, "carlo", "B", { goals: 3, rating: 7.5, was_goalkeeper: true, gk_goals_conceded: 5 }),
  row(m1, "dario", "B", { goals: 1, own_goals: 1, rating: 5 }),
  row(m2, "anna", "A", { goals: 1, assists: 1, rating: 7 }),
  row(m2, "bea", "A", { goals: 2, assists: 1, rating: 8, rating_comment: "Che serata" }),
  row(m2, "carlo", "B", { goals: 1, rating: 6, was_goalkeeper: true, gk_goals_conceded: 3 }),
  row(m3, "anna", "A", { goals: 1, rating: 6.5 }),
  row(m3, "bea", "A", { goals: 1, assists: 1, rating: 6 }),
  row(m3, "carlo", "B", { goals: 2, rating: 7 }),
  // la bozza non deve contare
  row(draft, "dario", "A", { goals: 9, rating: 10 }),
];
const goals: Goal[] = [
  goal(m1, "A", "anna", "bea"), goal(m1, "A", "anna", "bea"), goal(m1, "A", "bea", "anna"),
  goal(m2, "A", "bea", "anna"), goal(m2, "A", "anna", "bea"),
  goal(m3, "A", "anna", "bea"),
  goal(m1, "A", "dario", null, true),
  goal(draft, "A", "dario", "bea"),
];

describe("riepilogo della stagione", () => {
  const r = computeSeasonRecap({ matches: [m3, draft, m1, m2], rows, goals });

  it("conta solo le partite completate", () => {
    expect(r.totals).toMatchObject({ matches: 3, goals: 17, goalsPerMatch: 5.7, players: 4, winsA: 2, winsB: 0, draws: 1 });
    expect(r.totals.firstDate).toBe("2026-10-01");
    expect(r.totals.lastDate).toBe("2026-10-15");
    expect(r.totals.ownGoals).toBe(1);
  });

  it("capocannoniere e re degli assist", () => {
    expect(r.topScorer).toEqual({ playerIds: ["carlo"], value: 6, extra: 3 });
    expect(r.topAssist).toEqual({ playerIds: ["bea"], value: 4, extra: 3 });
  });

  it("presenze: chi non ha saltato nessuna partita", () => {
    expect(r.mostPresent?.value).toBe(3);
    expect(r.alwaysPresent).toEqual(["anna", "bea", "carlo"]);
    expect(r.attendanceStreak?.value).toBe(3);
  });

  it("media voto con il minimo di voti", () => {
    expect(r.minRatings).toBe(1);
    // anna 7,17 · bea 7 · carlo 6,83 · dario 5
    expect(r.bestAverage?.playerIds).toEqual(["anna"]);
    expect(r.bestAverage?.value).toBeCloseTo(7.17);
  });

  it("momenti: partita più pazza, vittoria più larga, serata perfetta, triplette", () => {
    expect(r.goalFest).toMatchObject({ matchId: "m1", scoreA: 5, scoreB: 4 });
    expect(r.widestWin).toMatchObject({ matchId: "m2" });
    expect(r.bestNight.map((m) => m.playerId).sort()).toEqual(["anna", "carlo"]);
    expect(r.hatTricks).toHaveLength(2);
    expect(r.topRating.map((m) => [m.playerId, m.matchId])).toEqual([["anna", "m1"], ["bea", "m2"]]);
  });

  it("strisce, percentuale vittorie e portiere", () => {
    expect(r.winStreak).toMatchObject({ playerIds: ["anna", "bea"], value: 2 });
    expect(r.bestWinRate).toMatchObject({ playerIds: ["anna", "bea"], value: 67 });
    expect(r.goalkeeper).toMatchObject({ playerIds: ["carlo"], value: 4, extra: 2 });
    expect(r.ownGoalKing).toMatchObject({ playerIds: ["dario"], value: 1 });
  });

  it("coppia d'oro: assist in entrambe le direzioni", () => {
    expect(r.bestDuo).toEqual({ playerIds: ["anna", "bea"], goals: 6 });
  });

  it("stagione vuota: nessun record", () => {
    const e = computeSeasonRecap({ matches: [], rows: [], goals: [] });
    expect(e.totals.matches).toBe(0);
    expect(e.topScorer).toBeNull();
    expect(e.goalFest).toBeNull();
    expect(e.bestNight).toEqual([]);
    expect(e.bestDuo).toBeNull();
  });
});
