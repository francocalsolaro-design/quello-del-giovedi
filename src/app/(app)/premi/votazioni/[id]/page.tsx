import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/confirm-action";
import { VoteForm } from "@/components/poll-forms";
import { Badge, Notice, PageHeader, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getAwards, getPlayersById, getSeasons, getWinners } from "@/lib/data";
import { formatDateTime, nowMs, playerName } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Poll } from "@/lib/types";
import { closePollAction, deletePollAction, proclaimWinnerAction } from "../../actions";

export default async function PollPage({ params }: PageProps<"/premi/votazioni/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: poll }, { data: cands }, statusRes, viewer, players, awards, seasons, winners] = await Promise.all([
    supabase.from("polls").select("*").eq("id", id).maybeSingle(),
    supabase.from("poll_candidates").select("player_id").eq("poll_id", id),
    supabase.rpc("poll_status", { p_poll_id: id }),
    getViewer(),
    getPlayersById(),
    getAwards(),
    getSeasons(),
    getWinners(),
  ]);
  if (!poll) notFound();
  const p = poll as Poll;
  const status = (Array.isArray(statusRes.data) ? statusRes.data[0] : statusRes.data) as
    | { is_open: boolean; votes_cast: number; eligible_voters: number; has_voted: boolean }
    | undefined;
  const notYet = Date.parse(p.opens_at) > nowMs();
  const closed = !status?.is_open && !notYet;

  let results: { player_id: string; votes: number }[] = [];
  if (closed) {
    const { data } = await supabase.rpc("poll_results", { p_poll_id: id });
    results = (data ?? []) as typeof results;
  }
  const total = results.reduce((s, r) => s + r.votes, 0);
  const top = results.length ? results[0].votes : 0;
  const award = awards.find((a) => a.id === p.award_id);
  const season = seasons.find((s) => s.id === p.season_id);
  const proclaimed = new Set(winners.filter((w) => w.poll_id === id).map((w) => w.player_id));
  const candidates = ((cands ?? []) as { player_id: string }[])
    .map((c) => players.get(c.player_id))
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => playerName(a).localeCompare(playerName(b)));

  return (
    <div>
      <PageHeader
        back="/premi"
        title={p.title}
        subtitle={
          <>
            {award?.name}
            {season && ` · Stagione ${season.name}`}
            <br />
            {notYet ? `Apre ${formatDateTime(p.opens_at)}` : closed ? `Chiusa ${formatDateTime(p.closed_at ?? p.closes_at)}` : `Chiude ${formatDateTime(p.closes_at)}`}
            {status && ` · ${status.votes_cast} voti su ${status.eligible_voters} aventi diritto`}
          </>
        }
      />
      {p.description && <p className="mb-5 whitespace-pre-line text-sm text-muted">{p.description}</p>}

      {!closed && !notYet && (
        <>
          {status?.has_voted ? (
            <Notice tone="success">Hai già votato. I risultati saranno visibili alla chiusura della votazione.</Notice>
          ) : viewer?.profile?.can_vote ? (
            <VoteForm
              pollId={id}
              candidates={candidates.map((c) => ({
                id: c.id,
                name: playerName(c),
                first_name: c.first_name,
                last_name: c.last_name,
                nickname: c.nickname,
              }))}
            />
          ) : (
            <Notice>Il tuo account non è abilitato al voto. Chiedi all&apos;amministratore.</Notice>
          )}
        </>
      )}

      {closed && (
        <Section title="Risultati">
          {total === 0 ? (
            <p className="text-sm text-muted">Nessun voto espresso.</p>
          ) : (
            <ul className="space-y-2">
              {results.map((r) => {
                const pl = players.get(r.player_id);
                const pct = Math.round((r.votes / total) * 100);
                const winner = r.votes === top && top > 0;
                return (
                  <li key={r.player_id} className={`card p-4 ${winner ? "border-lime/50" : ""}`}>
                    <div className="flex items-center gap-3">
                      <span className="flex-1 font-semibold">
                        {winner && "🏆 "}
                        {playerName(pl)}
                      </span>
                      <span className="tabular text-sm text-muted">{r.votes} voti · {pct}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-2">
                      <div className={`h-full rounded-full ${winner ? "bg-lime" : "bg-muted/50"}`} style={{ width: `${pct}%` }} />
                    </div>
                    {viewer?.isAdmin && winner && (
                      <div className="mt-3">
                        {proclaimed.has(r.player_id) ? (
                          <Badge tone="lime">Nell&apos;albo d&apos;oro</Badge>
                        ) : (
                          <ConfirmAction
                            className="btn-primary min-h-10 w-full"
                            danger={false}
                            label="Proclama vincitore"
                            title={`Proclamare ${playerName(pl)}?`}
                            message={`Verrà inserito nell'albo d'oro come vincitore di ${award?.name ?? "questo premio"}${season ? ` ${season.name}` : ""}.`}
                            confirmLabel="Proclama"
                            action={proclaimWinnerAction.bind(null, {
                              award_id: p.award_id,
                              season_id: p.season_id,
                              player_id: r.player_id,
                              poll_id: id,
                            })}
                          />
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {results.filter((r) => r.votes === top && top > 0).length > 1 && (
            <p className="mt-2 text-xs text-muted">Pareggio in testa: l&apos;amministratore può proclamare uno o più vincitori ex aequo.</p>
          )}
        </Section>
      )}

      {!closed && (
        <Section title="Candidati">
          <p className="text-sm text-muted">{candidates.map(playerName).join(", ")}</p>
        </Section>
      )}

      {viewer?.isAdmin && (
        <div className="mt-8 grid gap-3">
          {!closed && (
            <ConfirmAction
              className="btn-secondary w-full"
              danger={false}
              label="Chiudi votazione adesso"
              title="Chiudere la votazione?"
              message="Nessuno potrà più votare e i risultati diventeranno visibili a tutti."
              confirmLabel="Chiudi"
              action={closePollAction.bind(null, id)}
            />
          )}
          <ConfirmAction
            className="btn-danger w-full"
            label="Elimina votazione"
            title="Eliminare la votazione?"
            message="Verranno eliminati anche tutti i voti espressi. I premi già proclamati restano nell'albo d'oro."
            confirmLabel="Elimina"
            action={deletePollAction.bind(null, id)}
          />
        </div>
      )}
    </div>
  );
}
