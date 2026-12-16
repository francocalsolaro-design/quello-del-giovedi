import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Registro modifiche" };

const TABLES: Record<string, string> = {
  players: "Giocatore",
  teams: "Squadra",
  seasons: "Stagione",
  matches: "Partita",
  match_photos: "Foto partita",
  match_players: "Formazione",
  goals: "Gol",
  goalkeeper_spells: "Portiere",
  ratings: "Pagella",
  polls: "Votazione",
  award_winners: "Albo d'oro",
  profiles: "Utente",
};
const OPS: Record<string, string> = { INSERT: "inserito", UPDATE: "modificato", DELETE: "eliminato" };

export default async function AuditPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data }, { data: profiles }] = await Promise.all([
    supabase.from("audit_log").select("id, table_name, operation, changed_by, changed_at").order("changed_at", { ascending: false }).limit(200),
    supabase.from("profiles").select("id, display_name"),
  ]);
  const who = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]));
  const rows = (data ?? []) as { id: number; table_name: string; operation: string; changed_by: string | null; changed_at: string }[];
  return (
    <div>
      <PageHeader
        back="/gestione"
        title="Registro modifiche"
        subtitle="Ultime 200 operazioni. Ogni versione precedente dei dati è conservata nel database (tabella audit_log) e inclusa nel backup."
      />
      <ul className="card divide-y divide-line text-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-28 shrink-0 text-xs text-muted">{formatDateTime(r.changed_at)}</span>
            <span className="flex-1">
              {TABLES[r.table_name] ?? r.table_name} {OPS[r.operation] ?? r.operation}
            </span>
            <span className="truncate text-xs text-muted">{r.changed_by ? who.get(r.changed_by) ?? "—" : "sistema"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
