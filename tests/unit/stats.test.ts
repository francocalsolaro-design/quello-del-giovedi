import { describe, expect, it } from "vitest";
import { LEADERBOARDS, goldenBoot, rank } from "@/lib/leaderboards";
import { nextMatchDate, lastMatchDay } from "@/lib/next-match";
import { formatRating, playerName } from "@/lib/format";
import type { PlayerStats } from "@/lib/types";

function s(id: string, o: Partial<PlayerStats>): PlayerStats {
  return {
    player_id: id, appearances: 0, goals: 0, assists: 0, own_goals: 0, goals_per_match: null,
    ratings_count: 0, avg_rating: null, best_rating: null, worst_rating: null,
    gk_appearances: 0, gk_goals_conceded: 0, gk_conceded_per_match: null, gk_clean_sheets: 0, ...o,
  };
}
const board = (k: string) => LEADERBOARDS.find((l) => l.key === k)!;

describe("classifiche", () => {
  const rows = [
    s("a", { appearances: 10, goals: 8, ratings_count: 9, avg_rating: 6.5, goals_per_match: 0.8 }),
    s("b", { appearances: 4, goals: 8, ratings_count: 2, avg_rating: 8, goals_per_match: 2 }),
    s("c", { appearances: 12, goals: 3, ratings_count: 12, avg_rating: 6.5, goals_per_match: 0.25 }),
    s("d", { appearances: 1 }),
    s("e", {}),
  ];

  it("marcatori: pari merito stessa posizione, chi ha meno presenze prima", () => {
    const r = rank(board("goals"), rows);
    expect(r.map((x) => [x.stats.player_id, x.rank])).toEqual([["b", 1], ["a", 1], ["c", 3]]);
  });

  it("media voto: esclude chi non ha voti e rispetta il minimo", () => {
    expect(rank(board("avg_rating"), rows).map((x) => x.stats.player_id)).toEqual(["b", "c", "a"]);
    expect(rank(board("avg_rating"), rows, 5).map((x) => x.stats.player_id)).toEqual(["c", "a"]);
  });

  it("presenze esclude chi non ha mai giocato", () => {
    expect(rank(board("appearances"), rows).map((x) => x.stats.player_id)).toEqual(["c", "a", "b", "d"]);
  });

  it("portieri: meno gol subiti a partita è meglio", () => {
    const gk = [s("x", { gk_appearances: 3, gk_conceded_per_match: 4 }), s("y", { gk_appearances: 3, gk_conceded_per_match: 2.5 })];
    expect(rank(board("goalkeepers"), gk).map((x) => x.stats.player_id)).toEqual(["y", "x"]);
  });

  it("Scarpa d'Oro: capocannoniere, anche ex aequo, nessuno se zero gol", () => {
    expect(goldenBoot(rows).map((r) => r.player_id)).toEqual(["a", "b"]);
    expect(goldenBoot([s("z", {})])).toEqual([]);
  });
});

describe("calendario", () => {
  it("prossimo giovedì (oggi compreso)", () => {
    expect(nextMatchDate({ match_weekday: 4, next_match_date: null }, "2026-12-12")).toBe("2026-12-17"); // sabato → giovedì
    expect(nextMatchDate({ match_weekday: 4, next_match_date: null }, "2026-12-17")).toBe("2026-12-17");
  });
  it("data impostata dall'admin se futura", () => {
    expect(nextMatchDate({ match_weekday: 4, next_match_date: "2026-12-22" }, "2026-12-12")).toBe("2026-12-22");
    expect(nextMatchDate({ match_weekday: 4, next_match_date: "2026-12-01" }, "2026-12-12")).toBe("2026-12-17");
  });
  it("ultimo giovedì per la nuova partita", () => {
    expect(lastMatchDay(4, "2026-12-12")).toBe("2026-12-10");
    expect(lastMatchDay(4, "2026-12-10")).toBe("2026-12-10");
  });
});

describe("formattazione", () => {
  it("voti all'italiana", () => {
    expect(formatRating(6.5)).toBe("6,5");
    expect(formatRating(7)).toBe("7");
    expect(formatRating(null)).toBe("—");
  });
  it("nome giocatore", () => {
    expect(playerName({ first_name: "Mario", last_name: "Rossi", nickname: null })).toBe("Mario R.");
    expect(playerName({ first_name: "Mario", last_name: "Rossi", nickname: "Bomber" })).toBe("Bomber");
  });
});
