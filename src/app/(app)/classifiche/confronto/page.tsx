import { EmptyState, PageHeader, Section } from "@/components/ui";
import { getPlayerStats, getPlayersById, getSeasons, getTeamStats } from "@/lib/data";
import { formatDecimal, playerName } from "@/lib/format";
import type { PlayerStats } from "@/lib/types";

export const metadata = { title: "Confronto stagioni" };

export default async function ComparePage({ searchParams }: PageProps<"/classifiche/confronto">) {
  const sp = await searchParams;
  const seasons = await getSeasons();
  if (seasons.length < 2) {
    return (
      <div>
        <PageHeader back="/classifiche" title="Confronto stagioni" />
        <EmptyState title="Servono due stagioni">Il confronto sarà disponibile quando ci saranno almeno due stagioni.</EmptyState>
      </div>
    );
  }
  const a = (typeof sp.a === "string" && seasons.find((s) => s.id === sp.a)) || seasons[1];
  const b = (typeof sp.b === "string" && seasons.find((s) => s.id === sp.b)) || seasons[0];
  const [sa, sb, ta, tb, players] = await Promise.all([
    getPlayerStats(a.id),
    getPlayerStats(b.id),
    getTeamStats(a.id),
    getTeamStats(b.id),
    getPlayersById(),
  ]);
  const byA = new Map(sa.map((s) => [s.player_id, s]));
  const byB = new Map(sb.map((s) => [s.player_id, s]));
  const ids = [...new Set([...sa, ...sb].filter((s) => s.appearances > 0).map((s) => s.player_id))].sort(
    (x, y) => (byB.get(y)?.goals ?? 0) + (byA.get(y)?.goals ?? 0) - ((byB.get(x)?.goals ?? 0) + (byA.get(x)?.goals ?? 0)),
  );
  const totals = (rows: PlayerStats[]) => ({
    goals: rows.reduce((s, r) => s + r.goals, 0),
    apps: rows.reduce((s, r) => s + r.appearances, 0),
  });

  return (
    <div>
      <PageHeader back="/classifiche" title="Confronto stagioni" />
      <form method="get" className="mb-5 grid grid-cols-[1fr_1fr_auto] gap-2">
        <select name="a" defaultValue={a.id} className="input" aria-label="Prima stagione">
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select name="b" defaultValue={b.id} className="input" aria-label="Seconda stagione">
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="btn-primary px-4">Vai</button>
      </form>

      <Section title="Squadre">
        <div className="card overflow-x-auto">
          <table className="tabular w-full text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Squadra</th>
                <th className="px-2 py-2 font-medium">{a.name} V-N-P</th>
                <th className="px-2 py-2 font-medium">{b.name} V-N-P</th>
              </tr>
            </thead>
            <tbody>
              {ta.map((t) => {
                const u = tb.find((x) => x.side === t.side)!;
                return (
                  <tr key={t.side} className="border-b border-line last:border-0">
                    <td className="px-3 py-3 font-semibold">{t.name}</td>
                    <td className="px-2 text-center">{t.wins}-{t.draws}-{t.losses} <span className="text-muted">({t.goals_for}:{t.goals_against})</span></td>
                    <td className="px-2 text-center">{u.wins}-{u.draws}-{u.losses} <span className="text-muted">({u.goals_for}:{u.goals_against})</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">
          Gol totali: {a.name} {totals(sa).goals} · {b.name} {totals(sb).goals}
        </p>
      </Section>

      <Section title="Giocatori">
        <div className="card overflow-x-auto">
          <table className="tabular w-full text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium" rowSpan={2}>Giocatore</th>
                <th className="px-2 pt-2 font-medium" colSpan={3}>{a.name}</th>
                <th className="px-2 pt-2 font-medium" colSpan={3}>{b.name}</th>
              </tr>
              <tr className="border-b border-line text-[10px]">
                <th className="px-1 pb-2 font-medium">Pres</th><th className="px-1 pb-2 font-medium">Gol</th><th className="px-1 pb-2 font-medium">Media</th>
                <th className="px-1 pb-2 font-medium">Pres</th><th className="px-1 pb-2 font-medium">Gol</th><th className="px-1 pb-2 font-medium">Media</th>
              </tr>
            </thead>
            <tbody>
              {ids.map((id) => {
                const x = byA.get(id);
                const y = byB.get(id);
                return (
                  <tr key={id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2.5 font-medium">{playerName(players.get(id))}</td>
                    <td className="px-1 text-center text-muted">{x?.appearances ?? 0}</td>
                    <td className="px-1 text-center">{x?.goals ?? 0}</td>
                    <td className="px-1 text-center">{formatDecimal(x?.avg_rating, 1)}</td>
                    <td className="px-1 text-center text-muted">{y?.appearances ?? 0}</td>
                    <td className="px-1 text-center">{y?.goals ?? 0}</td>
                    <td className="px-1 text-center">{formatDecimal(y?.avg_rating, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
