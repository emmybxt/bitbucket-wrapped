/** Wrapped season: in January and February you're still looking back at last year. */
export function defaultYear(now = new Date()): number {
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
}

export function parseYear(value: string | null | undefined, now = new Date()): number {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2008 && year <= now.getFullYear() ? year : defaultYear(now);
}
