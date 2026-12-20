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

/** A player can have several clubs in a season. Use either the season total or its
 * stints, never both. A zero year selects the entire simulated career. */
export function playerTotals(p: DPlayer, year = 0, team = '') {
  const lines = p.seasons.filter(s => !year || s.season === year)
    .flatMap(s => team ? clubLines(s).filter(line => line.teamId === team) : [s]);
  const sum = (field: 'm' | 'runs' | 'balls' | 'outs' | 'fours' | 'sixes' | 'wkts' | 'conceded' | 'bowlBalls') =>
    lines.reduce((n, s) => n + s[field], 0);
  const clubs = new Set(lines.flatMap(s => clubLines(s).map(line => line.teamId)));
  return {
    clubs: Array.from(clubs).join(' / '), matches: sum('m'), runs: sum('runs'), balls: sum('balls'), outs: sum('outs'),
    high: Math.max(0, ...lines.map(line => line.hs)), fours: sum('fours'), sixes: sum('sixes'),
    wickets: sum('wkts'), conceded: sum('conceded'), bowled: sum('bowlBalls'),
  };
}
