import { roll } from '../rng.ts';
import { YOUTH, startingRating } from './youth.ts';
import { tour, tours, pastTour } from './tours.ts';
import { affiliateProgress } from './affiliate.ts';
import { worldIntake } from './worldPlayers.ts';
import { RuleError } from './league.ts';
import { nextMegaAfter } from './rules.ts';
import { reviewTrade } from './trades.ts';
import type { League, DPlayer } from './types.ts';
import circuits from '../../data/circuits.json' with { type: 'json' };

const clean = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
const circuitNames = new Set(circuits.flatMap((c) => c.players.map((p) => clean(p.name))));
const fee = 30;

// Draw actual youth internationals from the existing intake, keeping their canonical IPL IDs.
export function enroll(l: League): League {
  const a = l.affiliate;
  if (!a) return l;
  const taken = new Set(Object.values(l.players).map((p) => clean(p.name)));
  const academy = (a.academy ?? []).filter(
    (s) =>
      !l.players[s.id] &&
      YOUTH.some((p) => p.id === s.id && l.season - p.born < 25 && !taken.has(clean(p.name))),
  );
  const rank = (id: string) => roll(l.seed + a.club + id);
  const candidates = YOUTH.filter(
    (p) =>
      l.season - p.born < 25 &&
      l.season - p.born >= 18 &&
      !taken.has(clean(p.name)) &&
      !circuitNames.has(clean(p.name)) &&
      !academy.some((s) => s.id === p.id),
  ).sort((x, y) => rank(x.id) - rank(y.id));
  // Prefer one of each role and keep domestic options for IPL teams at the overseas limit.
  while (academy.length < 5 && candidates.length) {
    const current = YOUTH.filter(p => academy.some(s => s.id === p.id));
    const priority = (p: typeof YOUTH[number]) =>
      Number(!current.some(q => q.role === p.role)) * 2 +
      Number(!p.overseas && current.filter(q => !q.overseas).length < 2);
    candidates.sort((x,y) => priority(y) - priority(x) || rank(x.id) - rank(y.id));
    const p = candidates.shift()!;
    academy.push({ id: p.id, year: l.season, start: affiliateProgress(l) });
  }
  return { ...l, affiliate: { ...a, academy } };
}

export function academyBoard(l: League) {
  const a = l.affiliate;
  if (!a?.academy?.length) return [];
  const squad = Object.values(l.players).filter((p) => p.contract?.teamId === a.owner);
  const current = tour(a.index, l.seed, l.season, affiliateProgress(l), a);
  const history = l.history
    .filter((h) => h.season >= a.joined && h.season < l.season && h.circuits?.[a.index])
    .map((h) => ({ year: h.season, roster: pastTour(l, h.season, a.index).roster }));
  const queue = l.phase !== 'season' && l.phase !== 'playoffs';
  return a.academy
    .flatMap((slot) => {
      const source = YOUTH.find((p) => p.id === slot.id);
      const member = current.roster.find((p) => p.id === slot.id);
      if (!source || !member || l.players[slot.id]) return [];
      const { id, name, role, country, born } = source;
      const base = startingRating(l.seed,id);
      const potential = 82 + Math.floor(roll(l.seed + id + 'ceiling') * 13);
      const circuitHistory: NonNullable<DPlayer['circuitHistory']> = {};
      let growth = (slot.level ?? base) - base;
      for (const { year, roster } of [...history, { year: l.season, roster: current.roster }]) {
        const m = roster.find((p) => p.id === id);
        if (!m?.games || year < slot.year) continue;
        circuitHistory[year] = [
          {
            event: tours[a.index]!,
            games: m.games,
            runs: m.runs,
            wickets: m.wickets,
            rate: Math.round((100 * m.runs) / Math.max(1, m.balls)),
            economy: +((6 * m.against) / Math.max(1, m.delivered)).toFixed(2),
          },
        ];
        if (year !== l.season) continue;
        const performance = (m.runs + 18 * m.wickets) / m.games;
        growth += Math.min(7, Math.floor(Math.min(10, m.games) * (0.4 + Math.min(0.35, performance / 90))));
      }
      const ovr = Math.min(potential, base + growth);
      const player = worldIntake(l.season, [], l.seed, [
        {
          id,
          name,
          role,
          country,
          born,
          entry: l.season,
          ovr,
          source: 'u19',
          style: role === 'AR' ? 'pace' : undefined,
        },
      ])[0]!;
      const p = { ...player, potential, circuitHistory, domestic: circuitHistory[l.season], basePrice: fee };
      const issue =
        a.owner !== l.userTeam
          ? 'Different owner'
          : l.phase === 'recap' && (p.age >= 24 || l.season === l.rules.finalSeason)
            ? 'Graduated'
            : queue
              ? ''
              : squad.length >= l.rules.squad.max
                ? 'Squad full'
                : p.overseas && squad.filter((x) => x.overseas).length >= l.rules.squad.maxOverseas
                  ? 'Overseas limit'
                  : l.teams[a.owner]!.purse < fee
                    ? 'Over budget'
                    : '';
      return [{ p, member, ovr, growth: ovr - base, issue, queue, queued: !!slot.queued, salary: fee }];
    })
    .sort((x, y) => y.ovr - x.ovr || y.p.potential - x.p.potential);
}

