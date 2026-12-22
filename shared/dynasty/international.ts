import { representativeMatch } from './representative.ts';
import { roll } from '../rng.ts';
import { overall } from './lineup.ts';
import { attributes, circuitForm } from './development.ts';
import { capped } from './market.ts';
import type { DPlayer, League } from './types.ts';

// Retained rows have no country column in the opening file. Never infer a flag from a name.
const retained: Record<string, string[]> = {
  Australia: [
    'Jack Edwards',
    'Cameron Green',
    'Josh Inglis',
    'Ben Dwarshuis',
    'Cooper Connolly',
    'Marcus Stoinis',
    'Xavier Bartlett',
    'Josh Hazlewood',
    'Tim David',
    'Nathan Ellis',
    'Pat Cummins',
  ],
  'West Indies': [
    'Akeal Hosein',
    'Jason Holder',
    'Rovman Powell',
    'Sunil Narine',
    'Nicholas Pooran',
    'Sherfane Rutherford',
    'Romario Shepherd',
  ],
  'South Africa': [
    'Dewald Brevis',
    'David Miller',
    'Lungisani Ngidi',
    'Tristan Stubbs',
    'Kagiso Rabada',
    'Aiden Markram',
    'Corbin Bosch',
    'Quinton de Kock',
    'Ryan Rickelton',
    'Donovan Ferreira',
    'Lhuan-dre Pretorius',
    'Nandre Burger',
    'Heinrich Klaasen',
  ],
  'New Zealand': [
    'Kyle Jamieson',
    'Glenn Phillips',
    'Finn Allen',
    'Tim Seifert',
    'Mitchell Santner',
    'Jacob Duffy',
  ],
  England: [
    'Jamie Overton',
    'Jos Buttler',
    'Tom Banton',
    'Sam Curran',
    'Will Jacks',
    'Jofra Archer',
    'Jordan Cox',
    'Phil Salt',
    'Brydon Carse',
  ],
  Afghanistan: ['Noor Ahmad', 'Rashid Khan', 'Azmatullah Omarzai'],
  'Sri Lanka': ['Dasun Shanaka', 'Nuwan Thushara', 'Eshan Malinga'],
};
const countries = new Map(
  Object.entries(retained).flatMap(([country, names]) => names.map((name) => [name, country] as const)),
);
export const nation = (p: DPlayer) => p.country ?? countries.get(p.name);
const inactive = new Set(['Sunil Narine', 'Nicholas Pooran', 'Heinrich Klaasen']);
const odiOnly = new Set(['Rohit Sharma', 'Virat Kohli', 'Ravindra Jadeja']);

export interface NationalLine {
  matches?: {
    date: string;
    opponent: string;
    event: string;
    runs: number;
    wickets: number;
    score?: number;
    against?: number;
    winner?: string;
    stage?: string;
  }[];
  season: number;
  games: number;
  runs: number;
  wickets: number;
  hundreds: number;
  captain: boolean;
  debut: boolean;
  cup: string;
  cupRuns: number;
  cupWickets: number;
}
export const worldEvent = (year: number) =>
  year % 4 === 3 ? 'ODI World Cup' : year % 2 === 0 ? 'T20 World Cup' : '';

