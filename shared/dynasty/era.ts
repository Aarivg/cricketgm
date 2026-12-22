import { domesticPool } from './worldPlayers.ts';
export type Setup = {
  teams: string[];
  cap: number;
  rounds: number;
  spots: number;
  tiers: boolean;
  color: string;
  expand: boolean;
  retain: number;
};
import raw from '../../data/eras.json' with { type: 'json' };
import { roll } from '../rng.ts';
type Pro = {
  id: string;
  name: string;
  role: string;
  born: number;
  estimated: boolean;
  skill: number;
  overseas: boolean;
  clubs: Record<number, string>;
  salary: Record<number, number>;
};
export const pros = raw as unknown as Pro[];
export const starts = [2008, 2011, 2014, 2018, 2022, 2025];
const modern: Pro[] = [
  ...pros.filter((p) => p.clubs[2026]),
  ...domesticPool
    .filter((d) => !pros.some((p) => p.id === d.id.slice(4)))
    .map((d) => ({
      id: d.id,
      name: d.name,
      born: d.born,
      estimated: true,
      skill: d.ovr,
      role: d.role,
      overseas: false,
      clubs: {},
      salary: {},
    })),
];
export function field(year: number) {
  if (year >= 2027) return modern.filter((p) => year - p.born <= 42);
  return pros.filter((p) => p.clubs[year]!);
}
export function clubs(year: number) {
  return [...new Set(field(year).map((p) => p.clubs[year]!))].sort();
}
export function level(p: Pro, y: number) {
  return p.skill - Math.round(Math.max(0, 25 - y + p.born, y - p.born - 32) * 1.2);
}
export function price(p: Pro, y: number) {
  return p.salary[y] ?? Math.max(10, Math.round((level(p, y) - 52) ** 2 * (y < 2014 ? 0.32 : 0.65)));
}
type Result = { year: number; champ: string; table: { club: string; w: number; g: number }[]; final: string };
export type Era = {
  custom?: Setup;
  year: number;
  seed: string;
  user: string;
  teams: string[];
  owners: Record<string, string>;
  fees: Record<string, number>;
  history: Result[];
  done: boolean;
  lastBid?: string;
};
export function begin(year: number, user: string, seed: string): Era {
  const pool = field(year);
  return {
    year,
    user,
    teams: clubs(year),
    seed,
    owners: Object.fromEntries(pool.map((p) => [p.id, p.clubs[year]!])),
    fees: Object.fromEntries(pool.map((p) => [p.id, price(p, year)])),
    history: [],
    done: false,
  };
}
export function roster(e: Era, t: string) {
  return field(e.year)
    .filter((p) => e.owners[p.id] === t)
    .sort((a, b) => level(b, e.year) - level(a, e.year));
}
export function remaining(e: Era, t: string) {
  return (
    (e.custom?.cap ??
      (e.year >= 2025
        ? 12000
        : e.year >= 2022
          ? 9000
          : e.year >= 2018
            ? 8000
            : e.year >= 2014
              ? 6000
              : e.year >= 2011
                ? 4500
                : 2500)) - roster(e, t).reduce((sum, p) => sum + e.fees[p.id]!, 0)
  );
}
export function market(e: Era) {
  return roster(e, '');
}
export function reserve(e: Era, p: Pro) {
  return Math.max(10, Math.round(price(p, e.year) * 0.4));
}
export function sell(e: Era, p: Pro, max: number): Era {
  if (e.done || e.owners[p.id] !== '' || !Number.isFinite(max)) return e;
  const base = reserve(e, p);
  const bids = e.teams
    .map((t) => {
      const squad = roster(e, t);
      if (squad.length >= 22 || (p.overseas && squad.filter((q) => q.overseas).length >= (e.year > 2028 ? 10 : 8)))
        return { t, b: 0 };
      const need = squad.filter((q) => q.role === p.role).length < 2;
      const offer =
        t === e.user
          ? max
          : Math.round(price(p, e.year) * (0.64 + 0.68 * roll(e.seed + e.year + p.id + t) + (need ? 0.25 : 0)));
      return { t, b: Math.min(remaining(e, t), Math.floor(offer)) };
    })
    .filter((x) => x.b >= base)
    .sort((a, b) => b.b - a.b);
  const winner = bids[0];
  return {
    ...e,
    lastBid: winner
      ? p.name + ' → ' + winner.t + ' · ₹' + Math.min(winner.b, Math.max(base, (bids[1]?.b ?? 0) + 5)) + 'L'
      : p.name + ' went unsold',
    owners: { ...e.owners, [p.id]: winner?.t ?? '-' },
    fees: { ...e.fees, [p.id]: winner ? Math.min(winner.b, Math.max(base, (bids[1]?.b ?? 0) + 5)) : 0 },
  };
}
// In short historical classes, reassign unsold players and surplus reserves
// on emergency loans. The parent club continues to pay the contract.
function completeSquads(state: Era) {
  const e = { ...state, owners: { ...state.owners } };
  const pool = field(e.year);
  const depth = (t: string) => {
    const squad = roster(e, t);
    return squad.length - Math.max(0, squad.filter((p) => p.overseas).length - 4);
  };
  for (const t of e.teams) {
    while (depth(t) < 11) {
      const squad = roster(e, t);
      const eligible = (p: Pro) => !p.overseas || squad.filter((q) => q.overseas).length < 4;
      const spare = pool.filter((p) => e.owners[p.id] === '-' && eligible(p)).sort((a, b) => b.skill - a.skill)[0];
      const donor = e.teams.filter((c) => depth(c) > 11).sort((a, b) => depth(b) - depth(a))[0];
      const pick =
        spare ??
        (donor &&
          roster(e, donor)
            .reverse()
            .find((p) => eligible(p) && !p.overseas));
      if (!pick) break;
      e.owners[pick.id] = t;
    }
  }
  return e;
}
export function strength(e: Era, t: string) {
  let foreign = 0;
  const xi = roster(e, t)
    .filter((p) => !p.overseas || ++foreign <= (e.year > 2028 ? 6 : e.year === 2028 ? 5 : 4))
    .slice(0, 11);
  const bowl = xi.filter((p) => !['BAT', 'WK'].includes(p.role)).length;
  return (
    xi.reduce((s, p) => s + level(p, e.year), 0) / 11 -
    Math.max(0, 5 - bowl) * 1.4 -
    (xi.some((p) => p.role === 'WK') ? 0 : 2)
  );
}
export function season(state: Era): Era {
  if (state.done) return state;
  const settled = market(state).reduce((a, p) => sell(a, p, 0), state);
  const e = settled.custom ? settled : completeSquads(settled);
  const table = e.teams.map((club) => ({ club, w: 0, g: 0 }));
  const power = Object.fromEntries(e.teams.map((t) => [t, strength(e, t)]));
  let game = 0;
  function play(a: string, b: string, home = 0) {
    return roll(e.seed + '|' + e.year + '|' + game++) < 1 / (1 + Math.exp((power[b]! - power[a]! - home) / 7))
      ? a
      : b;
  }
  const config = e.custom;
  const split = config?.tiers ? Math.ceil(table.length / 2) : table.length;
  const groups = [table.slice(0, split), table.slice(split)];
  for (const group of groups) {
    for (let round = 0; round < (config?.rounds ?? 2); round++)
      for (const [i, first] of group.entries())
        for (const [j, second] of group.entries())
          if (i < j) {
            const [a, b] = (round + i + j) % 2 ? [first, second] : [second, first];
            a.g++;
            b.g++;
            (play(a.club, b.club, 1) === a.club ? a : b).w++;
          }
    group.sort((a, b) => b.w - a.w || power[b.club]! - power[a.club]!);
  }
  table.splice(0, table.length, ...groups.flat());
  const seeds = groups[0]!.slice(0, config?.spots ?? 4).map((t) => t.club);
  const [a, b, c, d] =
    seeds.length === 8
      ? [
          play(seeds[0]!, seeds[7]!),
          play(seeds[1]!, seeds[6]!),
          play(seeds[2]!, seeds[5]!),
          play(seeds[3]!, seeds[4]!),
        ]
      : seeds.length === 6
        ? [seeds[0]!, seeds[1]!, play(seeds[2]!, seeds[5]!), play(seeds[3]!, seeds[4]!)]
        : (seeds as [string, string, string, string]);
  const one = play(a, b),
    two = play(one === a ? b : a, play(c, d));
  const result = { year: e.year, champ: play(one, two), final: one + ' v ' + two, table };
  const history = [...e.history, result];
  if (config) {
    if (e.year === 2036) return { ...settled, history, done: true };
    const teams = table.map((t) => t.club);
    if (config.tiers) [teams[split - 1], teams[split]] = [teams[split]!, teams[split - 1]!];
    if (config.expand && e.year === 2028 && teams.length <= 18) teams.push('EXP 1', 'EXP 2');
    return draft({ ...e, teams, history, year: e.year + 1 }, config);
  }
  if (e.year === 2026) return { ...settled, history, done: true };
  const year = e.year + 1;
  const owners: Era['owners'] = {},
    fees: Era['fees'] = {};
  for (const p of field(year)) {
    const old = settled.owners[p.id];
    owners[p.id] = old && old !== '-' ? old : '';
    fees[p.id] = owners[p.id] ? settled.fees[p.id]! : 0;
  }
  return { ...e, year, history, owners, fees,lastBid:undefined };
}

