import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, EmptyState, PageHeader, SeasonTabs } from "@/components/ui";
import { getPhotoUrls, getPlayersById, getSeasons, getTeams } from "@/lib/data";
import { formatDateShort, formatDecimal, formatRating, playerName, todayInItaly } from "@/lib/format";
import { getRecapInput } from "@/lib/recap-data";
import { computeSeasonRecap, type Leader } from "@/lib/season-recap";
import type { Player } from "@/lib/types";

export const metadata = { title: "Riepilogo della stagione" };

type Tone = "lime" | "pitch" | "warn" | "danger" | "plain";
const TONES: Record<Tone, string> = {
  lime: "from-lime/25 via-panel to-panel border-lime/40",
  pitch: "from-pitch/40 via-panel to-panel border-pitch/60",
  warn: "from-warn/20 via-panel to-panel border-warn/40",
  danger: "from-danger/20 via-panel to-panel border-danger/40",
  plain: "from-panel-2 to-panel border-line",
};

/** Una "diapositiva" del riepilogo. */
function Slide({
  n,
  kicker,
  tone = "plain",
  children,
}: {
  n: number;
  kicker: string;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className={`card bg-gradient-to-br p-5 ${TONES[tone]}`} aria-label={kicker}>
      <div className="mb-3 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
        <span>{kicker}</span>
        <span className="tabular">{String(n).padStart(2, "0")}</span>
      </div>
      {children}
    </section>
  );
}

function Big({ children, className = "text-lime", small = false }: { children: ReactNode; className?: string; small?: boolean }) {
  return (
    <div className={`tabular font-display font-extrabold leading-none ${small ? "text-4xl" : "text-6xl"} ${className}`}>
      {children}
    </div>
  );
}

