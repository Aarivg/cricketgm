export function partners(l: League) {
  const pool = tours
    .flatMap((event, index) => clubsFor(index).map((club) => ({ club, event, index })))
    .filter((c) => c.club !== l.affiliate?.club)
    .sort((a, b) => roll(l.seed + a.club) - roll(l.seed + b.club));
  return Object.keys(l.teams)
    .filter((id) => id !== l.userTeam && id !== l.affiliate?.owner)
    .sort()
    .map((id, i) => ({ id, ...pool[i]! }));
}
import { tour, tours } from './tours.ts';
import type { League, DPlayer, Assignment } from './types.ts';
import { worldIntake, WORLD_PLAYERS } from './worldPlayers.ts';
import { NEWCOMERS, YOUTH } from './newcomers.ts';
import { seasonProgress } from './season.ts';
import { autoPick, isAvailable } from './lineup.ts';
import { freeAgentMarket, signFreeAgent } from './freeAgents.ts';
import { RuleError, nextUserFixture } from './league.ts';
import { roll } from '../rng.ts';
import records from '../../data/eras.json' with { type: 'json' };
import raw from '../../data/circuits.json' with { type: 'json' };
type Member = ReturnType<typeof tour>['roster'][number];
export const clubsFor = (index: number) => [...new Set(raw[index]?.players.map((p) => p.club) ?? [])].sort();
const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const alias = (name: string) => {
  const words = name.toLowerCase().trim().split(/\s+/);
  return words.length > 1 ? words[0]![0] + words.at(-1)! : key(name);
};
const catalog = [...NEWCOMERS.players, ...YOUTH, ...WORLD_PLAYERS];
const reserved = new Set(catalog.flatMap((p) => [key(p.name), alias(p.name)]));
const archive = new Map(records.map((p) => [p.id, p]));
function profile(p: Member, year: number, seed: string, known: Map<string, DPlayer>) {
  const id = 'tour-' + p.id;
  const existing = known.get(id) ?? known.get(key(p.name));
  if (existing) return existing;
  if (reserved.has(key(p.name)) || reserved.has(alias(p.name)) || known.has(alias(p.name))) return;
  const ref = archive.get(p.id);
  const age = ref ? year - ref.born : year - 2026 + 21 + Math.floor(roll(p.id + 'age') * 10);
  if (age > 38 || age < 18) return;
  const bowler = (p.d ?? 0) > p.m * 5;
  const role =
    ref?.role === 'WK' ? 'WK' : bowler ? (p.r / p.m > 9 ? 'AR' : ref?.role === 'SPIN' ? 'SPIN' : 'PACE') : 'BAT';
  const rating = Math.round(
    Math.min(84, 56 + ((p.r + 17 * (p.w ?? 0) + 85) / (p.m + 6)) * 0.65 + Math.min(5, p.m * 0.32)),
  );
  const player = worldIntake(year, [], seed, [
    {
      id,
      name: p.name,
      country: ref && !ref.overseas ? 'India' : 'Overseas',
      role,
      style: role === 'AR' ? 'pace' : undefined,
      born: year - age,
      entry: year,
      ovr: rating,
      source: 'worldCup',
    },
  ])[0]!;
  return { ...player, country: player.overseas ? null : 'India' };
}
function registry(players: DPlayer[]) {
  const known = new Map<string, DPlayer>();
  for (const p of players) {
    known.set(p.id, p);
    known.set(key(p.name), p);
    known.set(alias(p.name), p);
  }
  return known;
}
export function circuitIntake(l: League, knownPlayers: DPlayer[]) {
  if (l.season < 2027 || (!l.rules.ipl && !l.affiliate)) return [];
  const known = registry(knownPlayers),
    added: DPlayer[] = [];
  for (const [index, event] of tours.entries()) {
    const network = partners(l).filter((n) => n.index === index);
    const result = tour(index, l.seed, l.season, 1, l.affiliate);
    const top = result.roster
      .filter((p) => p.games >= 3 && !p.id.startsWith('loan-'))
      .sort((a, b) => b.runs + 20 * b.wickets - a.runs - 20 * a.wickets);
    const home = index === l.affiliate?.index ? l.affiliate.club : null;
    let count = 0,
      released = 0;
    for (const p of top) {
      if (p.club === home ? released >= 1 : count >= 2) continue;
      const q = profile(p, l.season + 1, l.seed, known);
      if (!q || known.has(q.id) || known.has(alias(q.name))) continue;
      const line = {
        event,
        games: p.games,
        runs: p.runs,
        wickets: p.wickets,
        rate: Math.round((100 * p.runs) / Math.max(1, p.balls)),
        economy: +((6 * p.against) / Math.max(1, p.delivered)).toFixed(2),
      };
      const partner = network.find((n) => n.club === p.club)?.id;
      const development = partner && q.age <= 25 ? Math.min(3, Math.floor(p.games / 4)) : 0;
      added.push({
        ...q,
        partner,
        potential: Math.min(95, q.potential + development),
        domestic: [line],
        circuitHistory: { [l.season]: [line] },
      });
      known.set(q.id, q);
      known.set(alias(q.name), q);
      if (p.club === home) released++;
      else count++;
    }
  }
  return added;
}
export function affiliateProgress(l: League) {
  const { total, completed } = seasonProgress(l.fixtures);
  return total ? completed / total : 0;
}
export function chooseClub(l: League, index: number, club: string): League {
  if (l.season < 2027 || l.affiliate || !clubsFor(index).includes(club))
    throw new RuleError('Choose one available affiliate for this career.');
  return {
    ...l,
    revision: l.revision + 1,
    affiliate: { index, club, owner: l.userTeam, joined: l.season, moves: [] },
  };
}
function record(l: League, move: Assignment): League {
  const a = l.affiliate;
  if (!a || a.owner !== l.userTeam || l.phase !== 'season' || affiliateProgress(l) >= 1)
    throw new RuleError('Affiliate window closed.');
  return { ...l, affiliate: { ...a, moves: [...a.moves, move] } };
}
export function loan(l: League, id: string, duty = 'Auto', guaranteed = false): League {
  const p = l.players[id],
    a = l.affiliate,
    date = nextUserFixture(l)?.date;
  if (
    !a ||
    !p ||
    p.age > 23 ||
    p.contract?.teamId !== l.userTeam ||
    !date ||
    !isAvailable(p, date) ||
    a.moves.some((m) => m.id === id && m.season === l.season)
  )
    throw new RuleError('Select an available player aged 23 or younger who has not moved this season.');
  if (tour(a.index, l.seed, l.season, 0).roster.some((m) => key(m.name) === key(p.name)))
    throw new RuleError('Already registered in this competition.');
  const squad = Object.values(l.players).filter((q) => q.contract?.teamId === l.userTeam && q.id !== id);
  if (squad.filter((q) => q.onLoan).length >= 2 || !autoPick(squad, l.rules, date))
    throw new RuleError('Keep a legal XI and at most two players on loan.');
  const team = l.teams[l.userTeam]!;
  const fee = guaranteed ? 50 : 0;
  if (l.career.budget < fee) throw new RuleError('Insufficient development budget.');
  const signed = record(l, {
    season: l.season,
    id,
    kind: 'loan',
    duty,
    guaranteed,
    name: p.name,
    bat: p.bat,
    bowl: p.bowl,
    start: affiliateProgress(l),
  });
  return {
    ...signed,
    career: { ...l.career, budget: l.career.budget - fee, spent: l.career.spent + fee },
    revision: l.revision + 1,
    players: { ...l.players, [id]: { ...p, onLoan: true } },
    teams: {
      ...l.teams,
      [l.userTeam]: {
        ...team,
        lineup: team.lineup?.includes(id) ? null : team.lineup,
        subs: team.subs?.filter((x) => x !== id) ?? null,
      },
    },
    inquiries: l.inquiries?.map((q) =>
      q.status === 'pending' && q.give.includes(id) ? { ...q, status: 'withdrawn' } : q,
    ),
  };
}
export function recall(l: League, id: string): League {
  const a = l.affiliate,
    p = l.players[id];
  if (!a || !p?.onLoan || p.contract?.teamId !== l.userTeam) throw new RuleError('This player is not on loan.');
  return {
    ...l,
    revision: l.revision + 1,
    affiliate: {
      ...a,
      moves: a.moves.map((m) =>
        m.id === id && m.season === l.season && m.end === undefined ? { ...m, end: affiliateProgress(l) } : m,
      ),
    },
    players: { ...l.players, [id]: { ...p, onLoan: false } },
  };
}
export function promotionBoard(l: League) {
  const a = l.affiliate;
  if (!a || a.owner !== l.userTeam) return [];
  const known = registry(Object.values(l.players)),
    market = freeAgentMarket(l);
  const event = tour(a.index, l.seed, l.season, affiliateProgress(l), a);
  return event.roster
    .filter((p) => !event.unavailable.has(p.id) && p.club === a.club && !p.id.startsWith('loan-'))
    .map((member) => {
      const p = profile(member, l.season, l.seed, known);
      const quote = p ? market.quote(p) : { salary: 0, issue: 'Reserved or ineligible' };
      return {
        member,
        p,
        ...quote,
        issue: p?.contract ? 'Signed · ' + p.contract.teamId : p?.retired ? 'Retired' : quote.issue,
      };
    });
}
export function promote(l: League, source: string, expected: number) {
  const row = promotionBoard(l).find((r) => r.member.id === source);
  if (!row?.p || row.issue) throw new RuleError(row?.issue || 'Unavailable player.');
  const p = row.p;
  if (l.affiliate!.moves.some((m) => m.season === l.season && m.kind === 'promotion'))
    throw new RuleError('One promotion per season.');
  const signed = signFreeAgent({ ...l, players: { ...l.players, [p.id]: p } }, p.id, expected);
  return record(signed, {
    season: l.season,
    kind: 'promotion',
    name: p.name,
    id: p.id,
    source,
    bat: p.bat,
    bowl: p.bowl,
    start: affiliateProgress(l),
  });
}
export function loanLine(l: League, p: DPlayer) {
  const a = l.affiliate;
  if (!a || !a.moves.some((m) => m.season === l.season && m.id === p.id && m.kind === 'loan')) return;
  const row = tour(a.index, l.seed, l.season, 1, a).roster.find((q) => q.id === 'loan-' + p.id);
  if (!row?.games) return;
  return {
    event: tours[a.index]!,
    games: row.games,
    runs: row.runs,
    wickets: row.wickets,
    rate: Math.round((100 * row.runs) / Math.max(1, row.balls)),
    economy: +((6 * row.against) / Math.max(1, row.delivered)).toFixed(2),
  };
}

export function invest(l: League, key: string) {
  const a = l.affiliate,
    n = a?.upgrades?.[key] ?? 0,
    fee = 100 * (n + 1);
  if (
    !a ||
    a.owner !== l.userTeam ||
    n >= 3 ||
    l.career.budget < fee ||
    !['Coaching', 'Facilities', 'Medical', 'Scouting'].includes(key)
  )
    throw new RuleError('Upgrade unavailable.');
  return {
    ...l,
    revision: l.revision + 1,
    affiliate: { ...a, upgrades: { ...a.upgrades, [key]: n + 1 } },
    career: { ...l.career, budget: l.career.budget - fee, spent: l.career.spent + fee },
  };
}
