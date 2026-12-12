import { UserRow } from "@/components/admin-forms";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getPlayers } from "@/lib/data";
import { playerName } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata = { title: "Utenti" };

export default async function UsersPage() {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const [{ data }, players] = await Promise.all([
    supabase.from("profiles").select("*").order("approved").order("created_at"),
    getPlayers(),
  ]);
  const profiles = (data ?? []) as Profile[];
  return (
    <div>
      <PageHeader
        back="/gestione"
        title="Utenti"
        subtitle="Chi si registra resta in attesa finché non lo approvi. Per eliminare definitivamente un account usa il pannello Supabase (vedi guida admin)."
      />
      <ul className="space-y-3">
        {profiles.map((p) => (
          <UserRow
            key={p.id}
            profile={p}
            isSelf={p.id === viewer.userId}
            players={players.map((pl) => ({ id: pl.id, label: playerName(pl) }))}
          />
        ))}
      </ul>
    </div>
  );
}
