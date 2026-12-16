import Link from "next/link";
import type { ReactNode } from "react";
import { IconBack, IconChevron } from "./icons";
import { initials } from "@/lib/format";
import type { Player, Team } from "@/lib/types";

export function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      {back && (
        <Link href={back} className="-ml-2 mt-1 rounded-full p-2 text-muted hover:text-fg" aria-label="Indietro">
          <IconBack />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="h-display text-3xl leading-tight text-fg">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="h-display text-lg text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function MoreLink({ href, children = "Vedi tutto" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="flex items-center text-sm font-medium text-lime">
      {children}
      <IconChevron width={16} height={16} />
    </Link>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className="tabular mt-1 font-display text-3xl font-bold text-fg">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "lime" | "warn" | "danger" }) {
  const tones = {
    neutral: "border-line bg-panel-2 text-muted",
    lime: "border-lime/40 bg-lime/10 text-lime",
    warn: "border-warn/40 bg-warn/10 text-warn",
    danger: "border-danger/40 bg-danger/10 text-danger",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Avatar({
  player,
  url,
  size = 40,
}: {
  player: Pick<Player, "first_name" | "last_name" | "nickname">;
  url?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" decoding="async" style={style} className="shrink-0 rounded-full object-cover ring-1 ring-line" />;
  }
  return (
    <span
      style={style}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-panel-2 font-display font-bold text-lime ring-1 ring-line"
    >
      {initials(player)}
    </span>
  );
}

export function TeamDot({ team, className = "h-2.5 w-2.5" }: { team: Pick<Team, "color">; className?: string }) {
  return <span className={`inline-block shrink-0 rounded-full ${className}`} style={{ background: team.color }} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="font-display text-xl font-bold uppercase text-fg">{title}</div>
      {children && <div className="mt-2 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode }) {
  const tones = {
    info: "border-line bg-panel-2 text-muted",
    error: "border-danger/40 bg-danger/10 text-danger",
    success: "border-lime/40 bg-lime/10 text-lime",
    warn: "border-warn/40 bg-warn/10 text-warn",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}

/** Selettore stagione tramite link (funziona anche senza JavaScript). */
export function SeasonTabs({
  seasons,
  current,
  hrefFor,
}: {
  seasons: { id: string; name: string }[];
  current: string | null;
  hrefFor: (seasonId: string | null) => string;
}) {
  return (
    <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      <Link href={hrefFor(null)} className={`chip shrink-0 ${current === null ? "chip-active" : ""}`}>
        All Time
      </Link>
      {seasons.map((s) => (
        <Link key={s.id} href={hrefFor(s.id)} className={`chip shrink-0 ${current === s.id ? "chip-active" : ""}`}>
          {s.name}
        </Link>
      ))}
    </div>
  );
}

export function ScoreLine({
  teams,
  scoreA,
  scoreB,
  size = "md",
}: {
  teams: Record<"A" | "B", Team>;
  scoreA: number | null;
  scoreB: number | null;
  size?: "md" | "lg";
}) {
  const score = size === "lg" ? "text-6xl" : "text-3xl";
  const name = size === "lg" ? "text-base" : "text-sm";
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <div className="flex min-w-0 items-center justify-end gap-2 text-right">
        <span className={`truncate font-semibold ${name}`}>{teams.A.name}</span>
        <TeamDot team={teams.A} />
      </div>
      <div className={`tabular font-display font-extrabold text-fg ${score}`}>
        {scoreA ?? "–"}
        <span className="mx-1.5 text-muted">:</span>
        {scoreB ?? "–"}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <TeamDot team={teams.B} />
        <span className={`truncate font-semibold ${name}`}>{teams.B.name}</span>
      </div>
    </div>
  );
}
