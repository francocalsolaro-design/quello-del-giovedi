import Link from "next/link";
import { EmptyState, MoreLink, PageHeader, SeasonTabs, Section, TeamDot } from "@/components/ui";
import { getPlayerStats, getPlayersById, getSeasons, getTeamStats } from "@/lib/data";
import { formatDecimal, playerName } from "@/lib/format";
import { LEADERBOARDS, rank, type LeaderboardKey } from "@/lib/leaderboards";

export const metadata = { title: "Classifiche" };

export default async function StandingsPage({ searchParams }: PageProps<"/classifiche">) {
  const sp = await searchParams;
  const seasonId = typeof sp.stagione === "string" && sp.stagione ? sp.stagione : null;
  const key = (typeof sp.tipo === "string" ? sp.tipo : "goals") as LeaderboardKey;
  const def = LEADERBOARDS.find((l) => l.key === key) ?? LEADERBOARDS[0];
  const min = Math.max(0, Number(typeof sp.min === "string" ? sp.min : 0) || 0);

  const [seasons, stats, teamStats, players] = await Promise.all([
    getSeasons(),
    getPlayerStats(seasonId),
    getTeamStats(seasonId),
    getPlayersById(),
  ]);
  const rows = rank(def, stats, min);
  const isAvg = def.decimals > 0;
  const qs = (o: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const merged = { stagione: seasonId, tipo: def.key, min: min || null, ...o };
    Object.entries(merged).forEach(([k, v]) => v !== null && v !== "" && v !== 0 && p.set(k, String(v)));
    const s = p.toString();
    return `/classifiche${s ? `?${s}` : ""}`;
  };

  return (
    <div>
      <PageHeader title="Classifiche" action={<MoreLink href="/classifiche/confronto">Confronta stagioni</MoreLink>} />
      <SeasonTabs seasons={seasons} current={seasonId} hrefFor={(sid) => qs({ stagione: sid })} />

      {/* Squadre */}
      <Section title="Squadre">
        <div className="card overflow-x-auto">
          <table className="tabular w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2.5 text-left font-medium">Squadra</th>
                <th className="px-1.5 py-2.5 font-medium" title="Giocate">G</th>
                <th className="px-1.5 py-2.5 font-medium" title="Vinte">V</th>
                <th className="px-1.5 py-2.5 font-medium" title="Pareggiate">N</th>
                <th className="px-1.5 py-2.5 font-medium" title="Perse">P</th>
                <th className="px-1.5 py-2.5 font-medium" title="Gol fatti">GF</th>
                <th className="px-1.5 py-2.5 font-medium" title="Gol subiti">GS</th>
                <th className="px-3 py-2.5 font-medium" title="Differenza reti">DR</th>
              </tr>
            </thead>
            <tbody>
              {teamStats.map((t) => (
                <tr key={t.side} className="border-b border-line last:border-0">
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-2 font-semibold">
                      <TeamDot team={t} /> {t.name}
                    </span>
                  </td>
                  <td className="px-1.5 text-center">{t.played}</td>
                  <td className="px-1.5 text-center font-bold text-lime">{t.wins}</td>
                  <td className="px-1.5 text-center">{t.draws}</td>
                  <td className="px-1.5 text-center">{t.losses}</td>
                  <td className="px-1.5 text-center">{t.goals_for}</td>
                  <td className="px-1.5 text-center">{t.goals_against}</td>
                  <td className="px-3 text-center font-semibold">{t.goal_diff > 0 ? `+${t.goal_diff}` : t.goal_diff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Individuali */}
      <Section title="Classifiche individuali">
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {LEADERBOARDS.map((l) => (
            <Link key={l.key} href={qs({ tipo: l.key })} className={`chip shrink-0 ${l.key === def.key ? "chip-active" : ""}`}>
              {l.label}
            </Link>
          ))}
        </div>
        {isAvg && (
          <div className="mb-3 flex items-center gap-2 text-sm">
            <span className="text-muted">Minimo:</span>
            {[0, 3, 5, 10].map((n) => (
              <Link key={n} href={qs({ min: n })} className={`chip min-h-8 px-3 ${min === n ? "chip-active" : ""}`}>
                {n === 0 ? "nessuno" : n}
              </Link>
            ))}
          </div>
        )}
        {rows.length === 0 ? (
          <EmptyState title="Classifica vuota">Ancora nessun dato per questa classifica.</EmptyState>
        ) : (
          <div className="card overflow-hidden">
            <table className="tabular w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr className="border-b border-line">
                  <th className="w-10 px-3 py-2.5 text-left font-medium">#</th>
                  <th className="px-2 py-2.5 text-left font-medium">Giocatore</th>
                  <th className="px-2 py-2.5 text-center font-medium" title="Presenze">Pres.</th>
                  {(def.key === "avg_rating") && <th className="px-2 py-2.5 text-center font-medium" title="Voti ricevuti">Voti</th>}
                  {def.key === "goalkeepers" && <th className="px-2 py-2.5 text-center font-medium" title="Partite in porta">In porta</th>}
                  <th className="px-3 py-2.5 text-right font-medium">{def.short}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.stats.player_id} className="border-b border-line last:border-0">
                    <td className={`px-3 py-3 font-display text-lg font-bold ${r.rank === 1 ? "text-lime" : "text-muted"}`}>{r.rank}</td>
                    <td className="px-2">
                      <Link href={`/giocatori/${r.stats.player_id}`} className="font-medium hover:text-lime">
                        {playerName(players.get(r.stats.player_id))}
                      </Link>
                    </td>
                    <td className="px-2 text-center text-muted">{r.stats.appearances}</td>
                    {def.key === "avg_rating" && <td className="px-2 text-center text-muted">{r.stats.ratings_count}</td>}
                    {def.key === "goalkeepers" && <td className="px-2 text-center text-muted">{r.stats.gk_appearances}</td>}
                    <td className="px-3 text-right font-display text-xl font-bold">
                      {isAvg ? formatDecimal(r.value, def.decimals) : r.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">{def.note}</p>
      </Section>
    </div>
  );
}
