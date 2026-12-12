import Link from "next/link";
import { IconChevron, IconDownload } from "@/components/icons";
import { Badge, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Gestione" };

export default async function AdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { count: pending } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("approved", false);
  const items = [
    { href: "/gestione/utenti", label: "Utenti e permessi", hint: "Approva account, nomina admin e pagellisti", badge: pending ? `${pending} in attesa` : null },
    { href: "/giocatori/nuovo", label: "Nuovo giocatore", hint: "Aggiungi un giocatore all'anagrafica" },
    { href: "/gestione/squadre", label: "Squadre", hint: "Nomi e colori delle due squadre" },
    { href: "/gestione/stagioni", label: "Stagioni", hint: "Crea e modifica le stagioni" },
    { href: "/gestione/impostazioni", label: "Appuntamento e campo", hint: "Giorno, ora, campo, prossima partita" },
    { href: "/gestione/notizie", label: "Notizie", hint: "Messaggi in Home" },
    { href: "/premi/votazioni/nuova", label: "Nuova votazione", hint: "Apri la votazione di un premio" },
    { href: "/gestione/registro", label: "Registro modifiche", hint: "Cronologia di ogni modifica ai dati" },
  ];
  return (
    <div>
      <PageHeader title="Gestione" subtitle="Area riservata agli amministratori" />
      <ul className="card divide-y divide-line">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex items-center gap-3 px-4 py-4">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{i.label}</div>
                <div className="text-xs text-muted">{i.hint}</div>
              </div>
              {i.badge && <Badge tone="warn">{i.badge}</Badge>}
              <IconChevron className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <a href="/api/backup" className="btn-secondary mt-5 w-full" download>
        <IconDownload /> Scarica backup completo (JSON)
      </a>
      <p className="mt-2 text-xs text-muted">Il file contiene tutti i dati dell&apos;app. Conservalo in un posto sicuro (es. Google Drive) una volta al mese.</p>
    </div>
  );
}
