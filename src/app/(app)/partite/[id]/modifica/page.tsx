import { notFound } from "next/navigation";
import { MatchWizard } from "@/components/match-wizard";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getLastSides, getMatchDetail, getPlayers, getTeams } from "@/lib/data";
import { draftFromSaved } from "@/lib/match-form";

export const metadata = { title: "Modifica partita" };

export default async function EditMatchPage({ params }: PageProps<"/partite/[id]/modifica">) {
  await requireAdmin();
  const { id } = await params;
  const [detail, players, teams, lastSide] = await Promise.all([getMatchDetail(id), getPlayers(), getTeams(), getLastSides()]);
  if (!detail) notFound();
  const completed = detail.match.status === "completed";
  return (
    <div>
      <PageHeader
        back={`/partite/${id}`}
        title={completed ? `Modifica #${detail.match.match_number}` : "Completa bozza"}
        subtitle={completed ? "Le statistiche si aggiornano automaticamente al salvataggio." : undefined}
      />
      <MatchWizard
        initial={draftFromSaved(detail)}
        players={players}
        teams={teams}
        lastSide={lastSide}
        isCompleted={completed}
      />
    </div>
  );
}
