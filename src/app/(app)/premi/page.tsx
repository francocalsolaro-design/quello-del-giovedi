import Link from "next/link";
import { ConfirmAction } from "@/components/confirm-action";
import { IconChevron, IconPlus, IconTrash } from "@/components/icons";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getAwards, getPlayerStats, getPlayersById, getPolls, getSeasons, getWinners } from "@/lib/data";
import { formatDateTime, nowMs, playerName } from "@/lib/format";
import { goldenBoot } from "@/lib/leaderboards";
import { createClient } from "@/lib/supabase/server";
import { removeWinnerAction } from "./actions";

export const metadata = { title: "Premi" };

export default async function AwardsPage() {
  const [viewer, polls, awards, seasons, winners, players] = await Promise.all([
    getViewer(),
    getPolls(),
    getAwards(),
    getSeasons(),
    getWinners(),
    getPlayersById(),
  ]);
  const now = nowMs();
  const isOpen = (p: (typeof polls)[number]) => !p.closed_at && Date.parse(p.opens_at) <= now && Date.parse(p.closes_at) > now;
  const open = polls.filter(isOpen);
  const closed = polls.filter((p) => !isOpen(p));
  const awardName = new Map(awards.map((a) => [a.id, a.name]));
  const seasonName = new Map(seasons.map((s) => [s.id, s.name]));

  // Stato "ho già votato" per le votazioni aperte
  const supabase = await createClient();
  const statuses = await Promise.all(
    open.map(async (p) => {
      const { data } = await supabase.rpc("poll_status", { p_poll_id: p.id });
      return [p.id, (Array.isArray(data) ? data[0] : data) as { has_voted: boolean; votes_cast: number; eligible_voters: number }] as const;
    }),
  );
  const statusOf = new Map(statuses);

  // Scarpa d'Oro: calcolata in automatico per ogni stagione dai gol registrati
  const boots = await Promise.all(
    seasons.map(async (s) => ({ season: s, leaders: goldenBoot(await getPlayerStats(s.id)) })),
  );

  // Albo d'oro raggruppato per stagione
  const groups = new Map<string, typeof winners>();
  for (const w of winners) {
    const key = w.season_id ?? "none";
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const awardOrder = new Map(awards.map((a) => [a.id, a.sort_order]));

  return (
    <div>
      <PageHeader
        title="Premi"
        subtitle="Votazioni del gruppo e albo d'oro"
        action={
          viewer?.isAdmin && (
            <Link href="/premi/votazioni/nuova" className="btn-primary min-h-11 px-4">
              <IconPlus /> Votazione
            </Link>
          )
        }
      />

      <Section title="Votazioni aperte">
        {open.length === 0 ? (
          <p className="text-sm text-muted">Nessuna votazione aperta in questo momento.</p>
        ) : (
          <ul className="space-y-2">
            {open.map((p) => {
              const st = statusOf.get(p.id);
              return (
                <li key={p.id}>
                  <Link href={`/premi/votazioni/${p.id}`} className="card flex items-center gap-3 border-lime/40 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{p.title}</div>
                      <div className="text-xs text-muted">
                        Chiude {formatDateTime(p.closes_at)} · {st?.votes_cast ?? 0}/{st?.eligible_voters ?? 0} voti
                      </div>
                    </div>
                    {st?.has_voted ? <Badge>Hai votato</Badge> : <Badge tone="lime">Vota</Badge>}
                    <IconChevron className="text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Scarpa d'Oro (automatica)">
        {boots.length === 0 ? (
          <p className="text-sm text-muted">Crea una stagione in Gestione per assegnare la Scarpa d&apos;Oro.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {boots.map(({ season, leaders }) => (
              <li key={season.id} className="flex items-center gap-3 px-4 py-3">
                <span className="text-xl" aria-hidden>👟</span>
                <span className="w-20 shrink-0 font-display font-bold">{season.name}</span>
                <span className="flex-1 text-sm">
                  {leaders.length === 0
                    ? <span className="text-muted">nessun gol registrato</span>
                    : leaders.map((l) => playerName(players.get(l.player_id))).join(", ")}
                </span>
                {leaders[0] && <span className="tabular text-sm text-muted">{leaders[0].goals} gol</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Assegnata al capocannoniere della stagione; a parità di gol, ex aequo.</p>
      </Section>

      <Section
        title="Albo d'oro"
        action={viewer?.isAdmin ? <Link href="/premi/albo" className="text-sm font-semibold text-lime">Aggiungi</Link> : undefined}
      >
        {winners.length === 0 ? (
          <EmptyState title="Ancora nessun premio">I vincitori delle votazioni compariranno qui.</EmptyState>
        ) : (
          <div className="space-y-4">
            {[...groups.entries()].map(([sid, list]) => (
              <div key={sid} className="card overflow-hidden">
                <div className="border-b border-line bg-panel-2 px-4 py-2 font-display text-lg font-bold uppercase">
                  {sid === "none" ? "Senza stagione" : `Stagione ${seasonName.get(sid) ?? ""}`}
                </div>
                <ul className="divide-y divide-line">
                  {list
                    .sort((x, y) => (awardOrder.get(x.award_id) ?? 0) - (awardOrder.get(y.award_id) ?? 0))
                    .map((w) => (
                      <li key={w.id} className="flex items-center gap-3 px-4 py-3">
                        <span aria-hidden>🏆</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs uppercase tracking-wider text-muted">{awardName.get(w.award_id)}</div>
                          <Link href={`/giocatori/${w.player_id}`} className="font-semibold hover:text-lime">
                            {playerName(players.get(w.player_id))}
                          </Link>
                          {w.notes && <div className="text-xs text-muted">{w.notes}</div>}
                        </div>
                        {viewer?.isAdmin && (
                          <ConfirmAction
                            className="btn-ghost min-h-10 px-2"
                            label={<IconTrash width={16} height={16} />}
                            title="Togliere dall'albo d'oro?"
                            message="Il premio verrà rimosso dall'albo. La votazione resta nello storico."
                            confirmLabel="Rimuovi"
                            action={removeWinnerAction.bind(null, w.id)}
                          />
                        )}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Storico votazioni">
        {closed.length === 0 ? (
          <p className="text-sm text-muted">Nessuna votazione conclusa.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {closed.map((p) => (
              <li key={p.id}>
                <Link href={`/premi/votazioni/${p.id}`} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{p.title}</div>
                    <div className="text-xs text-muted">
                      {Date.parse(p.opens_at) > now ? `Apre ${formatDateTime(p.opens_at)}` : `Chiusa ${formatDateTime(p.closed_at ?? p.closes_at)}`}
                    </div>
                  </div>
                  <IconChevron className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
