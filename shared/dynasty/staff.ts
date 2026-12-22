import type { League } from './types.ts';
import { roll } from '../rng.ts';
export const staffRoles: Record<string, string> = {
  'Head coach': 'Coaching',
  'Batting coach': 'Coaching',
  'Bowling coach': 'Coaching',
  'Fielding coach': 'Analytics',
  Scout: 'Scouting',
  Physio: 'Medical',
  'Director of cricket': 'Facilities',
};
const alumni = [
  'Rahul Dravid',
  'Virender Sehwag',
  'Zaheer Khan',
  'Harbhajan Singh',
  'Suresh Raina',
  'Anil Kumble',
  'Sourav Ganguly',
  'Yuvraj Singh',
  'Sachin Tendulkar',
];
export const expertise = (name: string, role: string) => 1 + Math.floor(roll(name + role) * 2);
export function candidates(l: League, role: string) {
  return [
    ...new Set([
      ...alumni,
      ...Object.values(l.players)
        .filter((p) => p.retired && p.seasons.some((x) => x.m >= 5))
        .map((p) => p.name),
    ]),
  ]
    .map((name) => {
      const level = expertise(name, role);
      return { name, level, cost: 40 * level + Math.floor(30 * roll(l.seed + name + role + l.season)) };
    })
    .sort((a, b) => b.level - a.level || a.cost - b.cost);
}
export function bonus(l: League, id: string) {
  return Math.min(
    3,
    Object.entries(l.career.staff ?? {}).reduce(
      (n, [role, name]) => n + (staffRoles[role] === id ? expertise(name, role) : 0),
      0,
    ),
  );
}
