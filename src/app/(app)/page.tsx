import Link from "next/link";
import { IconChevron, IconClock, IconPin, IconPlus, IconStar } from "@/components/icons";
import { Avatar, Badge, EmptyState, MoreLink, ScoreLine, Section, StatTile } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import {
  getAnnouncements,
  getAwards,
  getCurrentSeason,
  getDrafts,
  getMatchRows,
  getMatches,
  getPhotoUrls,
  getPlayerStats,
  getPlayersById,
  getSeasons,
  getSettings,
  getTeams,
  getWinners,
} from "@/lib/data";
import { formatDateLong, formatDateShort, formatRating, playerName, todayInItaly } from "@/lib/format";
import { LEADERBOARDS, rank } from "@/lib/leaderboards";
import { nextMatchDate } from "@/lib/next-match";

export default async function HomePage() {
  const today = todayInItaly();
  const [viewer, settings, teams, matches, season, playersById, announcements, winners, awards, seasons] =
    await Promise.all([
      getViewer(),
      getSettings(),
      getTeams(),
      getMatches(),
      getCurrentSeason(today),
      getPlayersById(),
      getAnnouncements(4),
      getWinners(),
      getAwards(),
      getSeasons(),
    ]);
  const last = matches[0] ?? null;
  const [stats, lastRows, drafts] = await Promise.all([
    getPlayerStats(season?.id ?? null),
    last ? getMatchRows(last.id) : Promise.resolve([]),
    viewer?.isAdmin ? getDrafts() : Promise.resolve([]),
  ]);

  const scorers = rank(LEADERBOARDS[0], stats).slice(0, 5);
  const rated = lastRows.filter((r) => r.rating !== null);
  const best = rated.length ? Math.max(...rated.map((r) => r.rating as number)) : null;
  const mvps = best === null ? [] : rated.filter((r) => r.rating === best);
  const photos = await getPhotoUrls(mvps.map((m) => playersById.get(m.player_id)!).filter(Boolean));
  const next = nextMatchDate(settings, today);
  const awardName = new Map(awards.map((a) => [a.id, a.name]));
  const seasonName = new Map(seasons.map((s) => [s.id, s.name]));
  const seasonMatches = season ? matches.filter((m) => m.season_id === season.id).length : null;

  return (
    <div>
      {viewer?.isAdmin && (
        <Link href="/partite/nuova" className="btn-primary mb-5 w-full text-lg">
          <IconPlus /> Registra nuova partita
        </Link>
      )}

      {drafts.length > 0 && (
        <Link href={`/partite/${drafts[0].id}/modifica`} className="card mb-5 flex items-center justify-between border-warn/40 p-4">
          <div>
            <div className="text-sm font-semibold text-warn">
              {drafts.length === 1 ? "1 partita in bozza" : `${drafts.length} partite in bozza`}
            </div>
            <div className="text-xs text-muted">Completa: {formatDateShort(drafts[0].played_on)}</div>
          </div>
          <Badge tone="warn">Completa</Badge>
        </Link>
      )}

      {/* Ultima partita */}
      {last ? (
        <Link href={`/partite/${last.id}`} className="card block bg-gradient-to-b from-pitch/25 to-panel p-5">
          <div className="mb-4 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
            <span>Ultima partita · #{last.match_number}</span>
            <span>{formatDateShort(last.played_on)}</span>
          </div>
          <ScoreLine teams={teams} scoreA={last.score_a} scoreB={last.score_b} size="lg" />
          <div className="mt-4 text-center text-sm text-muted">
            {last.outcome === "X" ? "Pareggio" : `Vittoria ${teams[last.outcome as "A" | "B"].name}`}
          </div>
        </Link>
      ) : (
        <EmptyState title="Nessuna partita ancora">
          L&apos;archivio è vuoto: la prima partita registrata comparirà qui.
        </EmptyState>
      )}

      {/* Prossimo appuntamento e contatori */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="card col-span-2 p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-muted">Prossimo appuntamento</div>
          <div className="mt-1 font-display text-2xl font-bold capitalize text-lime">{formatDateLong(next)}</div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1">
              <IconClock width={16} height={16} /> {settings.kickoff_time.slice(0, 5)}
            </span>
            {settings.default_venue && (
              <span className="flex items-center gap-1">
                <IconPin width={16} height={16} /> {settings.default_venue}
              </span>
            )}
          </div>
          {settings.next_match_note && next === settings.next_match_date && (
            <p className="mt-2 text-sm text-fg">{settings.next_match_note}</p>
          )}
        </div>
        <StatTile label="Partite disputate" value={matches.length} hint="dall'inizio" />
        <StatTile
          label={season ? `Stagione ${season.name}` : "Stagione"}
          value={seasonMatches ?? "—"}
          hint={season ? "partite in stagione" : "nessuna stagione attiva"}
        />
      </div>

      {/* Riepilogo della stagione */}
      {matches.length > 0 && (
        <Link
          href="/riepilogo"
          className="card mt-4 flex items-center gap-4 border-lime/40 bg-gradient-to-r from-lime/15 to-panel p-4"
        >
          <span className="text-3xl" aria-hidden>
            ✨
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl font-bold uppercase">Riepilogo della stagione</div>
            <div className="text-sm text-muted">Record, protagonisti e momenti migliori</div>
          </div>
          <IconChevron className="text-lime" />
        </Link>
      )}

      {/* Migliore della settimana */}
      {last && (
        <Section title="Migliore della settimana">
          {mvps.length > 0 ? (
            <div className="space-y-2">
              {mvps.map((m) => {
                const p = playersById.get(m.player_id);
                if (!p) return null;
                return (
                  <Link key={m.player_id} href={`/giocatori/${p.id}`} className="card flex items-center gap-4 p-4">
                    <Avatar player={p} url={photos[p.id]} size={56} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-xl font-bold uppercase">{playerName(p)}</div>
                      <div className="text-sm text-muted">
                        {m.goals > 0 && `${m.goals} gol · `}
                        {m.assists > 0 && `${m.assists} assist · `}
                        {m.rating_comment ?? "Voto più alto in pagella"}
                      </div>
                    </div>
                    <div className="flex flex-col items-center">
                      <IconStar className="text-lime" width={18} height={18} />
                      <span className="tabular font-display text-3xl font-extrabold text-lime">{formatRating(m.rating)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted">Pagelle dell&apos;ultima partita non ancora disponibili.</p>
          )}
        </Section>
      )}

      {/* Marcatori */}
      <Section title={season ? `Marcatori ${season.name}` : "Marcatori All Time"} action={<MoreLink href="/classifiche" />}>
        {scorers.length > 0 ? (
          <ol className="card divide-y divide-line">
            {scorers.map((r) => {
              const p = playersById.get(r.stats.player_id);
              return (
                <li key={r.stats.player_id}>
                  <Link href={`/giocatori/${r.stats.player_id}`} className="flex items-center gap-3 px-4 py-3">
                    <span className={`tabular w-6 font-display text-lg font-bold ${r.rank === 1 ? "text-lime" : "text-muted"}`}>
                      {r.rank}
                    </span>
                    <span className="flex-1 truncate font-medium">{playerName(p)}</span>
                    <span className="text-xs text-muted">{r.stats.appearances} pres.</span>
                    <span className="tabular w-8 text-right font-display text-xl font-bold">{r.value}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted">Nessun gol registrato{season ? " in questa stagione" : ""}.</p>
        )}
      </Section>

      {/* Notizie e riconoscimenti */}
      <Section title="Notizie e riconoscimenti" action={viewer?.isAdmin ? <MoreLink href="/gestione/notizie">Gestisci</MoreLink> : undefined}>
        {announcements.length === 0 && winners.length === 0 ? (
          <p className="text-sm text-muted">Ancora nessuna notizia.</p>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <article key={a.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{a.title}</h3>
                  {a.pinned && <Badge tone="lime">In evidenza</Badge>}
                </div>
                {a.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{a.body}</p>}
                <div className="mt-2 text-xs text-muted">{formatDateShort(a.created_at)}</div>
              </article>
            ))}
            {winners.slice(0, 3).map((w) => (
              <Link key={w.id} href="/premi" className="card flex items-center gap-3 p-4">
                <span className="text-2xl" aria-hidden>🏆</span>
                <div>
                  <div className="font-semibold">
                    {awardName.get(w.award_id)} {w.season_id ? seasonName.get(w.season_id) : ""}
                  </div>
                  <div className="text-sm text-muted">{playerName(playersById.get(w.player_id))}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
