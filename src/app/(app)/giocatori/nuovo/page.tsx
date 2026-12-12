import { PlayerForm } from "@/components/player-form";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Nuovo giocatore" };

export default async function NewPlayerPage() {
  await requireAdmin();
  return (
    <div>
      <PageHeader back="/giocatori" title="Nuovo giocatore" />
      <PlayerForm />
    </div>
  );
}
