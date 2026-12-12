import { notFound } from "next/navigation";
import { RatingsEditor } from "@/components/ratings-editor";
import { Notice, PageHeader } from "@/components/ui";
import { requireRater } from "@/lib/auth";
import { getMatchDetail, getPlayersById, getTeams } from "@/lib/data";
import { playerName } from "@/lib/format";

export const metadata = { title: "Pagelle" };

export default async function RatingsPage({ params }: PageProps<"/partite/[id]/pagelle">) {
  await requireRater();
  const { id } = await params;
  const [detail, teams, players] = await Promise.all([getMatchDetail(id), getTeams(), getPlayersById()]);
  if (!detail) notFound();
  const names = Object.fromEntries(detail.players.map((p) => [p.player_id, playerName(players.get(p.player_id))]));
  const initial = Object.fromEntries(detail.ratings.map((r) => [r.player_id, { rating: r.rating, comment: r.comment ?? "" }]));
  return (
    <div>
      <PageHeader back={`/partite/${id}`} title="Pagelle" subtitle={`Partita #${detail.match.match_number ?? "bozza"} · voti da 1 a 10, mezzi voti ammessi`} />
      {detail.match.ratings_locked ? (
        <Notice>Le pagelle di questa partita sono chiuse.</Notice>
      ) : (
        <RatingsEditor matchId={id} lineup={detail.players} names={names} teams={teams} initial={initial} />
      )}
    </div>
  );
}
