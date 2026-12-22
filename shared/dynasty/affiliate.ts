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
export function loan(l: League, id: string, duty = 'Auto', guaranteed = false, minimum = 0): League {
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
  if (
    !tour(a.index, l.seed, l.season, affiliateProgress(l), a).games.some(
      (g) => !g.winner && [g.a, g.b].includes(a.club),
    )
  )
    throw new RuleError('Affiliate season complete');
  const squad = Object.values(l.players).filter((q) => q.contract?.teamId === l.userTeam && q.id !== id);
  if (squad.filter((q) => q.onLoan).length >= 2 || !autoPick(squad, l.rules, date))
    throw new RuleError('Keep a legal XI and at most two players on loan.');
  const team = l.teams[l.userTeam]!;
  const left = tour(a.index, l.seed, l.season, affiliateProgress(l), a).games.filter(
    (g) => !g.winner && [g.a, g.b].includes(a.club),
  ).length;
  if (!Number.isInteger(minimum) || minimum < 0 || minimum > left) throw new RuleError('Too few matches remain');
  const fee = guaranteed ? 50 : minimum * 5;
  if (l.career.budget < fee) throw new RuleError('Insufficient development budget.');
  const signed = record(l, {
    season: l.season,
    id,
    kind: 'loan',
    duty,
    guaranteed,
    minimum: guaranteed ? left : minimum,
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
  const move = a.moves.find((m) => m.id === id && m.season === l.season)!;
  const games =
    tour(a.index, l.seed, l.season, affiliateProgress(l), a).roster.find((q) => q.id === 'loan-' + id)?.games ?? 0;
  const short = Math.max(0, (move.minimum ?? 0) - games),
    penalty = short * 5;
  if (penalty > l.career.budget) throw new RuleError('Insufficient budget for early recall');

  return {
    ...l,
    revision: l.revision + 1,
    affiliate: {
      ...a,
      moves: a.moves.map((m) =>
        m.id === id && m.season === l.season && m.end === undefined
          ? { ...m, penalty, end: affiliateProgress(l) }
          : m,
      ),
    },
    career: { ...l.career, budget: l.career.budget - penalty, spent: l.career.spent + penalty },
    players: {
      ...l.players,
      [id]: {
        ...p,
        profile: { ...p.profile, confidence: Math.max(-3, p.profile.confidence - short * 0.4) },
        onLoan: false,
      },
    },
  };
}
export function promotionBoard(l: League) {
  const a = l.affiliate;
  if (!a || a.owner !== l.userTeam) return [];
  const known = registry(Object.values(l.players)),
    market = freeAgentMarket(l, true);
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
        ...terms(l, member.id, quote.salary),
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
  if (expected !== row.salary || expected > l.teams[l.userTeam]!.purse)
    throw new RuleError('Review the latest price and purse.');
  const signed = signFreeAgent({ ...l, players: { ...l.players, [p.id]: p } }, p.id, expected, true);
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
  const rival = a?.rivals?.find((r) => r.year === l.season && r.id === p.id);
  if (!a || (!rival && !a.moves.some((m) => m.season === l.season && m.id === p.id && m.kind === 'loan'))) return;
  const row = tour(rival?.index ?? a.index, l.seed, l.season, 1, a).roster.find((q) => q.id === 'loan-' + p.id);
  if (!row?.games) return;
  return {
    event: tours[rival?.index ?? a.index]!,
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

export function terms(l: League, id: string, price: number) {
  const q = l.rights?.[id],
    round = seasonProgress(l.fixtures).completed;
  const valid = q?.year === l.season ? q : undefined;
  return {
    salary: valid?.ask ?? price,
    round,
    exclusive: round < 3,
    rival: valid?.rival,
    deadline: valid?.rival ? valid.round + 2 : undefined,
    bid: valid?.bid,
  };
}
export function negotiate(l: League, id: string, bid: number): League {
  const r = promotionBoard(l).find((q) => q.member.id === id);
  if (
    !r?.p ||
    r.issue ||
    r.rival ||
    !Number.isInteger(bid) ||
    bid < 5 ||
    bid > l.teams[l.userTeam]!.purse ||
    l.affiliate!.moves.some((m) => m.season === l.season && m.kind === 'promotion')
  )
    throw new RuleError('Offer unavailable');
  if (bid >= r.salary) return promote(l, id, r.salary);
  const floor = Math.ceil(freeAgentMarket(l).quote(r.p).salary * 0.9);
  const ask = Math.max(floor, Math.ceil((r.salary + bid) / 2));
  return {
    ...l,
    revision: l.revision + 1,
    rights: { ...l.rights, [id]: { year: l.season, round: r.round, ask, bid } },
  };
}
export function matchWindow(l: League): League {
  const a = l.affiliate;
  if (!a || a.owner !== l.userTeam || l.phase !== 'season') return l;
  const { completed, total } = seasonProgress(l.fixtures);
  if (completed < 3 || completed >= total || l.fixtures.some((f) => f.result && f.round > completed)) return l;
  const rows = promotionBoard(l);
  const pending = rows.find((r) => r.rival && r.p && !r.p.contract);
  if (pending) {
    if (completed < pending.deadline!) return l;
    const rival = pending.rival!,
      p = pending.p!,
      price = pending.salary;
    const ai = { ...l, userTeam: rival, players: { ...l.players, [p.id]: p } };
    const quote = freeAgentMarket(ai, true).quote(p);
    if (!quote.issue && price >= quote.salary && l.teams[rival]!.purse >= price) {
      const win = signFreeAgent(ai, p.id, price, true);
      win.transactions.at(-1)!.note = 'Matched window expired · ' + a.club;
      return { ...win, userTeam: l.userTeam, inquiries: l.inquiries };
    }
    const rights = { ...l.rights };
    delete rights[pending.member.id];
    return { ...l, rights };
  }
  if (
    a.moves.some((m) => m.season === l.season && m.kind === 'promotion') ||
    completed > total - 3 ||
    Object.values(l.rights ?? {}).some((r) => r.year === l.season && r.rival)
  )
    return l;
  for (const row of rows
    .filter((r) => r.p && !r.p.contract && !r.p.retired && !r.issue)
    .sort((a, b) => b.member.runs + 20 * b.member.wickets - a.member.runs - 20 * a.member.wickets)) {
    const p = row.p!;
    for (const rival of Object.keys(l.teams)
      .filter((t) => t !== l.userTeam)
      .sort((x, y) => l.teams[y]!.purse - l.teams[x]!.purse)) {
      const quote = freeAgentMarket({ ...l, userTeam: rival }, true).quote(p);
      const ask = Math.ceil(Math.max(quote.salary, row.salary) * 1.1);
      if (quote.issue || ask > l.teams[rival]!.purse) continue;
      return {
        ...l,
        rights: { ...l.rights, [row.member.id]: { year: l.season, bid: 0, ask, round: completed, rival } },
      };
    }
  }
  return l;
}

export function accounts(l: League) {
  const a = l.affiliate!,
    year = l.season;
  const t = tour(a.index, l.seed, year, affiliateProgress(l), a);
  const club = t.table.find((r) => r.club === a.club)!;
  const payroll = Object.values(a.deals ?? {})
    .filter((d) => d.from <= year && d.until >= year)
    .reduce((n, d) => n + d.pay, 0);
  const income = club.played * 18 + club.wins * 12;
  const costs =
    club.played * (10 + Object.values(a.upgrades ?? {}).reduce((n, v) => n + v, 0)) +
    payroll +
    Object.keys(a.staff ?? {}).length * 45;
  return { income, costs, payroll, cash: (a.reserve ?? 600) + income - costs };
}
export function retainLocal(l: League, id: string, years: number) {
  const a = l.affiliate;
  if (
    !a ||
    a.owner !== l.userTeam ||
    ![1, 2, 3].includes(years) ||
    !['season', 'offseason'].includes(l.phase) ||
    (a.deals?.[id]?.until ?? 0) >= l.season
  )
    throw new RuleError('Renewal unavailable');
  const p = tour(a.index, l.seed, l.season, affiliateProgress(l), a).roster.find(
    (p) => p.id === id && p.club === a.club && !id.startsWith('loan-'),
  );
  if (!p) throw new RuleError('Player unavailable');
  const pay = Math.ceil((20 + Math.min(80, (p.r + 20 * (p.w ?? 0)) / p.m)) * (1 + 0.08 * (years - 1)));
  if (accounts(l).cash < pay * years) throw new RuleError('Affiliate cannot afford the guarantee');
  return {
    ...l,
    revision: l.revision + 1,
    affiliate: { ...a, deals: { ...a.deals, [id]: { from: l.season, pay, until: l.season + years - 1 } } },
  };
}

export function coaching(duty: string, games: number, runs: number, wickets: number) {
  const target = duty === 'Death' ? games : duty === 'Captain' ? 4 : games * (duty === 'Finish' ? 12 : 20);
  const actual = duty === 'Death' ? wickets : duty === 'Captain' ? games : runs;
  const skill =
    duty === 'Death' ? 'death' : duty === 'Finish' ? 'pace' : duty === 'Open' ? 'powerplay' : undefined;
  return {
    skill,
    met: games >= 3 && actual >= target,
    note: games < 3 ? 'Needs three appearances' : actual >= target ? 'Target met' : 'Below target',
    target,
    actual,
  };
}

export function localScout(l: League, m: Member) {
  const level = (l.affiliate?.upgrades?.Scouting ?? 0) + Number(!!l.affiliate?.staff?.Scout);
  const error = Math.max(1, Math.round(8 / (1 + level * 0.7 + m.games / 4)));
  const estimate = Math.min(
    95,
    Math.round(
      56 +
        ((m.r + 17 * (m.w ?? 0) + 85) / (m.m + 6)) * 0.65 +
        Math.min(5, m.m * 0.32) +
        (roll(l.seed + m.id) - 0.5) * error,
    ),
  );
  return { low: estimate - error, high: Math.min(99, estimate + error), error };
}

export function rivalNetwork(l: League): League {
  const a = l.affiliate;
  if (!a || l.phase !== 'season') return l;
  const { completed } = seasonProgress(l.fixtures);
  if (![1, 6, 10].includes(completed) || l.fixtures.some((f) => f.result && f.round > completed)) return l;
  const players = { ...l.players },
    rivals = [...(a.rivals ?? [])];
  for (const n of partners(l)) {
    const squad = Object.values(players).filter((p) => p.contract?.teamId === n.id);
    const current = rivals.find((r) => r.team === n.id && r.year === l.season);
    if (current) {
      if (current.end === undefined && (completed >= 10 || squad.some((p) => p.injury))) {
        const p = players[current.id]!;
        players[p.id] = { ...p, onLoan: false };
        rivals[rivals.indexOf(current)] = { ...current, end: affiliateProgress(l) };
      }
      continue;
    }
    if (completed !== 1) continue;
    const roster = tour(n.index, l.seed, l.season, 0, a).roster;
    const p = squad
      .filter(
        (p) =>
          p.age <= 23 &&
          !p.injury &&
          !p.onLoan &&
          !p.seasons.some((s) => s.season === l.season && s.m) &&
          !roster.some((q) => q.name === p.name) &&
          !l.teams[n.id]!.lineup?.includes(p.id) &&
          !l.teams[n.id]!.subs?.includes(p.id),
      )
      .sort((x, y) => y.potential - x.potential)[0];
    if (
      !p ||
      !autoPick(
        squad.filter((q) => q !== p),
        l.rules,
        nextUserFixture(l)?.date ?? null,
      )
    )
      continue;
    players[p.id] = { ...p, onLoan: true };
    rivals.push({
      club: n.club,
      index: n.index,
      team: n.id,
      id: p.id,
      name: p.name,
      year: l.season,
      bat: p.bat,
      bowl: p.bowl,
      investment: Math.min(3, 1 + Math.floor(l.teams[n.id]!.purse / 300)),
    });
  }
  let result: League = { ...l, players, affiliate: { ...a, rivals } };
  if (completed === 6)
    for (const n of partners(l)) {
      const reg = registry(Object.values(result.players)),
        market = freeAgentMarket({ ...result, userTeam: n.id });
      const member = tour(n.index, l.seed, l.season, affiliateProgress(l), result.affiliate)
        .roster.filter((m) => m.club === n.club && m.games >= 2 && !m.id.startsWith('loan-'))
        .sort((x, y) => y.runs + 20 * y.wickets - x.runs - 20 * x.wickets)
        .find((m) => {
          const q = profile(m, l.season, l.seed, reg);
          return q && !result.players[q.id] && !market.quote(q).issue;
        });
      if (!member) continue;
      const q = profile(member, l.season, l.seed, reg)!,
        cost = market.quote(q).salary;
      const signed = signFreeAgent(
        { ...result, userTeam: n.id, players: { ...result.players, [q.id]: q } },
        q.id,
        cost,
      );
      signed.transactions.at(-1)!.note = 'Network · ' + n.club;
      result = { ...signed, userTeam: l.userTeam, inquiries: result.inquiries };
    }
  return result;
}

export const alumni = [
  'Rahul Dravid',
  'Zaheer Khan',
  'Anil Kumble',
  'Yuvraj Singh',
  'Harbhajan Singh',
  'Suresh Raina',
];
export function specialist(l: League, role: string, name: string) {
  const a = l.affiliate;
  if (
    !a ||
    a.owner !== l.userTeam ||
    accounts(l).cash < 45 ||
    !['Coach', 'Physio', 'Scout'].includes(role) ||
    a.staff?.[role] ||
    !alumni.includes(name) ||
    [...Object.values(a.staff ?? {}), ...Object.values(l.career.staff ?? {})].includes(name) ||
    l.hirings?.some((h) => h.name === name && h.until >= l.season)
  )
    throw new RuleError('Specialist unavailable');
  return { ...l, revision: l.revision + 1, affiliate: { ...a, staff: { ...a.staff, [role]: name } } };
}
export function treatment(l: League, id: string) {
  const a = l.affiliate,
    p = l.players[id];
  if (
    !a ||
    a.owner !== l.userTeam ||
    p?.contract?.teamId !== a.owner ||
    !p.injury ||
    p.injury.left < 2 ||
    !a.staff?.Physio ||
    !a.upgrades?.Medical ||
    accounts(l).cash < 25 ||
    a.rehab?.[id] === l.season
  )
    throw new RuleError('Treatment unavailable');
  return {
    ...l,
    revision: l.revision + 1,
    affiliate: { ...a, reserve: (a.reserve ?? 600) - 25, rehab: { ...a.rehab, [id]: l.season } },
    players: {
      ...l.players,
      [id]: {
        ...p,
        injury: { ...p.injury, left: Math.max(1, p.injury.left - Math.ceil(a.upgrades.Medical / 2)) },
      },
    },
  };
}

export function reportMonths(l: League) {
  const dates = l.fixtures.filter((f) => f.stage === 'league').map((f) => f.date);
  return [...new Set(dates.map((d) => d.slice(0, 7)))]
    .map((month) => {
      const games = l.fixtures.filter((f) => f.stage === 'league' && f.date.slice(0, 7) <= month);
      return { month, fraction: games.length / dates.length, ready: games.every((f) => f.result) };
    })
    .filter((x) => x.ready)
    .reverse();
}
