import { describe, expect, it } from "vitest";
import { computeRivalry, filterSeason, hotRivalries, taunts, type RivalryGoal, type RivalryRow } from "@/lib/rivalry";

// Dati FITTIZI, solo per test.
let n = 0;
function match(date: string, a: number, b: number, sides: Record<string, "A" | "B">, extra: Record<string, Partial<RivalryRow>> = {}, season = "s1") {
  n += 1;
  const id = `m${n}`;
  return Object.entries(sides).map(([player, side]): RivalryRow => {
    const gf = side === "A" ? a : b;
    const ga = side === "A" ? b : a;
    return {
      match_id: id, player_id: player, side, played_on: date, match_number: n, season_id: season,
      goals_for: gf, goals_against: ga, team_result: gf > ga ? "V" : gf < ga ? "S" : "P",
      goals: 0, assists: 0, own_goals: 0, rating: null, ...extra[player],
    };
  });
}

describe("rivalità", () => {
  n = 0;
  const rows = [
    ...match("2026-10-01", 5, 1, { mario: "A", luigi: "B", gino: "A" }, { mario: { goals: 3, rating: 8 }, luigi: { rating: 5, own_goals: 1 } }),
    ...match("2026-10-08", 2, 2, { mario: "A", luigi: "B" }, { mario: { goals: 1 }, luigi: { goals: 2, rating: 7 } }),
    ...match("2026-10-15", 3, 1, { mario: "B", luigi: "A", gino: "B" }, { luigi: { goals: 1 } }),
    ...match("2026-10-22", 4, 0, { mario: "A", luigi: "A" }, { mario: { goals: 1 }, luigi: { assists: 1 } }),
    ...match("2026-10-29", 0, 3, { mario: "A", luigi: "B" }, {}, "s2"),
    ...match("2026-11-05", 1, 2, { mario: "A", luigi: "B" }, {}, "s2"),
  ];
  const goals: RivalryGoal[] = [
    { match_id: "m4", scorer_id: "mario", assist_id: "luigi", is_own_goal: false },
    { match_id: "m99", scorer_id: "mario", assist_id: "luigi", is_own_goal: false }, // bozza: ignorata
  ];

  it("separa scontri diretti e partite insieme", () => {
    const r = computeRivalry("mario", "luigi", rows, goals);
    expect(r.versus.map((m) => m.match_id)).toEqual(["m6", "m5", "m3", "m2", "m1"]);
    expect(r.together.map((m) => m.match_id)).toEqual(["m4"]);
    expect([r.a.wins, r.b.wins, r.draws]).toEqual([1, 3, 1]);
    expect([r.a.goals, r.b.goals]).toEqual([4, 3]);
    expect(r.b.ownGoals).toBe(1);
    expect([r.a.avgRating, r.b.avgRating]).toEqual([8, 6]);
    expect(r.a.biggestWin?.match_id).toBe("m1");
    expect(r.streak).toEqual({ who: "b", length: 3 });
    expect(r.team).toEqual({ wins: 1, draws: 0, losses: 0, assistsAtoB: 0, assistsBtoA: 1 });
  });

  it("filtra per stagione", () => {
    const r = computeRivalry("mario", "luigi", filterSeason(rows, "s2"));
    expect([r.a.wins, r.b.wins, r.versus.length, r.together.length]).toEqual([0, 2, 2, 0]);
  });

  it("sfottò coerenti con i numeri", () => {
    const t = taunts(computeRivalry("mario", "luigi", rows, goals), "Mario", "Luigi", 10);
    expect(t[0]).toBe("Testa a testa tirato, ma per ora comanda Luigi: 3 vittorie a 1.");
    expect(t).toContain("Luigi vince da 3 sfide di fila. Mario, tutto bene a casa?");
    expect(t.some((x) => x.startsWith("Gol negli scontri diretti: Mario 4, Luigi 3"))).toBe(true);
    expect(t.some((x) => x.startsWith("Luigi contro Mario ha segnato anche un autogol"))).toBe(true);
    expect(t.some((x) => x.startsWith("In pagella non c'è storia: Mario 8,0 di media, Luigi 6,0"))).toBe(true);
    expect(t.some((x) => x.startsWith("Mario si ricorda ancora il 5-1"))).toBe(false);
    expect(t.some((x) => x.startsWith("Luigi si ricorda ancora il 5-1"))).toBe(true);
    expect(t.at(-1)).toBe("Eppure Luigi ha servito un assist a Mario. Nemici sì, ma con riguardo.");
    expect(taunts(computeRivalry("mario", "luigi", rows, goals), "Mario", "Luigi")).toHaveLength(4);
  });

  it("chi non si è mai affrontato", () => {
    const r = computeRivalry("mario", "gino", rows);
    expect(r.versus).toHaveLength(0);
    expect(taunts(r, "Mario", "Gino")[0]).toMatch(/mai affrontati: sempre nella stessa squadra/);
    expect(taunts(computeRivalry("x", "y", rows), "X", "Y")[0]).toMatch(/evitando/);
  });

  it("dominio totale", () => {
    const r = computeRivalry("luigi", "gino", rows);
    expect(taunts(r, "Luigi", "Gino")[0]).toBe("Parità assoluta: 1 vittoria a testa. Serve la bella, e possibilmente un arbitro.");
    const only = computeRivalry("luigi", "mario", filterSeason(rows, "s2"));
    expect(taunts(only, "Luigi", "Mario")[0]).toMatch(/^Luigi contro Mario non ha mai perso: 2 vittorie su 2/);
  });

  it("sfide più frequenti: chi conduce per primo", () => {
    const hot = hotRivalries(rows);
    expect(hot[0]).toEqual({ aId: "luigi", bId: "mario", played: 5, aWins: 3, bWins: 1, draws: 1 });
    expect(hot.map((h) => `${h.aId}-${h.bId}`)).toEqual(["luigi-mario", "gino-luigi"]);
  });
});
