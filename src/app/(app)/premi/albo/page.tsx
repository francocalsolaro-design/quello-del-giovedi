import { AddWinnerForm } from "@/components/poll-forms";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getAwards, getPlayers, getSeasons } from "@/lib/data";
import { playerName } from "@/lib/format";

export const metadata = { title: "Aggiungi all'albo d'oro" };

export default async function AddWinnerPage() {
  await requireAdmin();
  const [awards, seasons, players] = await Promise.all([getAwards(), getSeasons(), getPlayers()]);
  return (
    <div>
      <PageHeader back="/premi" title="Albo d'oro" subtitle="Per registrare premi assegnati senza votazione nell'app (es. stagioni passate)." />
      <AddWinnerForm
        awards={awards.map((a) => ({ id: a.id, label: a.name }))}
        seasons={seasons.map((s) => ({ id: s.id, label: s.name }))}
        players={players.map((p) => ({ id: p.id, label: `${playerName(p)} (${p.first_name} ${p.last_name})`.trim() }))}
      />
    </div>
  );
}
