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
      ...(l.rules.format?.kind === 'history'
        ? []
        : alumni.filter((name) => !Object.values(l.players).some((p) => p.name === name && !p.retired))),
      ...Object.values(l.players)
        .filter((p) => p.retired && p.seasons.some((x) => x.m >= 5))
        .map((p) => p.name),
    ]),
  ]
    .filter(
      (name) =>
        !l.hirings?.some((h) => h.name === name && h.until >= l.season) &&
        !Object.values(l.teams).some((t) => t.coach && l.players[t.coach]?.name === name),
    )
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

export function terms(l: League, role: string, name: string, cost: number, years: number) {
  const rivals = Object.values(l.teams)
    .filter(
      (t) =>
        t.id !== l.userTeam && !l.hirings?.some((h) => h.team === t.id && h.role === role && h.until >= l.season),
    )
    .map((t) => {
      const rebuilding =
        t.style === 'youth' ||
        l.history.at(-1)?.table.some((r) => r.teamId === t.id && r.rank > Object.keys(l.teams).length / 2);
      const priority = rebuilding
        ? ['Scout', 'Batting coach', 'Bowling coach']
        : ['Head coach', 'Physio', 'Fielding coach'];
      const interest = roll(l.seed + t.id + role + l.season + name);
      return { team: t.id, offer: Math.floor(cost * (interest * 0.88 + (priority.includes(role) ? 0.28 : 0.03))) };
    })
    .sort((a, b) => b.offer - a.offer);
  const rival = rivals[0];
  const floor = Math.max(Math.ceil(cost * (0.92 - 0.05 * (years - 1))), rival?.offer ?? 0);
  return { rival, floor, total: floor * years };
}
export function recruit(l: League): League {
  if (!l.rules.ipl || l.hirings?.some((h) => h.season === l.season)) return l;
  const hires = [...(l.hirings ?? [])];
  const employed = new Set([
    ...Object.values(l.career.staff ?? {}),
    ...hires.filter((h) => h.until >= l.season).map((h) => h.name),
  ]);
  const bids = Object.keys(staffRoles)
    .flatMap((role) =>
      candidates(l, role)
        .filter((c) => !employed.has(c.name))
        .slice(0, 20)
        .map((c) => {
          const { rival } = terms(l, role, c.name, c.cost, 1);
          return {
            season: l.season,
            name: c.name,
            role,
            team: rival?.team ?? '',
            pay: rival?.offer ?? 0,
            until: l.season + (c.level === 2 ? 1 : 0),
            score: (rival?.offer ?? 0) / c.cost,
          };
        }),
    )
    .sort((a, b) => b.score - a.score);
  for (const { score, ...b } of bids) {
    if (score < 0.92 || employed.has(b.name)) continue;
    const active = hires.filter((h) => h.team === b.team && h.until >= l.season);
    if (active.some((h) => h.role === b.role) || active.reduce((n, h) => n + h.pay, 0) + b.pay > 240) continue;
    hires.push(b);
    employed.add(b.name);
  }
  return { ...l, hirings: hires };
}
export function rivalBonus(l: League, team: string, department: string) {
  return Math.min(
    3,
    (l.hirings ?? [])
      .filter((h) => h.team === team && h.until >= l.season && staffRoles[h.role] === department)
      .reduce((n, h) => n + expertise(h.name, h.role), 0),
  );
}
