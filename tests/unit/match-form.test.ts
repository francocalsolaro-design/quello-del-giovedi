import { describe, expect, it } from "vitest";
import {
  autoFillConceded,
  cleanupAfterLineupChange,
  emptyDraft,
  syncGoalsWithScore,
  toPayload,
  validateDraft,
  type MatchDraft,
} from "@/lib/match-form";

function draft(): MatchDraft {
  const d = emptyDraft("2026-12-10");
  d.players = [
    { player_id: "a1", side: "A" },
    { player_id: "a2", side: "A" },
    { player_id: "b1", side: "B" },
    { player_id: "b2", side: "B" },
  ];
  d.score_a = 2;
  d.score_b = 1;
  d.goals = syncGoalsWithScore(syncGoalsWithScore([], "A", 2), "B", 1);
  d.goals[0].scorer_id = "a1";
  d.goals[0].assist_id = "a2";
  d.goals[1].scorer_id = "b2";
  d.goals[1].is_own_goal = true;
  d.goals[2].scorer_id = "b1";
  d.goalkeepers = [
    { key: "k1", side: "A", player_id: "a2", goals_conceded: 0, from_minute: null, to_minute: null },
    { key: "k2", side: "B", player_id: "b2", goals_conceded: 0, from_minute: null, to_minute: null },
  ];
  d.goalkeepers = autoFillConceded(d);
  d.ratings = { a1: { rating: 7.5, comment: "" }, a2: { rating: 6, comment: "" }, b1: { rating: 6, comment: "" }, b2: { rating: 5, comment: "Autogol" } };
  return d;
}

const errors = (d: MatchDraft) => validateDraft(d).filter((i) => i.level === "error").map((i) => i.code);
const warnings = (d: MatchDraft) => validateDraft(d).filter((i) => i.level === "warning").map((i) => i.code);

describe("procedura nuova partita", () => {
  it("una partita completa e coerente non ha errori né avvisi", () => {
    const d = draft();
    expect(errors(d)).toEqual([]);
    expect(warnings(d)).toEqual([]);
  });

  it("allinea le righe-gol al punteggio", () => {
    let goals = syncGoalsWithScore([], "A", 3);
    expect(goals.filter((g) => g.side === "A")).toHaveLength(3);
    goals = syncGoalsWithScore(goals, "B", 2);
    goals = syncGoalsWithScore(goals, "A", 1);
    expect(goals.filter((g) => g.side === "A")).toHaveLength(1);
    expect(goals.filter((g) => g.side === "B")).toHaveLength(2);
  });

  it("riempie i gol subiti quando c'è un solo portiere", () => {
    const d = draft();
    expect(d.goalkeepers.find((k) => k.side === "A")?.goals_conceded).toBe(1);
    expect(d.goalkeepers.find((k) => k.side === "B")?.goals_conceded).toBe(2);
  });

  it("segnala risultato incoerente con i gol", () => {
    const d = draft();
    d.score_a = 3;
    expect(errors(d)).toContain("score_mismatch");
  });

  it("segnala giocatore inserito due volte", () => {
    const d = draft();
    d.players.push({ player_id: "a1", side: "B" });
    expect(errors(d)).toContain("duplicate_player");
  });

  it("segnala marcatore non presente", () => {
    const d = draft();
    d.goals[0].scorer_id = "zz";
    expect(errors(d)).toContain("scorer_absent");
  });

  it("segnala marcatore della squadra sbagliata e autogol del proprio compagno", () => {
    const d = draft();
    d.goals[0].scorer_id = "b1";
    expect(errors(d)).toContain("goal_side");
    const e = draft();
    e.goals[1].scorer_id = "a1"; // autogol a favore di A commesso da un giocatore di A
    expect(errors(e)).toContain("goal_side");
  });

  it("segnala gol subiti dai portieri incoerenti, anche con cambio portiere", () => {
    const d = draft();
    d.goalkeepers.push({ key: "k3", side: "B", player_id: "b1", goals_conceded: 1, from_minute: 25, to_minute: 50 });
    // ora B ha due turni: 2 + 1 = 3 subiti ma A ha segnato 2
    expect(errors(d)).toContain("gk_mismatch_B");
    d.goalkeepers = d.goalkeepers.map((k) => (k.key === "k2" ? { ...k, goals_conceded: 1 } : k));
    expect(errors(d)).not.toContain("gk_mismatch_B");
  });

  it("gol senza marcatore e voti mancanti sono solo avvisi", () => {
    const d = draft();
    d.goals[2].scorer_id = null;
    delete d.ratings.b1;
    expect(errors(d)).toEqual([]);
    expect(warnings(d)).toEqual(expect.arrayContaining(["unattributed", "unrated"]));
  });

  it("rifiuta voti non validi", () => {
    const d = draft();
    d.ratings.a1.rating = 6.3;
    expect(errors(d)).toContain("bad_rating");
    d.ratings.a1.rating = 10.5;
    expect(errors(d)).toContain("bad_rating");
  });

  it("dopo un cambio di squadra pulisce i riferimenti non più validi", () => {
    let d = draft();
    d.players = d.players.map((p) => (p.player_id === "a1" ? { ...p, side: "B" } : p));
    d = cleanupAfterLineupChange(d);
    expect(d.goals[0].scorer_id).toBeNull(); // a1 ora è in B, non può segnare per A
    expect(d.goals[0].assist_id).toBe("a2");
  });

  it("dopo la rimozione di un giocatore toglie gol, portiere e voto", () => {
    let d = draft();
    d.players = d.players.filter((p) => p.player_id !== "b2");
    d = cleanupAfterLineupChange(d);
    expect(d.goals[1].scorer_id).toBeNull();
    expect(d.goals[1].is_own_goal).toBe(false);
    expect(d.goalkeepers.find((k) => k.key === "k2")?.player_id).toBeNull();
    expect(d.ratings.b2).toBeUndefined();
  });

  it("genera il payload per il database, senza voti se le pagelle sono chiuse", () => {
    const d = draft();
    const p = toPayload(d, "completed") as Record<string, unknown>;
    expect(p.status).toBe("completed");
    expect((p.players as unknown[]).length).toBe(4);
    expect((p.ratings as unknown[]).length).toBe(4);
    d.ratings_locked = true;
    expect("ratings" in toPayload(d, "completed")).toBe(false);
  });
});
