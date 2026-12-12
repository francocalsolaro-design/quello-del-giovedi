import type { Player } from "./types";

const TZ = "Europe/Rome";

/** "giovedì 10 dicembre 2026" */
export function formatDateLong(iso: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseDate(iso));
}

/** "10 dic 2026" */
export function formatDateShort(iso: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseDate(iso));
}

/** Data e ora di un timestamp, nel fuso orario italiano. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(new Date(iso));
}

/** Converte "AAAA-MM-GG" in Date a mezzanotte UTC (nessun problema di fuso). */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Data odierna in Italia, formato AAAA-MM-GG. */
export function todayInItaly(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

/** Nome da mostrare: soprannome se c'è, altrimenti nome + iniziale del cognome. */
export function playerName(p: Pick<Player, "first_name" | "last_name" | "nickname"> | undefined | null): string {
  if (!p) return "—";
  if (p.nickname && p.nickname.trim()) return p.nickname.trim();
  const last = p.last_name.trim();
  return last ? `${p.first_name.trim()} ${last[0].toUpperCase()}.` : p.first_name.trim();
}

/** Nome completo: "Mario Rossi «Il Bomber»". */
export function playerFullName(p: Pick<Player, "first_name" | "last_name" | "nickname">): string {
  const base = `${p.first_name.trim()} ${p.last_name.trim()}`.trim();
  return p.nickname?.trim() ? `${base} «${p.nickname.trim()}»` : base;
}

export function initials(p: Pick<Player, "first_name" | "last_name" | "nickname">): string {
  const a = p.first_name.trim()[0] ?? "";
  const b = p.last_name.trim()[0] ?? p.first_name.trim()[1] ?? "";
  return (a + b).toUpperCase();
}

/** Voto in formato italiano: 6,5 · 7 */
export function formatRating(r: number | null | undefined): string {
  if (r === null || r === undefined) return "—";
  const n = Number(r);
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
}

/** Numero decimale con virgola: 0,75 */
export function formatDecimal(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return "—";
  return Number(n).toFixed(digits).replace(".", ",");
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Istante corrente in millisecondi (lato server, a ogni richiesta). */
export function nowMs(): number {
  return Date.now();
}
