import type { AppSettings } from "./types";
import { parseDate, toIsoDate } from "./format";

/**
 * Prossimo appuntamento: la data impostata dall'admin se è oggi o futura,
 * altrimenti il prossimo giorno abituale (giovedì), oggi compreso.
 */
export function nextMatchDate(settings: Pick<AppSettings, "match_weekday" | "next_match_date">, today: string): string {
  if (settings.next_match_date && settings.next_match_date >= today) {
    return settings.next_match_date;
  }
  const d = parseDate(today);
  const diff = (settings.match_weekday - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + diff);
  return toIsoDate(d);
}

/** Ultimo giorno abituale (giovedì) fino a oggi compreso: data proposta per una nuova partita. */
export function lastMatchDay(weekday: number, today: string): string {
  const d = parseDate(today);
  const diff = (d.getUTCDay() - weekday + 7) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return toIsoDate(d);
}
