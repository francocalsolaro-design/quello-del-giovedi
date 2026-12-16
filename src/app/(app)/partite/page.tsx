import Link from "next/link";
import { IconChevron, IconPlus } from "@/components/icons";
import { Badge, EmptyState, PageHeader, TeamDot } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDrafts, getMatches, getMatchPhotoUrls, getPlayers, getSeasons, getTeams } from "@/lib/data";
import { formatDateShort, playerName } from "@/lib/format";
import type { MatchRow, Side, Team } from "@/lib/types";

export const metadata = { title: "Partite" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);

export default async function MatchesPage({ searchParams }: PageProps<"/partite">) {
  const sp = await searchParams;
  const filters = {
    seasonId: str(sp.stagione),
    playerId: str(sp.giocatore),
    side: (str(sp.squadra) as Side | null) ?? null,
    from: str(sp.dal),
    to: str(sp.al),
    outcome: str(sp.esito) as "A" | "B" | "X" | null,
  };
  const [viewer, seasons, players, teams] = await Promise.all([getViewer(), getSeasons(), getPlayers(), getTeams()]);
  const [allMatches, drafts, photos] = await Promise.all([
    getMatches({ ...filters, side: filters.playerId ? filters.side : null }),
    viewer?.isAdmin ? getDrafts() : Promise.resolve([]),
    getMatchPhotoUrls(),
  ]);
  // "Squadra" vale insieme al giocatore (partite giocate in quella squadra); "Esito" filtra per risultato.
  const matches = filters.outcome ? allMatches.filter((m) => m.outcome === filters.outcome) : allMatches;
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div>
      <PageHeader
        title="Partite"
        subtitle={`${matches.length} ${matches.length === 1 ? "partita" : "partite"}${hasFilters ? " trovate" : " in archivio"}`}
        action={
          viewer?.isAdmin && (
            <Link href="/partite/nuova" className="btn-primary min-h-11 px-4">
              <IconPlus /> Nuova
            </Link>
          )
        }
      />

      <details className="card mb-5 p-4" open={hasFilters}>
        <summary className="cursor-pointer select-none font-semibold">Filtri{hasFilters && " (attivi)"}</summary>
        <form className="mt-4 grid grid-cols-2 gap-3" method="get">
          <div className="col-span-2">
            <label className="label" htmlFor="stagione">Stagione</label>
            <select id="stagione" name="stagione" defaultValue={filters.seasonId ?? ""} className="input">
              <option value="">Tutte le stagioni</option>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="giocatore">Giocatore</label>
            <select id="giocatore" name="giocatore" defaultValue={filters.playerId ?? ""} className="input">
              <option value="">Tutti i giocatori</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>{playerName(p)} ({p.first_name} {p.last_name})</option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="squadra">Squadra del giocatore</label>
            <select id="squadra" name="squadra" defaultValue={filters.side ?? ""} className="input">
              <option value="">Qualsiasi</option>
              <option value="A">{teams.A.name}</option>
              <option value="B">{teams.B.name}</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="esito">Esito</label>
            <select id="esito" name="esito" defaultValue={filters.outcome ?? ""} className="input">
              <option value="">Tutti</option>
              <option value="A">Vittorie {teams.A.name}</option>
              <option value="B">Vittorie {teams.B.name}</option>
              <option value="X">Pareggi</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="dal">Dal</label>
            <input id="dal" name="dal" type="date" defaultValue={filters.from ?? ""} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="al">Al</label>
            <input id="al" name="al" type="date" defaultValue={filters.to ?? ""} className="input" />
          </div>
          <button className="btn-primary col-span-1">Filtra</button>
          <Link href="/partite" className="btn-secondary col-span-1">Azzera</Link>
        </form>
      </details>

      {drafts.length > 0 && (
        <div className="mb-5 space-y-2">
          <h2 className="h-display text-sm text-warn">Bozze da completare</h2>
          {drafts.map((m) => (
            <Link key={m.id} href={`/partite/${m.id}/modifica`} className="card flex items-center justify-between border-warn/30 p-4">
              <span className="font-medium">{formatDateShort(m.played_on)}</span>
              <Badge tone="warn">Bozza</Badge>
            </Link>
          ))}
        </div>
      )}

      {matches.length === 0 ? (
        <EmptyState title={hasFilters ? "Nessun risultato" : "Archivio vuoto"}>
          {hasFilters ? "Nessuna partita corrisponde ai filtri scelti." : "Le partite registrate compariranno qui."}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {matches.map((m) => (
            <li key={m.id}>
              <MatchCard match={m} teams={teams} photo={photos[m.id]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MatchCard({ match: m, teams, photo }: { match: MatchRow; teams: Record<Side, Team>; photo?: string }) {
  const winA = m.outcome === "A";
  const winB = m.outcome === "B";
  return (
    <Link href={`/partite/${m.id}`} className="card flex items-center gap-3 p-4 transition hover:border-muted">
      <div className="w-14 shrink-0 text-center">
        <div className="tabular font-display text-lg font-bold text-lime">#{m.match_number}</div>
        <div className="text-[11px] leading-tight text-muted">{formatDateShort(m.played_on)}</div>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <TeamDot team={teams.A} />
          <span className={`flex-1 truncate ${winA ? "font-bold text-fg" : "text-muted"}`}>{teams.A.name}</span>
          <span className={`tabular font-display text-xl font-bold ${winA ? "text-fg" : "text-muted"}`}>{m.score_a}</span>
        </div>
        <div className="flex items-center gap-2">
          <TeamDot team={teams.B} />
          <span className={`flex-1 truncate ${winB ? "font-bold text-fg" : "text-muted"}`}>{teams.B.name}</span>
          <span className={`tabular font-display text-xl font-bold ${winB ? "text-fg" : "text-muted"}`}>{m.score_b}</span>
        </div>
      </div>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${photo}&f=mini`}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-line"
        />
      )}
      <IconChevron className="shrink-0 text-muted" />
    </Link>
  );
}
