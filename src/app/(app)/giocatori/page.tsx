import Link from "next/link";
import { IconPlus, IconSearch } from "@/components/icons";
import { Avatar, Badge, EmptyState, PageHeader } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getPhotoUrls, getPlayerStats, getPlayers } from "@/lib/data";
import { formatRating, playerFullName, playerName } from "@/lib/format";
import { PLAYER_ROLES } from "@/lib/types";

export const metadata = { title: "Giocatori" };

const FILTERS = [
  { key: "attivi", label: "Attivi" },
  { key: "ospiti", label: "Ospiti" },
  { key: "inattivi", label: "Non attivi" },
  { key: "tutti", label: "Tutti" },
] as const;

export default async function PlayersPage({ searchParams }: PageProps<"/giocatori">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const filter = (typeof sp.filtro === "string" ? sp.filtro : "attivi") as (typeof FILTERS)[number]["key"];
  const [viewer, players, stats] = await Promise.all([getViewer(), getPlayers(), getPlayerStats(null)]);
  const statsById = new Map(stats.map((s) => [s.player_id, s]));

  const list = players.filter((p) => {
    if (q) return `${p.first_name} ${p.last_name} ${p.nickname ?? ""}`.toLowerCase().includes(q);
    if (filter === "attivi") return p.is_active && !p.is_guest;
    if (filter === "ospiti") return p.is_guest;
    if (filter === "inattivi") return !p.is_active;
    return true;
  });
  const photos = await getPhotoUrls(list);
  const roleLabel = Object.fromEntries(PLAYER_ROLES.map((r) => [r.value, r.label]));

  return (
    <div>
      <PageHeader
        title="Giocatori"
        subtitle={`${players.length} in anagrafica`}
        action={
          viewer?.isAdmin && (
            <Link href="/giocatori/nuovo" className="btn-primary min-h-11 px-4">
              <IconPlus /> Nuovo
            </Link>
          )
        }
      />
      <form method="get" className="relative mb-3">
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width={18} height={18} />
        <input name="q" type="search" defaultValue={q} placeholder="Cerca per nome o soprannome…" className="input pl-10" aria-label="Cerca giocatore" />
      </form>
      {!q && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <Link key={f.key} href={`/giocatori?filtro=${f.key}`} className={`chip shrink-0 ${filter === f.key ? "chip-active" : ""}`}>
              {f.label}
            </Link>
          ))}
          <Link href="/giocatori/rivalita" className="chip ml-auto shrink-0 border-lime/40 text-lime">
            ⚔️ Rivalità
          </Link>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState title={players.length === 0 ? "Anagrafica vuota" : "Nessun giocatore"}>
          {players.length === 0 ? "Aggiungi i giocatori del gruppo per iniziare." : "Nessun giocatore corrisponde alla ricerca."}
        </EmptyState>
      ) : (
        <ul className="card divide-y divide-line">
          {list.map((p) => {
            const s = statsById.get(p.id);
            return (
              <li key={p.id}>
                <Link href={`/giocatori/${p.id}`} className="flex items-center gap-3 px-4 py-3">
                  <Avatar player={p} url={photos[p.id]} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{playerName(p)}</span>
                      {p.is_guest && <Badge>ospite</Badge>}
                      {!p.is_active && <Badge>non attivo</Badge>}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {playerFullName({ ...p, nickname: null })}
                      {p.preferred_role && ` · ${roleLabel[p.preferred_role]}`}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Mini label="pres" value={s?.appearances ?? 0} />
                    <Mini label="gol" value={s?.goals ?? 0} />
                    <Mini label="media" value={formatRating(s?.avg_rating === null || s?.avg_rating === undefined ? null : Math.round(Number(s.avg_rating) * 10) / 10)} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="w-9">
      <div className="tabular font-display text-lg font-bold leading-none">{value}</div>
      <div className="text-[10px] text-muted">{label}</div>
    </div>
  );
}
