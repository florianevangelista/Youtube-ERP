/** ISO timestamp of `days` days ago (server-side queries). */
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

/** ISO date (YYYY-MM-DD) of `days` days ago. */
export function daysAgoDate(days: number): string {
  return daysAgoIso(days).slice(0, 10);
}
