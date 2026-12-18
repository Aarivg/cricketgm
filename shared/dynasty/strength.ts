/** Team overalls for a dynasty league, from each squad's current ratings. */
import { strengthRanks, teamStrength, type StrengthPlayer, type TeamStrength } from '../strength.ts';
import type { TeamId } from '../types.ts';
import { overall } from './lineup.ts';
import { teamIds } from './league.ts';
import { squadOf } from './owners.ts';
import type { DPlayer, League } from './types.ts';

export const strengthInput = (p: DPlayer): StrengthPlayer => ({ id: p.id, role: p.role, overseas: p.overseas, rating: overall(p), bat: p.bat, bowl: p.bowl });

export function squadStrength(l: League, teamId: TeamId): TeamStrength {
  return teamStrength(squadOf(l, teamId).map(strengthInput), l.rules.lineup);
}
export function leagueStrengths(l: League): { strengths: Record<TeamId, TeamStrength>; ranks: Record<TeamId, number> } {
  const strengths = Object.fromEntries(teamIds(l).map((id) => [id, squadStrength(l, id)]));
  return { strengths, ranks: strengthRanks(strengths) };
}
/** Strength at the ratings a season was played at, before the end-of-season changes. Batting and bowling are estimated from role. */
export function strengthsDuring(l: League, season: number): Record<TeamId, TeamStrength> {
  return Object.fromEntries(teamIds(l).map((id) => [id, teamStrength(squadOf(l, id).map((p) => {
    const r = p.ratings.find((x) => x[0] === season)?.[1];
    return r === undefined ? strengthInput(p) : { id: p.id, role: p.role, overseas: p.overseas, rating: r };
  }), l.rules.lineup)]));
}
