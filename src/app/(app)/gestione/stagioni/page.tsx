import { SeasonForm } from "@/components/admin-forms";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTrash } from "@/components/icons";
import { PageHeader, Section } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getMatches, getSeasons } from "@/lib/data";
import { formatDateShort } from "@/lib/format";
import { deleteSeasonAction } from "../actions";

export const metadata = { title: "Stagioni" };

export default async function SeasonsPage() {
  await requireAdmin();
  const [seasons, matches] = await Promise.all([getSeasons(), getMatches()]);
  return (
    <div>
      <PageHeader
        back="/gestione"
        title="Stagioni"
        subtitle="Le partite vengono assegnate alla stagione in base alla data. Le stagioni non possono sovrapporsi."
      />
      <Section title="Nuova stagione">
        <div className="card p-4">
          <SeasonForm />
        </div>
      </Section>
      <Section title="Stagioni esistenti">
        {seasons.length === 0 ? (
          <p className="text-sm text-muted">Nessuna stagione. Senza stagioni le statistiche sono comunque disponibili come All Time.</p>
        ) : (
          <ul className="space-y-3">
            {seasons.map((s) => {
              const n = matches.filter((m) => m.season_id === s.id).length;
              return (
                <li key={s.id} className="card p-4">
                  <details>
                    <summary className="flex cursor-pointer items-center justify-between">
                      <span>
                        <span className="font-display text-xl font-bold">{s.name}</span>
                        <span className="block text-xs text-muted">
                          {formatDateShort(s.start_date)} → {formatDateShort(s.end_date)} · {n} partite
                        </span>
                      </span>
                      <span className="text-sm text-lime">Modifica</span>
                    </summary>
                    <div className="mt-4 space-y-3">
                      <SeasonForm season={s} />
                      <ConfirmAction
                        className="btn-ghost w-full text-danger"
                        label={<><IconTrash width={16} height={16} /> Elimina stagione</>}
                        title={`Eliminare la stagione ${s.name}?`}
                        message="Le partite NON vengono cancellate: restano nell'archivio e nelle statistiche All Time. Non è possibile eliminare una stagione con premi o votazioni collegati."
                        confirmLabel="Elimina"
                        action={deleteSeasonAction.bind(null, s.id)}
                      />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
