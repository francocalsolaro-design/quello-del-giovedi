import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, EmptyState, PageHeader, SeasonTabs, Section } from "@/components/ui";
import { getPhotoUrls, getPlayers, getSeasons } from "@/lib/data";
import { formatDateShort, formatDecimal, initials, playerName } from "@/lib/format";
import { computeRivalry, filterSeason, hotRivalries, taunts, type SharedMatch } from "@/lib/rivalry";
import { getRivalryGoals, getRivalryRows } from "@/lib/rivalry-data";
import type { Player } from "@/lib/types";

export const metadata = { title: "Rivalità" };

const href = (a: string | null, b: string | null, season: string | null = null) => {
  const p = new URLSearchParams();
  if (a) p.set("a", a);
  if (b) p.set("b", b);
  if (season) p.set("stagione", season);
  const s = p.toString();
  return `/giocatori/rivalita${s ? `?${s}` : ""}`;
};

export default async function RivalryPage({ searchParams }: PageProps<"/giocatori/rivalita">) {
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const [players, seasons] = await Promise.all([getPlayers(), getSeasons()]);
  const byId = new Map(players.map((p) => [p.id, p]));
  const aId = str(sp.a) && byId.has(str(sp.a)!) ? str(sp.a) : null;
  const bId = str(sp.b) && byId.has(str(sp.b)!) && str(sp.b) !== aId ? str(sp.b) : null;
  const seasonId = seasons.some((s) => s.id === str(sp.stagione)) ? str(sp.stagione) : null;

  // Prima i giocatori fissi, poi ospiti e non attivi
  const options = [...players].sort(
    (x, y) => Number(!x.is_active || x.is_guest) - Number(!y.is_active || y.is_guest) || playerName(x).localeCompare(playerName(y), "it", { numeric: true }),
  );

  const picker = (
    <form method="get" action="/giocatori/rivalita" className="mb-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <PlayerSelect name="a" label="Primo giocatore" value={aId} players={options} />
      <span className="font-display text-sm font-bold uppercase text-muted">vs</span>
      <PlayerSelect name="b" label="Secondo giocatore" value={bId} players={options} />
      {seasonId && <input type="hidden" name="stagione" value={seasonId} />}
      <button className="btn-primary col-span-3 min-h-11">Sfida</button>
    </form>
  );

  if (!aId || !bId) {
    const rows = await getRivalryRows();
    const hot = hotRivalries(filterSeason(rows, seasonId));
    return (
      <div>
        <PageHeader back="/giocatori" title="Rivalità" subtitle="Scegli due giocatori e scopri chi comanda davvero." />
        {picker}
        <SeasonTabs seasons={seasons} current={seasonId} hrefFor={(sid) => href(aId, bId, sid)} />
        <Section title="Le sfide più frequenti">
          {hot.length === 0 ? (
            <EmptyState title="Ancora nessuna sfida">Le rivalità compariranno dopo le prime partite completate.</EmptyState>
          ) : (
            <ul className="card divide-y divide-line">
              {hot.map((h) => (
                <li key={`${h.aId}-${h.bId}`}>
                  <Link href={href(h.aId, h.bId, seasonId)} className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {playerName(byId.get(h.aId))} <span className="text-muted">vs</span> {playerName(byId.get(h.bId))}
                    </span>
                    <span className="tabular font-display text-lg font-bold">
                      {h.aWins}-{h.bWins}
                    </span>
                    <span className="w-24 text-right text-xs text-muted">
                      {h.played} {h.played === 1 ? "sfida" : "sfide"}
                      {h.draws > 0 && ` · ${h.draws} pari`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">Conta le partite in cui i due giocavano in squadre opposte.</p>
        </Section>
      </div>
    );
  }

  const a = byId.get(aId)!;
  const b = byId.get(bId)!;
  const [rows, goals, photos] = await Promise.all([getRivalryRows([aId, bId]), getRivalryGoals([aId, bId]), getPhotoUrls([a, b])]);
  const r = computeRivalry(aId, bId, filterSeason(rows, seasonId), goals);
  const nameA = playerName(a);
  const nameB = playerName(b);
  const lines = taunts(r, nameA, nameB);
  const n = r.versus.length;
  const t = r.team;
  const tp = t.wins + t.draws + t.losses;
  const margin = (m: SharedMatch | null, side: "a" | "b") =>
    m ? `${(side === "a" ? m.a : m.b).goals_for}-${(side === "a" ? m.a : m.b).goals_against}` : "—";

  return (
    <div>
      <PageHeader
        back="/giocatori"
        title="Rivalità"
        action={
          <Link href={href(bId, aId, seasonId)} className="btn-secondary min-h-11 px-4" aria-label="Inverti i giocatori">
            ⇄
          </Link>
        }
      />
      {picker}
      <SeasonTabs seasons={seasons} current={seasonId} hrefFor={(sid) => href(aId, bId, sid)} />

      <div className="card p-4" data-testid="testa-a-testa">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <Fighter player={a} url={photos[aId]} lead={r.a.wins > r.b.wins} />
          <div className="text-center">
            <div className="tabular font-display text-5xl font-extrabold text-fg">
              {r.a.wins}
              <span className="mx-1.5 text-muted">-</span>
              {r.b.wins}
            </div>
            <div className="mt-1 text-xs text-muted">
              {n === 0 ? "mai affrontati" : `${n} ${n === 1 ? "sfida" : "sfide"} · ${r.draws} pari`}
            </div>
          </div>
          <Fighter player={b} url={photos[bId]} lead={r.b.wins > r.a.wins} />
        </div>
      </div>

      {lines.length > 0 && (
        <Section title="Sfottò">
          <ul className="card space-y-3 border-lime/40 p-4 text-sm" data-testid="sfotto">
            {lines.map((l) => (
              <li key={l} className="flex gap-2">
                <span aria-hidden>🔥</span>
                <span>{l}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Frasi scritte in automatico dai numeri. Prendersela è vietato.</p>
        </Section>
      )}

      {n > 0 && (
        <Section title="Faccia a faccia">
          <div className="card divide-y divide-line">
            <Compare label="Vittorie" a={r.a.wins} b={r.b.wins} />
            <Compare label="Gol segnati" a={r.a.goals} b={r.b.goals} />
            <Compare label="Assist" a={r.a.assists} b={r.b.assists} />
            <Compare label="Autogol" a={r.a.ownGoals} b={r.b.ownGoals} lowerIsBetter />
            <Compare
              label="Media voto"
              a={r.a.avgRating}
              b={r.b.avgRating}
              show={(v) => formatDecimal(v, 1)}
            />
            <Compare
              label="Vittoria più larga"
              a={r.a.biggestWin ? Math.abs(r.a.biggestWin.a.goals_for - r.a.biggestWin.a.goals_against) : null}
              b={r.b.biggestWin ? Math.abs(r.b.biggestWin.b.goals_for - r.b.biggestWin.b.goals_against) : null}
              show={(_, side) => margin(side === "a" ? r.a.biggestWin : r.b.biggestWin, side)}
            />
          </div>
          <p className="mt-2 text-xs text-muted">Solo le partite in cui erano in squadre opposte.</p>
        </Section>
      )}

      <Section title="Nella stessa squadra">
        {tp === 0 ? (
          <p className="text-sm text-muted">Mai insieme nella stessa squadra{seasonId ? " in questa stagione" : ""}.</p>
        ) : (
          <div className="card grid grid-cols-3 divide-x divide-line text-center">
            <Mini label="partite" value={tp} />
            <Mini label="V-N-S" value={`${t.wins}-${t.draws}-${t.losses}`} />
            <Mini label="assist tra loro" value={t.assistsAtoB + t.assistsBtoA} />
          </div>
        )}
      </Section>

      {n > 0 && (
        <Section title="Gli scontri diretti">
          <ul className="card divide-y divide-line">
            {r.versus.map((m) => (
              <li key={m.match_id}>
                <Link href={`/partite/${m.match_id}`} className="flex items-center gap-3 px-4 py-3">
                  <span
                    title={m.winner === "x" ? "Pareggio" : `Ha vinto ${playerName(m.winner === "a" ? a : b)}`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold ${
                      m.winner === "x" ? "bg-panel-2 text-fg" : "bg-lime text-ink"
                    }`}
                  >
                    {m.winner === "x" ? "X" : initials(m.winner === "a" ? a : b)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm">
                      <span className="tabular font-semibold">
                        {nameA} {m.a.goals_for}-{m.a.goals_against} {nameB}
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      #{m.match_number} · {formatDateShort(m.played_on)}
                      {m.a.goals + m.b.goals > 0 && ` · ⚽ ${m.a.goals}-${m.b.goals}`}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function PlayerSelect({ name, label, value, players }: { name: string; label: string; value: string | null; players: Player[] }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="input min-w-0" aria-label={label} required>
      <option value="" disabled>
        Scegli…
      </option>
      {players.map((p) => (
        <option key={p.id} value={p.id}>
          {playerName(p)}
          {p.is_guest ? " (ospite)" : ""}
        </option>
      ))}
    </select>
  );
}

function Fighter({ player, url, lead }: { player: Player; url?: string; lead: boolean }) {
  return (
    <Link href={`/giocatori/${player.id}`} className="flex min-w-0 flex-col items-center gap-2 text-center">
      <span className={`rounded-full ${lead ? "ring-2 ring-lime ring-offset-2 ring-offset-panel" : ""}`}>
        <Avatar player={player} url={url} size={64} />
      </span>
      <span className="w-full truncate text-sm font-semibold">
        {lead && <span aria-label="in vantaggio">👑 </span>}
        {playerName(player)}
      </span>
    </Link>
  );
}

function Compare({
  label,
  a,
  b,
  lowerIsBetter = false,
  show = (v) => String(v ?? "—"),
}: {
  label: string;
  a: number | null;
  b: number | null;
  lowerIsBetter?: boolean;
  show?: (v: number | null, side: "a" | "b") => ReactNode;
}) {
  const best = a === null || b === null || a === b ? null : (a > b) !== lowerIsBetter ? "a" : "b";
  const cell = (side: "a" | "b", v: number | null) => (
    <span className={`tabular w-16 font-display text-xl font-bold ${side === "a" ? "text-left" : "text-right"} ${best === side ? "text-lime" : "text-fg"}`}>
      {show(v, side)}
    </span>
  );
  return (
    <div className="flex items-center gap-2 px-4 py-2.5">
      {cell("a", a)}
      <span className="flex-1 text-center text-xs uppercase tracking-wider text-muted">{label}</span>
      {cell("b", b)}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="px-2 py-3">
      <div className="tabular font-display text-2xl font-bold">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  );
}
