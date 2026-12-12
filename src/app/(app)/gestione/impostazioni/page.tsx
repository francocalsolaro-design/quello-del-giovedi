import { SettingsForm } from "@/components/admin-forms";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export const metadata = { title: "Appuntamento" };

export default async function SettingsPage() {
  await requireAdmin();
  return (
    <div>
      <PageHeader back="/gestione" title="Appuntamento e campo" />
      <SettingsForm settings={await getSettings()} />
    </div>
  );
}
