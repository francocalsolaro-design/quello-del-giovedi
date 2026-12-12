import { notFound } from "next/navigation";
import { ConfirmAction } from "@/components/confirm-action";
import { PlayerForm } from "@/components/player-form";
import { PageHeader, Section } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getPhotoUrls, getPlayersById } from "@/lib/data";
import { deletePlayerAction } from "../../actions";

export const metadata = { title: "Modifica giocatore" };

export default async function EditPlayerPage({ params }: PageProps<"/giocatori/[id]/modifica">) {
  await requireAdmin();
  const { id } = await params;
  const player = (await getPlayersById()).get(id);
  if (!player) notFound();
  const photos = await getPhotoUrls([player]);
  return (
    <div>
      <PageHeader back={`/giocatori/${id}`} title="Modifica giocatore" />
      <PlayerForm player={player} photoUrl={photos[id]} />
      <Section title="Zona pericolosa">
        <ConfirmAction
          className="btn-danger w-full"
          label="Elimina giocatore"
          title="Eliminare il giocatore?"
          message="Possibile solo se non ha mai giocato, votato o vinto premi. Se ha uno storico, disattivalo invece: le sue statistiche resteranno nell'archivio."
          confirmLabel="Elimina"
          action={deletePlayerAction.bind(null, id)}
        />
      </Section>
    </div>
  );
}
