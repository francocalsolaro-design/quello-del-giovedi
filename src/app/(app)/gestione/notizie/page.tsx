import { AnnouncementForm } from "@/components/admin-forms";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTrash } from "@/components/icons";
import { Badge, PageHeader, Section } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getAnnouncements } from "@/lib/data";
import { formatDateShort } from "@/lib/format";
import { deleteAnnouncementAction } from "../actions";

export const metadata = { title: "Notizie" };

export default async function NewsPage() {
  await requireAdmin();
  const news = await getAnnouncements(50);
  return (
    <div>
      <PageHeader back="/gestione" title="Notizie" subtitle="Le ultime notizie compaiono nella Home." />
      <div className="card p-4">
        <AnnouncementForm />
      </div>
      <Section title="Pubblicate">
        {news.length === 0 ? (
          <p className="text-sm text-muted">Nessuna notizia.</p>
        ) : (
          <ul className="space-y-2">
            {news.map((n) => (
              <li key={n.id} className="card flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{n.title} {n.pinned && <Badge tone="lime">In evidenza</Badge>}</div>
                  {n.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{n.body}</p>}
                  <div className="mt-1 text-xs text-muted">{formatDateShort(n.created_at)}</div>
                </div>
                <ConfirmAction
                  className="btn-ghost min-h-10 px-2"
                  label={<IconTrash width={16} height={16} />}
                  title="Eliminare la notizia?"
                  message={n.title}
                  confirmLabel="Elimina"
                  action={deleteAnnouncementAction.bind(null, n.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
