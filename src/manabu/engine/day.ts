import type { Day } from "./types";

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Jour local d'un instant : une révision à 23 h compte pour ce jour-là, pas pour le lendemain UTC. */
export function toDay(date: Date): Day {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isDay(value: string): boolean {
  const match = DAY_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return toUtcDay(parsed) === value;
}

/**
 * Ajoute des jours à un jour calendaire. Le calcul passe par minuit UTC pour
 * ne jamais tomber sur un changement d'heure.
 */
export function addDays(day: Day, days: number): Day {
  const match = DAY_PATTERN.exec(day);
  if (!match) {
    throw new Error(`Jour invalide : ${day}`);
  }

  const [, year, month, date] = match;
  const base = Date.UTC(Number(year), Number(month) - 1, Number(date));
  return toUtcDay(new Date(base + days * MS_PER_DAY));
}

function toUtcDay(date: Date): Day {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}
