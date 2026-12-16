import Link from "next/link";
import { notFound } from "next/navigation";
import { IconEdit } from "@/components/icons";
import { RatingTrend } from "@/components/rating-trend";
import { Avatar, Badge, PageHeader, SeasonTabs, Section, StatTile, TeamDot } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import {
  getAwards,
  getPhotoUrls,
  getPlayerRows,
  getPlayerStats,
  getPlayersById,
  getSeasons,
  getTeams,
  getWinners,
} from "@/lib/data";
import { formatDateShort, formatDecimal, formatRating, playerFullName, playerName } from "@/lib/format";
import { PLAYER_ROLES } from "@/lib/types";

export default async function PlayerPage({ params, searchParams }: PageProps<"/giocatori/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const seasonId = typeof sp.stagione === "string" && sp.stagione ? sp.stagione : null;

  const [viewer, playersById, seasons, teams, allTime, scoped, rows, winners, awards] = await Promise.all([
    getViewer(),
    getPlayersById(),
    getSeasons(),
    getTeams(),
    getPlayerStats(null),
    getPlayerStats(seasonId),
    getPlayerRows(id),
    getWinners(),
    getAwards(),
  ]);
  const player = playersById.get(id);
  if (!player) notFound();
  const photos = await getPhotoUrls([player]);
  const s = scoped.find((x) => x.player_id === id);
  const at = allTime.find((x) => x.player_id === id);
  const season = seasons.find((x) => x.id === seasonId) ?? null;
  const scopedRows = seasonId ? rows.filter((r) => r.season_id === seasonId) : rows;
  const last5 = scopedRows.slice(0, 5).reverse().map((r) => ({ date: r.played_on, rating: r.rating }));
  const role = PLAYER_ROLES.find((r) => r.value === player.preferred_role)?.label;
  const myAwards = winners.filter((w) => w.player_id === id);
  const awardName = new Map(awards.map((a) => [a.id, a.name]));
  const seasonName = new Map(seasons.map((x) => [x.id, x.name]));

  return (
    <div>
      <PageHeader
        back="/giocatori"
        title={playerName(player)}
        action={
          viewer?.isAdmin && (
            <Link href={`/giocatori/${id}/modifica`} className="btn-secondary min-h-11 px-4">
              <IconEdit width={18} height={18} /> Modifica
            </Link>
          )
        }
      />

      <div className="card mb-5 flex items-center gap-4 p-4">
        <Avatar player={player} url={photos[id]} size={80} />
        <div className="min-w-0 space-y-1">
          <div className="font-semibold">{playerFullName(player)}</div>
          <div className="flex flex-wrap gap-1.5">
            {role && <Badge tone="lime">{role}</Badge>}
            {player.is_guest && <Badge>Ospite</Badge>}
            <Badge tone={player.is_active ? "neutral" : "warn"}>{player.is_active ? "Attivo" : "Non attivo"}</Badge>
          </div>
          {player.joined_on && <div className="text-xs text-muted">Nel gruppo dal {formatDateShort(player.joined_on)}</div>}
        </div>
      </div>

      <Link href={`/giocatori/rivalita?a=${id}`} className="btn-secondary mb-5 min-h-11 w-full">
        ⚔️ Sfida un rivale
      </Link>

      <SeasonTabs seasons={seasons} current={seasonId} hrefFor={(sid) => `/giocatori/${id}${sid ? `?stagione=${sid}` : ""}`} />

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Presenze" value={s?.appearances ?? 0} />
        <StatTile label="Gol" value={s?.goals ?? 0} />
        <StatTile label="Assist" value={s?.assists ?? 0} />
        <StatTile label="Media gol" value={formatDecimal(s?.goals_per_match)} />
        <StatTile label="Autogol" value={s?.own_goals ?? 0} />
        <StatTile label="Media voto" value={formatDecimal(s?.avg_rating)} hint={`${s?.ratings_count ?? 0} voti`} />
        <StatTile label="Miglior voto" value={formatRating(s?.best_rating)} />
        <StatTile label="Peggior voto" value={formatRating(s?.worst_rating)} />
        <StatTile
          label="In porta"
          value={s?.gk_appearances ?? 0}
          hint={s?.gk_appearances ? `${s.gk_goals_conceded} subiti · ${formatDecimal(s.gk_conceded_per_match)}/p` : "partite"}
        />
      </div>
      {season && (
        <p className="mt-2 text-xs text-muted">
          Media voto storica: <span className="text-fg">{formatDecimal(at?.avg_rating)}</span> ({at?.ratings_count ?? 0} voti) ·
          gol totali <span className="text-fg">{at?.goals ?? 0}</span> in {at?.appearances ?? 0} presenze
        </p>
      )}

      <Section title="Ultime 5 partite: andamento voti">
        <RatingTrend points={last5} />
      </Section>

      {myAwards.length > 0 && (
        <Section title="Bacheca">
          <ul className="flex flex-wrap gap-2">
            {myAwards.map((w) => (
              <li key={w.id}>
                <Badge tone="lime">
                  🏆 {awardName.get(w.award_id)} {w.season_id ? seasonName.get(w.season_id) : ""}
                </Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={`Storico partite (${scopedRows.length})`}>
        {scopedRows.length === 0 ? (
          <p className="text-sm text-muted">Nessuna partita disputata{season ? " in questa stagione" : ""}.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {scopedRows.map((r) => (
              <li key={r.match_id}>
                <Link href={`/partite/${r.match_id}`} className="flex items-center gap-3 px-4 py-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold ${
                      r.team_result === "V" ? "bg-lime text-ink" : r.team_result === "P" ? "bg-panel-2 text-fg" : "bg-danger/20 text-danger"
                    }`}
                    title={r.team_result === "V" ? "Vittoria della squadra" : r.team_result === "P" ? "Pareggio" : "Sconfitta della squadra"}
                  >
                    {r.team_result}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm">
                      <TeamDot team={teams[r.side]} className="h-2 w-2" />
                      <span className="truncate">{teams[r.side].name}</span>
                      <span className="tabular text-muted">{r.goals_for}-{r.goals_against}</span>
                    </div>
                    <div className="text-xs text-muted">
                      #{r.match_number} · {formatDateShort(r.played_on)}
                      {r.goals > 0 && ` · ⚽ ${r.goals}`}
                      {r.assists > 0 && ` · 👟 ${r.assists}`}
                      {r.own_goals > 0 && ` · ${r.own_goals} aut.`}
                      {r.was_goalkeeper && ` · 🧤 ${r.gk_goals_conceded} subiti`}
                    </div>
                  </div>
                  <span className="tabular w-10 text-right font-display text-xl font-bold">{formatRating(r.rating)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">V/P/S indica il risultato della squadra: le vittorie appartengono alle squadre, non ai singoli.</p>
      </Section>
    </div>
  );
}
