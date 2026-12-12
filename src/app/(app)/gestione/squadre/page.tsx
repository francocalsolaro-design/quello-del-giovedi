import { TeamsForm } from "@/components/admin-forms";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getTeams } from "@/lib/data";

export const metadata = { title: "Squadre" };

export default async function TeamsPage() {
  await requireAdmin();
  return (
    <div>
      <PageHeader back="/gestione" title="Squadre" />
      <TeamsForm teams={await getTeams()} />
    </div>
  );
}
