import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/confirm-action";
import { MatchPhoto } from "@/components/match-photo";
import { IconEdit, IconGlove, IconLock, IconStar, IconTrash, IconUnlock } from "@/components/icons";
import { Badge, Notice, PageHeader, ScoreLine, Section, TeamDot } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getMatchDetail, getMatchPhotoUrls, getPlayersById, getTeams } from "@/lib/data";
import { formatDateLong, formatRating, playerName } from "@/lib/format";
import type { Side } from "@/lib/types";
import { deleteMatchAction, setRatingsLockedAction } from "../actions";

export default async function MatchPage({ params }: PageProps<"/partite/[id]">) {
  const { id } = await params;
  const [detail, viewer, teams, players, photos] = await Promise.all([
    getMatchDetail(id),
    getViewer(),
    getTeams(),
    getPlayersById(),
    getMatchPhotoUrls([id]),
  ]);
  if (!detail) notFound();
  const { match: m, goals, keepers, ratings } = detail;
  const ratingOf = new Map(ratings.map((r) => [r.player_id, r]));
  const name = (pid: string | null) => (pid ? playerName(players.get(pid)) : "Non attribuito");
  const isDraft = m.status === "draft";
  const best = ratings.length ? Math.max(...ratings.map((r) => r.rating)) : null;

  const deleteAction = deleteMatchAction.bind(null, m.id);
  const lockAction = setRatingsLockedAction.bind(null, m.id, !m.ratings_locked);

  return (
    <div>
      <PageHeader
        back="/partite"
        title={isDraft ? "Bozza partita" : `Partita #${m.match_number}`}
        subtitle={
          <span className="capitalize">
            {formatDateLong(m.played_on)}
            {m.kickoff_time && ` · ${m.kickoff_time.slice(0, 5)}`}
            {m.venue && ` · ${m.venue}`}
            {m.season_name && ` · Stagione ${m.season_name}`}
          </span>
        }
      />

      {isDraft && (
        <div className="mb-4">
          <Notice tone="warn">Questa partita è una bozza: non conta nelle statistiche finché non viene confermata.</Notice>
        </div>
      )}

      <div className="card bg-gradient-to-b from-pitch/25 to-panel p-5">
        <ScoreLine teams={teams} scoreA={m.score_a} scoreB={m.score_b} size="lg" />
        {/* Marcatori */}
        <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
          {(["A", "B"] as Side[]).map((side) => (
            <ul key={side} className={`space-y-1.5 ${side === "A" ? "text-right" : ""}`}>
              {goals
                .filter((g) => g.side === side)
                .map((g) => (
                  <li key={g.id}>
                    <span className="font-medium">
                      {g.minute !== null && <span className="text-muted">{g.minute}′ </span>}
                      {g.is_own_goal ? `${name(g.scorer_id)} (aut.)` : name(g.scorer_id)}
                    </span>
                    {g.assist_id && <div className="text-xs text-muted">assist {name(g.assist_id)}</div>}
                  </li>
                ))}
            </ul>
          ))}
        </div>
      </div>

      <MatchPhoto matchId={m.id} url={photos[m.id] ?? null} canEdit={!!viewer?.isAdmin} />

      {viewer?.isAdmin && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link href={`/partite/${m.id}/modifica`} className="btn-secondary">
            <IconEdit width={18} height={18} /> {isDraft ? "Completa" : "Modifica"}
          </Link>
          <ConfirmAction
            label={<><IconTrash width={18} height={18} /> Elimina</>}
            title="Eliminare la partita?"
            message="La partita sparirà dall'archivio e dalle statistiche. Una copia resta nel registro modifiche, ma l'operazione non si annulla dall'app."
            confirmLabel="Elimina"
            action={deleteAction}
          />
        </div>
      )}

      {viewer?.isAdmin && detail.issues.length > 0 && (
        <div className="mt-4 space-y-2">
          {detail.issues.map((i) => (
            <Notice key={i.code} tone={i.level === "error" ? "error" : "warn"}>{i.message}</Notice>
          ))}
        </div>
      )}

      {/* Formazioni e pagelle */}
      <Section
        title="Formazioni e pagelle"
        action={
          m.ratings_locked ? (
            <Badge>
              <IconLock width={12} height={12} className="mr-1" /> Pagelle chiuse
            </Badge>
          ) : viewer?.canRate && !isDraft ? (
            <Link href={`/partite/${m.id}/pagelle`} className="text-sm font-semibold text-lime">Inserisci voti</Link>
          ) : undefined
        }
      >
        <div className="space-y-4">
          {(["A", "B"] as Side[]).map((side) => {
            const lineup = detail.players
              .filter((p) => p.side === side)
              .sort((a, b) => playerName(players.get(a.player_id)).localeCompare(playerName(players.get(b.player_id))));
            return (
              <div key={side} className="card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line bg-panel-2 px-4 py-2.5">
                  <TeamDot team={teams[side]} />
                  <span className="font-display text-lg font-bold uppercase">{teams[side].name}</span>
                  <span className="ml-auto text-xs text-muted">{lineup.length} giocatori</span>
                </div>
                <ul className="divide-y divide-line">
                  {lineup.map((mp) => {
                    const p = players.get(mp.player_id);
                    const r = ratingOf.get(mp.player_id);
                    const g = goals.filter((x) => x.scorer_id === mp.player_id && !x.is_own_goal).length;
                    const a = goals.filter((x) => x.assist_id === mp.player_id).length;
                    const og = goals.filter((x) => x.scorer_id === mp.player_id && x.is_own_goal).length;
                    const gk = keepers.filter((k) => k.player_id === mp.player_id);
                    return (
                      <li key={mp.player_id} className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <Link href={`/giocatori/${mp.player_id}`} className="font-medium hover:text-lime">
                              {playerName(p)}
                            </Link>
                            {p?.is_guest && <span className="ml-2 text-xs text-muted">ospite</span>}
                            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                              {g > 0 && <span>⚽ {g}</span>}
                              {a > 0 && <span>👟 {a} assist</span>}
                              {og > 0 && <span className="text-danger">{og} autogol</span>}
                              {gk.length > 0 && (
                                <span className="flex items-center gap-1">
                                  <IconGlove width={12} height={12} /> in porta, {gk.reduce((s, k) => s + k.goals_conceded, 0)} subiti
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {r && best !== null && r.rating === best && <IconStar width={14} height={14} className="text-lime" />}
                            <span
                              className={`tabular w-10 text-right font-display text-2xl font-bold ${
                                r ? (r.rating >= 6 ? "text-fg" : "text-danger") : "text-muted"
                              }`}
                            >
                              {formatRating(r?.rating)}
                            </span>
                          </div>
                        </div>
                        {r?.comment && <p className="mt-1 text-sm italic text-muted">“{r.comment}”</p>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        {viewer?.canRate && !isDraft && (
          <div className="mt-4">
            {m.ratings_locked ? (
              viewer.isAdmin && (
                <ConfirmAction
                  className="btn-secondary w-full"
                  danger={false}
                  label={<><IconUnlock width={18} height={18} /> Riapri pagelle</>}
                  title="Riaprire le pagelle?"
                  message="I voti torneranno modificabili."
                  confirmLabel="Riapri"
                  action={lockAction}
                />
              )
            ) : (
              <ConfirmAction
                className="btn-secondary w-full"
                danger={false}
                label={<><IconLock width={18} height={18} /> Chiudi pagelle</>}
                title="Chiudere definitivamente le pagelle?"
                message="Dopo la chiusura i voti non saranno più modificabili (solo un amministratore può riaprirle)."
                confirmLabel="Chiudi pagelle"
                action={lockAction}
              />
            )}
          </div>
        )}
      </Section>

      {keepers.length > 0 && (
        <Section title="Portieri">
          <ul className="card divide-y divide-line">
            {keepers.map((k) => (
              <li key={k.id} className="flex items-center gap-3 px-4 py-3">
                <TeamDot team={teams[k.side]} />
                <span className="flex-1 font-medium">{name(k.player_id)}</span>
                {(k.from_minute !== null || k.to_minute !== null) && (
                  <span className="text-xs text-muted">
                    {k.from_minute ?? 0}′–{k.to_minute ?? "fine"}
                    {k.to_minute !== null && "′"}
                  </span>
                )}
                <span className="tabular text-sm text-muted">{k.goals_conceded} subiti</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {m.notes && (
        <Section title="Note">
          <p className="card whitespace-pre-line p-4 text-sm">{m.notes}</p>
        </Section>
      )}
    </div>
  );
}
