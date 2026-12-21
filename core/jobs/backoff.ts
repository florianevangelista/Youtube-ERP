/** Exponential backoff for failed jobs: 1 min, 4 min, 16 min... capped at 6 h. */
export function retryDelaySeconds(attempts: number): number {
  const base = 60 * Math.pow(4, Math.max(0, attempts - 1));
  return Math.min(base, 6 * 3600);
}
