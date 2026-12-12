import { NewPollForm } from "@/components/poll-forms";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getAwards, getCurrentSeason, getPlayers, getSeasons } from "@/lib/data";
import { playerName, todayInItaly } from "@/lib/format";

export const metadata = { title: "Nuova votazione" };

export default async function NewPollPage() {
  await requireAdmin();
  const [awards, seasons, players, current] = await Promise.all([
    getAwards(),
    getSeasons(),
    getPlayers(),
    getCurrentSeason(todayInItaly()),
  ]);
  return (
    <div>
      <PageHeader back="/premi" title="Nuova votazione" subtitle="Voto anonimo, uno per persona; risultati visibili solo alla chiusura." />
      <NewPollForm
        awards={awards.filter((a) => !a.is_automatic && a.is_active).map((a) => ({ id: a.id, label: a.name }))}
        seasons={seasons.map((s) => ({ id: s.id, label: s.name }))}
        players={players.map((p) => ({ id: p.id, label: playerName(p), regular: p.is_active && !p.is_guest }))}
        defaultSeason={current?.id ?? seasons[0]?.id ?? null}
      />
    </div>
  );
}