export function customLeague(config: Setup, seed: string) {
  return draft({ ...begin(2027, config.teams[0]!, seed), teams: config.teams, owners: {}, fees: {} }, config);
}
function draft(prev: Era, custom: Setup): Era {
  const e: Era = { ...prev, custom, owners: {}, fees: {} };
  const pool = field(e.year).sort((a, b) => level(b, e.year) - level(a, e.year));
  for (const p of pool) e.owners[p.id] = '';
  const take = (p: Pro, t: string) => {
    e.owners[p.id] = t;
    e.fees[p.id] = Math.min(Math.floor(custom.cap / 14), price(p, e.year));
  };
  for (const t of e.teams) {
    for (const p of pool.filter((p) => prev.owners[p.id] === t && !p.overseas).slice(0, custom.retain)) take(p, t);
  }
  const order = e.teams.slice().reverse();
  for (let n = 0; n < 11; n++) {
    for (const t of order) {
      const squad = roster(e, t);
      if (squad.length > n) continue;
      const available = pool.filter(
        (p) =>
          !e.owners[p.id] &&
          (!p.overseas || squad.filter((q) => q.overseas).length < (e.year > 2028 ? 6 : e.year === 2028 ? 5 : 4)),
      );
      const needWK = n >= 6 && !squad.some((p) => p.role === 'WK');
      const bowling = (p: Pro) => ['PACE', 'SPIN', 'AR'].includes(p.role);
      const needArm = squad.filter(bowling).length < n - 5;
      const pick = available.find((p) => (needWK ? p.role === 'WK' : needArm ? bowling(p) : true)) ?? available[0];
      if (pick) take(pick, t);
    }
    order.reverse();
  }
  return e;
}
