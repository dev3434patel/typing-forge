/**
 * Whether today's ranked Daily Gauntlet attempt is already used.
 *
 * Signed in with a backend, only the server's board row counts: practice runs advance the
 * local streak and a rejected submission leaves no row, so neither may lock the ranked run.
 * Offline, the local streak date is the only record there is.
 */
export function dailyRankedUsed(input: {
  online: boolean;
  day: string;
  serverRankedDate: string | null;
  localLastCompletedDate: string | null | undefined;
}): boolean {
  if (input.online) return input.serverRankedDate === input.day;
  return input.localLastCompletedDate === input.day;
}