// Model the players represented in this save, without filling national teams with generated names.
export function internationalSeason(l: League) {
  if (Object.values(l.players).some((p) => p.international?.at(-1)?.season === l.season)) return l.players;
  const players = { ...l.players };
  const pools = new Map<string, { p: DPlayer; score: number }[]>();
  const draw = (p: DPlayer, key: string) => roll([l.seed, l.season, 'national', p.id, key].join('|'));
  for (const p of Object.values(players)) {
    const country = nation(p);
    if (!country || p.origin === 'prospect' || p.retired || p.nationalEnd || inactive.has(p.name)) continue;
    if (leaving(l, p)) {
      if (capped(p)) players[p.id] = { ...p, nationalEnd: l.season };
      continue;
    }
    const stats = p.seasons.find((s) => s.season === l.season);
    const form = stats ? Math.min(8, (stats.runs + 22 * stats.wkts) / 68) : circuitForm(p.domestic ?? []) * 2;
    const score = overall(p) + form + 6 * draw(p, 'selection');
    if (p.age < 16) continue;
    const pool = pools.get(country) ?? [];
    pool.push({ p, score });
    pools.set(country, pool);
  }
  const selected = l.national?.year === l.season ? l.national : undefined;
  const teams = new Map<string, DPlayer[]>();
  const captains = new Set<string>();
  const logs = new Map<string, NonNullable<NationalLine['matches']>>();
  for (const [country, pool] of pools) {
    const weight = (p: (typeof pool)[number]) => p.score + (selected?.ids.includes(p.p.id) ? 100 : 0);
    const ranked = pool.sort((a, b) => weight(b) - weight(a)).map((x) => x.p);
    if (ranked.length < 11) continue;
    const keeper = ranked.find((p) => p.role === 'WK');
    const bowlers = ranked.filter((p) => p.bowlStyle).slice(0, 5);
    const squad = [
      ...new Set([
        ...ranked.filter((p) => selected?.ids.includes(p.id)),
        ...(keeper ? [keeper] : []),
        ...bowlers,
        ...ranked,
      ]),
    ].slice(0, 15);
    const captain =
      squad.find((p) => p.id === selected?.captain) ??
      [...squad].sort((a, b) => attributes(b).leadership - attributes(a).leadership)[0]!;
    captains.add(captain.id);
    teams.set(country, squad);
  }
  const cup = worldEvent(l.season);
  function play(a: string, b: string, date: string, stage: string) {
    const event = stage === 'Bilateral' ? stage : cup;
    function pick(name: string) {
      const strength = (p: DPlayer) => overall(p) + Number(captains.has(p.id)) * 100 + draw(p, date) * 13;
      const list = teams
        .get(name)!
        .filter((p) => event !== 'T20 World Cup' || !odiOnly.has(p.name))
        .sort((p, q) => strength(q) - strength(p));
      const keeper = list.find((p) => p.role === 'WK');
      return [
        ...new Set([...(keeper ? [keeper] : []), ...list.filter((p) => p.bowlStyle).slice(0, 5), ...list]),
      ].slice(0, 11);
    }
    const x = pick(a),
      y = pick(b);
    const { first, second, homeWin, card } = representativeMatch(
      l.seed + date + a + b,
      x,
      y,
      event === 'ODI World Cup' ? 50 : 20,
    );
    const winner = homeWin ? a : b;
    for (const p of [...x, ...y]) {
      const home = nation(p) === a,
        stat = card.get(p.id)!;
      const lines = logs.get(p.id) ?? [];
      lines.push({
        date,
        event,
        stage,
        opponent: home ? b : a,
        runs: stat.runs,
        wickets: stat.wickets,
        score: home ? first : second,
        against: home ? second : first,
        winner,
      });
      logs.set(p.id, lines);
    }
    return winner;
  }
  const nations = [...teams.keys()].sort();
  for (const f of bilateral(nations, l.season)) play(f.a, f.b, f.date, 'Bilateral');
  const finalists = nations.filter(
    (t) => teams.get(t)!.filter((p) => cup !== 'T20 World Cup' || !odiOnly.has(p.name)).length >= 11,
  );
  if (cup && finalists.length >= 2) {
    const wins = new Map(finalists.map((t) => [t, 0]));
    let day = 0;
    const date = () => new Date(Date.UTC(l.season, 8, 1 + day++)).toISOString().slice(0, 10);
    for (const [i, a] of finalists.entries())
      for (const b of finalists.slice(i + 1)) {
        const t = play(a, b, date(), 'Group');
        wins.set(t, wins.get(t)! + 1);
      }
    finalists.sort((a, b) => wins.get(b)! - wins.get(a)!);
    let one = finalists[0]!,
      two = finalists[1]!;
    if (finalists.length >= 4) {
      one = play(one, finalists[3]!, date(), 'Semi-final');
      two = play(two, finalists[2]!, date(), 'Semi-final');
    }
    play(one, two, date(), 'Final');
  }
  for (const [id, matches] of logs) {
    const p = players[id]!;
    const total = (k: 'runs' | 'wickets', onlyCup = false) =>
      matches.reduce((n, m) => n + (!onlyCup || m.event === cup ? m[k] : 0), 0);
    const runs = total('runs'),
      wickets = total('wickets'),
      games = matches.length;
    const line = {
      matches: matches.sort((a, b) => a.date.localeCompare(b.date)),
      season: l.season,
      games,
      runs,
      hundreds: matches.filter((m) => m.runs >= 100).length,
      wickets,
      cup: matches.some((m) => m.event === cup) ? cup : '',
      cupRuns: total('runs', true),
      cupWickets: total('wickets', true),
      captain: captains.has(p.id),
      debut: !capped(p),
    };
    players[id] = {
      ...p,
      potential: Math.min(99, p.potential + Number(p.age <= 25 && (runs + 20 * wickets) / games >= 30)),
      country: nation(p)!,
      international: [...(p.international ?? []), line],
    };
  }
  return players;
}
function bilateral(nations: string[], year: number) {
  const order = [...nations];
  if (order.length % 2) order.push('');
  const games = [];
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < order.length / 2; j++) {
      const a = order[j],
        b = order[order.length - j - 1];
      if (!a || !b) continue;
      for (let k = 0; k < 3; k++) games.push({ a, b, date: seriesDate(year, i, k) });
    }
    if (order.length > 2) order.splice(1, 0, order.pop()!);
  }
  return games;
}
export function eligibleNation(l: League, country: string) {
  return Object.values(l.players)
    .filter(
      (p) =>
        nation(p) === country &&
        !p.retired &&
        !p.nationalEnd &&
        !inactive.has(p.name) &&
        p.origin !== 'prospect' &&
        p.age >= 16,
    )
    .sort((a, b) => overall(b) - overall(a));
}
export function calendar(l: League, country: string) {
  const totals = new Map<string, number>();
  for (const p of Object.values(l.players)) {
    const name = nation(p);
    if (
      !name ||
      p.origin === 'prospect' ||
      p.retired ||
      p.nationalEnd ||
      inactive.has(p.name) ||
      p.age < 16 ||
      leaving(l, p)
    )
      continue;
    totals.set(name, 1 + (totals.get(name) ?? 0));
  }
  const nations = [...totals.keys()].filter((n) => totals.get(n)! >= 11).sort();
  if (!nations.includes(country)) return [];
  const fixtures = bilateral(nations, l.season);
  return Array.from({ length: 15 }, (_, i) => {
    const date = seriesDate(l.season, Math.floor(i / 3), i % 3);
    const game = fixtures.find((f) => f.date === date && (f.a === country || f.b === country));
    return {
      date,
      opponent: game ? (game.a === country ? game.b : game.a) : '—',
      event: game ? 'Bilateral' : 'Rest',
    };
  });
}
function seriesDate(year: number, i: number, k: number) {
  return new Date(Date.UTC(year, [0, 2, 5, 6, 7][i]!, 4 + 4 * k)).toISOString().slice(0, 10);
}
function leaving(l: League, p: DPlayer) {
  return (
    p.age >= 34 &&
    (p.age >= 40 || roll([l.seed, l.season, 'national', p.id, 'retire'].join('|')) < (p.age - 33) * 0.11)
  );
}
export function selectNation(l: League, country: string, ids: string[], captain: string) {
  const pool = eligibleNation(l, country);
  if (
    ids.length > 15 ||
    ids.length !== new Set(ids).size ||
    ids.some((id) => !pool.some((p) => p.id === id)) ||
    (captain && !ids.includes(captain)) ||
    l.phase === 'recap'
  )
    return l;
  return { ...l, revision: l.revision + 1, national: { country, ids, captain, year: l.season } };
}
