import { MatchWizard } from "@/components/match-wizard";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getLastSides, getPlayers, getSettings, getTeams } from "@/lib/data";
import { todayInItaly } from "@/lib/format";
import { emptyDraft } from "@/lib/match-form";
import { lastMatchDay } from "@/lib/next-match";

export const metadata = { title: "Nuova partita" };

export default async function NewMatchPage() {
  await requireAdmin();
  const [players, teams, settings, lastSide] = await Promise.all([getPlayers(), getTeams(), getSettings(), getLastSides()]);
  const draft = emptyDraft(
    lastMatchDay(settings.match_weekday, todayInItaly()),
    settings.kickoff_time?.slice(0, 5) ?? "",
    settings.default_venue ?? "",
  );
  return (
    <div>
      <PageHeader back="/partite" title="Nuova partita" />
      <MatchWizard initial={draft} players={players} teams={teams} lastSide={lastSide} isCompleted={false} />
    </div>
  );
}