function names(ids: string[], players: Map<string, Player>): string {
  const list = ids.map((id) => playerName(players.get(id)));
  if (list.length <= 1) return list[0] ?? "—";
  if (list.length > 3) return `${list.slice(0, 3).join(", ")} e altri ${list.length - 3}`;
  return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

export default async function SeasonRecapPage({ searchParams }: PageProps<"/riepilogo">) {
  const sp = await searchParams;
  const [seasons, players, teams] = await Promise.all([getSeasons(), getPlayersById(), getTeams()]);

  // Stagione scelta: quella in corso, altrimenti la più recente già iniziata.
  const today = todayInItaly();
  const requested = typeof sp.stagione === "string" ? sp.stagione : undefined;
  const fallback =
    seasons.find((s) => s.start_date <= today && s.end_date >= today) ?? seasons.find((s) => s.start_date <= today) ?? null;
  const season = requested === "tutte" ? null : (seasons.find((s) => s.id === requested) ?? fallback);
  const seasonId = season?.id ?? null;

  const recap = computeSeasonRecap(await getRecapInput(seasonId));
  const t = recap.totals;
  const title = season ? `Stagione ${season.name}` : "Tutte le stagioni";

  // Foto dei protagonisti principali
  const featured = [
    ...(recap.topScorer?.playerIds ?? []),
    ...(recap.topAssist?.playerIds ?? []),
    ...(recap.bestAverage?.playerIds ?? []),
  ];
  const photos = await getPhotoUrls(
    [...new Set(featured)].map((id) => players.get(id)).filter((p): p is Player => Boolean(p)),
  );

  const header = (
    <>
      <PageHeader back="/" title="Riepilogo" subtitle={`${title} · record e momenti migliori`} />
      <SeasonTabs
        seasons={seasons}
        current={seasonId}
        hrefFor={(sid) => `/riepilogo?stagione=${sid ?? "tutte"}`}
      />
    </>
  );

  if (t.matches === 0) {
    return (
      <div>
        {header}
        <EmptyState title="Ancora niente da raccontare">
          Il riepilogo si riempie da solo man mano che vengono registrate le partite.
        </EmptyState>
      </div>
    );
  }

  const people = (leader: Leader, unit?: (l: Leader) => ReactNode) => (
    <div className="mt-4 flex items-center gap-3">
      <div className="flex -space-x-3">
        {leader.playerIds.slice(0, 3).map((id) => {
          const p = players.get(id);
          return p ? <Avatar key={id} player={p} url={photos[id]} size={52} /> : null;
        })}
      </div>
      <div className="min-w-0">
        <div className="font-display text-2xl font-bold uppercase leading-tight">
          {leader.playerIds.length === 1 ? (
            <Link href={`/giocatori/${leader.playerIds[0]}`} className="hover:text-lime">
              {names(leader.playerIds, players)}
            </Link>
          ) : (
            names(leader.playerIds, players)
          )}
        </div>
        {unit && <div className="text-sm text-muted">{unit(leader)}</div>}
      </div>
    </div>
  );

  let n = 0;
  const slides: ReactNode[] = [];
  const add = (node: (i: number) => ReactNode) => slides.push(node(++n));

  add((i) => (
    <Slide key="intro" n={i} kicker={season ? "La stagione in numeri" : "Tutta la nostra storia"} tone="pitch">
      <p className="text-lg">
        {t.firstDate && t.lastDate && t.firstDate !== t.lastDate
          ? `Dal ${formatDateShort(t.firstDate)} al ${formatDateShort(t.lastDate)} abbiamo giocato`
          : "Abbiamo giocato"}
      </p>
      <Big>{t.matches}</Big>
      <p className="mt-1 text-lg">{t.matches === 1 ? "partita" : "partite"}, segnando</p>
      <Big className="text-fg">{t.goals}</Big>
      <p className="mt-1 text-lg">
        gol: {formatDecimal(t.goalsPerMatch, 1)} a partita. In campo si sono alternati {t.players} giocatori.
      </p>
    </Slide>
  ));

  if (recap.topScorer) {
    add((i) => (
      <Slide key="scorer" n={i} kicker="Capocannoniere" tone="lime">
        <Big>{recap.topScorer!.value}</Big>
        <p className="mt-1 text-lg">gol, nessuno come {recap.topScorer!.playerIds.length > 1 ? "loro" : "lui"}.</p>
        {people(recap.topScorer!, (l) => (l.playerIds.length === 1 ? `in ${l.extra} presenze` : "a pari merito"))}
      </Slide>
    ));
  }

  if (recap.topAssist) {
    add((i) => (
      <Slide key="assist" n={i} kicker="Re degli assist" tone="plain">
        <Big>{recap.topAssist!.value}</Big>
        <p className="mt-1 text-lg">passaggi decisivi per i compagni.</p>
        {people(recap.topAssist!, (l) => (l.playerIds.length === 1 ? `in ${l.extra} presenze` : "a pari merito"))}
      </Slide>
    ));
  }

  if (recap.bestDuo) {
    const [a, b] = recap.bestDuo.playerIds;
    add((i) => (
      <Slide key="duo" n={i} kicker="Coppia d'oro" tone="warn">
        <Big className="text-warn">{recap.bestDuo!.goals}</Big>
        <p className="mt-1 text-lg">gol nati dall&apos;intesa tra</p>
        <div className="mt-2 font-display text-2xl font-bold uppercase">
          {playerName(players.get(a))} <span className="text-muted">&amp;</span> {playerName(players.get(b))}
        </div>
      </Slide>
    ));
  }

  if (recap.bestAverage) {
    add((i) => (
      <Slide key="avg" n={i} kicker="Pagella d'oro" tone="lime">
        <Big>{formatDecimal(recap.bestAverage!.value, 2)}</Big>
        <p className="mt-1 text-lg">di media voto, la più alta di tutte.</p>
        {people(recap.bestAverage!, (l) => (l.playerIds.length === 1 ? `su ${l.extra} voti` : "a pari merito"))}
        <p className="mt-3 text-xs text-muted">Contano solo i giocatori con almeno {recap.minRatings} voti.</p>
      </Slide>
    ));
  }

  if (recap.topRating.length > 0) {
    const top = recap.topRating;
    add((i) => (
      <Slide key="rating" n={i} kicker="Il voto più alto" tone="plain">
        <Big>{formatRating(top[0].value)}</Big>
        <ul className="mt-3 space-y-2">
          {top.slice(0, 3).map((m) => (
            <li key={`${m.playerId}-${m.matchId}`}>
              <Link href={`/partite/${m.matchId}`} className="block hover:text-lime">
                <span className="font-semibold">{playerName(players.get(m.playerId))}</span>
                <span className="text-muted"> · {formatDateShort(m.playedOn)}</span>
                {m.comment && <span className="block text-sm italic text-muted">«{m.comment}»</span>}
              </Link>
            </li>
          ))}
          {top.length > 3 && <li className="text-sm text-muted">e altre {top.length - 3} volte</li>}
        </ul>
      </Slide>
    ));
  }

  if (recap.bestNight.length > 0) {
    const night = recap.bestNight;
    add((i) => (
      <Slide key="night" n={i} kicker="La serata perfetta" tone="pitch">
        <Big>{night[0].value}</Big>
        <p className="mt-1 text-lg">gol in una sola partita, il record{season ? " della stagione" : ""}.</p>
        <ul className="mt-3 space-y-1">
          {night.slice(0, 4).map((m) => (
            <li key={`${m.playerId}-${m.matchId}`}>
              <Link href={`/partite/${m.matchId}`} className="hover:text-lime">
                <span className="font-semibold">{playerName(players.get(m.playerId))}</span>
                <span className="text-muted"> · {formatDateShort(m.playedOn)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {t.hatTricks > 0 && (
          <p className="mt-3 text-sm text-muted">
            {season ? "Triplette in stagione" : "Triplette in totale"}: <span className="font-semibold text-fg">{t.hatTricks}</span>
          </p>
        )}
      </Slide>
    ));
  }

  if (recap.goalFest) {
    const m = recap.goalFest;
    add((i) => (
      <Slide key="fest" n={i} kicker="La partita più pazza" tone="warn">
        <Link href={`/partite/${m.matchId}`} className="block">
          <div className="flex items-center justify-center gap-4 font-display text-6xl font-extrabold">
            <span style={{ color: teams.A.color }}>{m.scoreA}</span>
            <span className="text-3xl text-muted">–</span>
            <span style={{ color: teams.B.color }}>{m.scoreB}</span>
          </div>
          <p className="mt-2 text-center text-lg">
            {m.scoreA + m.scoreB} gol in una sera
            <span className="block text-sm text-muted">
              {teams.A.name} – {teams.B.name} · {formatDateShort(m.playedOn)}
            </span>
          </p>
        </Link>
      </Slide>
    ));
  }

  if (recap.widestWin && recap.widestWin.matchId !== recap.goalFest?.matchId) {
    const m = recap.widestWin;
    const winner = m.scoreA > m.scoreB ? teams.A : teams.B;
    add((i) => (
      <Slide key="wide" n={i} kicker="La vittoria più larga" tone="danger">
        <Link href={`/partite/${m.matchId}`} className="block">
          <Big className="text-fg">
            {Math.max(m.scoreA, m.scoreB)}–{Math.min(m.scoreA, m.scoreB)}
          </Big>
          <p className="mt-2 text-lg">
            Firmata {winner.name}, il {formatDateShort(m.playedOn)}.
          </p>
        </Link>
      </Slide>
    ));
  }

  add((i) => (
    <Slide key="teams" n={i} kicker="Sfida tra squadre" tone="plain">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <Big small>
            <span style={{ color: teams.A.color }}>{t.winsA}</span>
          </Big>
          <div className="mt-1 truncate text-sm text-muted">{teams.A.name}</div>
        </div>
        <div>
          <Big small className="text-muted">{t.draws}</Big>
          <div className="mt-1 text-sm text-muted">pareggi</div>
        </div>
        <div>
          <Big small>
            <span style={{ color: teams.B.color }}>{t.winsB}</span>
          </Big>
          <div className="mt-1 truncate text-sm text-muted">{teams.B.name}</div>
        </div>
      </div>
      <p className="mt-4 text-center text-lg">
        {t.winsA === t.winsB
          ? "Perfetta parità: nessuno può vantarsi."
          : `Stagione a ${t.winsA > t.winsB ? teams.A.name : teams.B.name}.`}
      </p>
    </Slide>
  ));

  if (recap.winStreak && recap.winStreak.value >= 2) {
    add((i) => (
      <Slide key="streak" n={i} kicker="Imbattibili" tone="lime">
        <Big>{recap.winStreak!.value}</Big>
        <p className="mt-1 text-lg">vittorie di fila, la striscia più lunga.</p>
        {people(recap.winStreak!)}
      </Slide>
    ));
  }

  if (recap.bestWinRate) {
    add((i) => (
      <Slide key="lucky" n={i} kicker="Il portafortuna" tone="pitch">
        <Big>{recap.bestWinRate!.value}%</Big>
        <p className="mt-1 text-lg">di partite vinte: in campo porta fortuna.</p>
        {people(recap.bestWinRate!, (l) => (l.playerIds.length === 1 ? `su ${l.extra} presenze` : "a pari merito"))}
        <p className="mt-3 text-xs text-muted">Conta chi ha giocato almeno {recap.minAppsForWinRate} partite.</p>
      </Slide>
    ));
  }

  if (recap.mostPresent) {
    add((i) => (
      <Slide key="present" n={i} kicker="Sempre in campo" tone="plain">
        <Big>{recap.mostPresent!.value}</Big>
        <p className="mt-1 text-lg">presenze su {t.matches}: il giovedì è sacro.</p>
        {people(recap.mostPresent!)}
        {recap.attendanceStreak && recap.attendanceStreak.value > 2 && recap.attendanceStreak.value < t.matches && (
          <p className="mt-3 text-sm text-muted">
            Serie più lunga senza saltare un giovedì:{" "}
            <span className="font-semibold text-fg">{recap.attendanceStreak.value}</span> (
            {names(recap.attendanceStreak.playerIds, players)})
          </p>
        )}
      </Slide>
    ));
  }

  if (recap.goalkeeper) {
    add((i) => (
      <Slide key="gk" n={i} kicker="Saracinesca" tone="pitch">
        <Big>{formatDecimal(recap.goalkeeper!.value, 1)}</Big>
        <p className="mt-1 text-lg">gol subiti a partita in porta, il migliore tra i pali.</p>
        {people(recap.goalkeeper!, (l) => (l.playerIds.length === 1 ? `in ${l.extra} partite in porta` : "a pari merito"))}
      </Slide>
    ));
  }

  if (recap.ownGoalKing) {
    add((i) => (
      <Slide key="own" n={i} kicker="Premio sfortuna" tone="danger">
        <Big className="text-danger">{recap.ownGoalKing!.value}</Big>
        <p className="mt-1 text-lg">autogol. Succede ai migliori.</p>
        {people(recap.ownGoalKing!)}
      </Slide>
    ));
  }

  return (
    <div>
      {header}
      <div className="space-y-4">{slides}</div>
      <p className="mt-6 text-center text-xs text-muted">
        Calcolato dalle partite registrate: se una partita viene corretta, il riepilogo si aggiorna da solo.
      </p>
    </div>
  );
}