export function callUp(l: League, id: string, expected: number): League {
  const row = academyBoard(l).find((r) => r.p.id === id);
  if (!row || row.issue || expected !== fee) throw new RuleError(row?.issue || 'Check academy availability.');
  const a = l.affiliate!;
  if (row.queue)
    return {
      ...l,
      revision: l.revision + 1,
      affiliate: { ...a, academy: a.academy!.map((s) => (s.id === id ? { ...s, queued: !s.queued } : s)) },
    };
  const { p } = row;
  const { season, userTeam: teamId } = l;
  const team = l.teams[teamId]!;
  const until = Math.min(season + 1, nextMegaAfter(l.rules, season) - 1, l.rules.finalSeason);
  const signed: League = {
    ...l,
    revision: l.revision + 1,
    players: {
      ...l.players,
      [id]: { ...p, contract: { teamId, since: season, until, salary: fee, via: 'free-agent' } },
    },
    teams: { ...l.teams, [teamId]: { ...team, purse: team.purse - fee } },
    affiliate: {
      ...a,
      moves: [
        ...a.moves,
        {
          season,
          id,
          name: p.name,
          source: id,
          kind: 'promotion',
          bat: p.bat,
          bowl: p.bowl,
          start: affiliateProgress(l),
        },
      ],
    },
    transactions: [
      ...l.transactions,
      { season, teamId, type: 'signed', playerId: id, amount: fee, note: a.club + ' academy' },
    ],
  };
  signed.inquiries = signed.inquiries?.map((q) =>
    q.status === 'pending' && reviewTrade(signed, q).issue ? { ...q, status: 'withdrawn' } : q,
  );
  return signed;
}

export function processCallUps(l: League) {
  if (l.affiliate?.owner !== l.userTeam) return l;
  for (const slot of l.affiliate.academy ?? []) {
    if (!slot.queued) continue;
    const row = academyBoard(l).find((r) => r.p.id === slot.id);
    if (row && !row.issue) l = callUp(l, slot.id, fee);
    else
      l = {
        ...l,
        notes: [
          ...l.notes,
          {
            teamId: l.userTeam,
            text:
              'Academy promotion blocked · ' +
              (row?.p.name ?? slot.id) +
              ' · ' +
              (row?.issue ?? 'Unavailable'),
          },
        ],
      };
  }
  return {
    ...l,
    affiliate: { ...l.affiliate!, academy: l.affiliate!.academy?.map((s) => ({ ...s, queued: false })) },
  };
}
