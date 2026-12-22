import type { League } from './types.ts';
export const departments = {
  Scouting: 'Narrow talent uncertainty',
  Coaching: 'Improve youth training',
  Medical: 'Reduce match injury risk by 8%',
  Facilities: 'Improve player mood by 2',
  Marketing: 'Earn ₹5 lakh per match and ₹10 lakh per win',
  Analytics: 'Improve matchup selection',
};
export const level = (l: League, id: string) => l.career.departments?.[id] ?? 0;
