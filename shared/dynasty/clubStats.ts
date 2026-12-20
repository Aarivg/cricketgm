import type { DPlayer, League, SeasonStats } from './types.ts';

export const clubLines = (line: SeasonStats) => line.stints ?? [line];

export function clubSeason(p: DPlayer, year: number, team: string) {
  const line = p.seasons.find(s => s.season === year);
  return line && clubLines(line).find(s => s.teamId === team);
}

/** Full salary transfers for the cap, but clubs only pay wages for their share of the season. */
export function salaryAt(l: League, id: string, year: number, team: string) {
  const p = l.players[id]!;
  const record = l.history.find(h => h.season === year)?.payroll?.[id];
  const contract = record ?? (l.season === year && p.contract ? [p.contract.teamId,p.contract.salary] as const : null);
  const trade = l.trades?.find(t => t.season === year && Object.hasOwn(t.earned,id));
  if (trade) {
    const former = trade.give.includes(id) ? trade.club : trade.partner;
    if (team === former) return trade.earned[id]!;
    if (contract?.[0] === team) return contract[1] - trade.earned[id]!;
    return 0;
  }
  return contract?.[0] === team ? contract[1] : clubSeason(p,year,team)?.salary ?? 0;
}
