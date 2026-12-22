import type { League } from './types.ts';
import { RuleError, nextUserFixture, projectedXI } from './league.ts';
import { squadOf } from './owners.ts';
import { overall } from './lineup.ts';
import { hire, scout } from './management.ts';
import { candidates } from './staff.ts';
import { commercialDeal } from './business.ts';
import { loan, recall, treatment, specialist, alumni, accounts, invest } from './affiliate.ts';
import { seasonProgress } from './season.ts';
import { attributes } from './development.ts';
import { eligibleNation, selectNation } from './international.ts';

export const duties = {
  lineup: ['Playing XI', 'Pick a fit side for the pitch and opponent.'],
  captain: ['Captain & toss', 'Choose the best available leader and adapt the field.'],
  bowling: ['Bowling', 'Allocate overs using matchups, quotas and pressure.'],
  training: ['Training', 'Set individual focuses at the start of each season.'],
  staff: ['Coaching staff', 'Recruit a head coach for one year, up to ₹120L.'],
  scouting: ['Scouting', 'Scout one young target, preferring your watch list. Costs ₹25L.'],
  sponsor: ['Sponsorship', 'Agree a guaranteed fee and win bonus before the opener.'],
  stadium: [
    'Stadium',
    'Set ticket prices and add seats after a profitable, high-demand year. Expansion costs ₹400L.',
  ],
  affiliate: [
    'Affiliate loans',
    'Place one unused young player and recall for injury cover. Ownership and IPL promotions stay with you.',
  ],
  academy: ['Affiliate staff', 'Hire a specialist (₹45L annually) or improve medicine (₹100L) once per year.'],
  recovery: [
    'Treatment',
    'Treat eligible long injuries at ₹25L from affiliate funds. Natural recovery always continues.',
  ],
  national: ['National selection', 'Let national selectors choose squads and captains.'],
} as const;
export type Duty = keyof typeof duties;
export const dutyKeys = Object.keys(duties) as Duty[];
export const delegated = (l: League, k: Duty) => !!l.office && !l.office.manual.includes(k);
export function configure(l: League, manual: string[]): League {
  const previous = l.office ?? { manual: dutyKeys };
  const enabled = (k: Duty) => previous.manual.includes(k) && !manual.includes(k);
  const team = l.teams[l.userTeam]!;
  return {
    ...l,
    revision: l.revision + 1,
    office: { ...previous, manual: dutyKeys.filter((k) => manual.includes(k)) },
    ...(enabled('lineup') ? { teams: { ...l.teams, [l.userTeam]: { ...team, lineup: null, subs: null } } } : {}),
    ...(enabled('captain') ? { skipper: undefined, career: { ...l.career, toss: 'auto' } } : {}),
    ...(enabled('bowling') ? { overs: undefined } : {}),
    ...(enabled('national') ? { national: undefined } : {}),
  };
}
export function takeOver(l: League, k: Duty) {
  return delegated(l, k) ? configure(l, [...l.office!.manual, k]) : l;
}
export function manage(source: League): League {
  if (!source.office || source.phase !== 'season') return source;
  let l = source;
  const me = l.userTeam,
    year = l.season;
  const { completed } = seasonProgress(l.fixtures);
  const first = !l.fixtures.some((f) => f.result);
  const same = source.office.year === year;
  const done = new Set(same ? source.office.done : []);
  const log = same ? [...(source.office.log ?? [])] : [];
  const run = (key: Duty, fn: () => [League, string] | undefined, token: string = key) => {
    if (!delegated(l, key) || done.has(token)) return;
    try {
      const r = fn();
      if (!r) return;
      l = r[0];
      done.add(token);
      log.unshift(r[1]);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
    }
  };
  const squad = () => squadOf(l, me);
  const reserve = () => l.career.budget >= 250;
  if (first) {
    run('sponsor', () => [
      commercialDeal(l, Math.floor(70 + 3 * l.career.fans), 15),
      'Signed a sponsor with ₹15L per win',
    ]);
    run('stadium', () => {
      const expansion =
        l.career.fans >= 80 &&
        l.career.budget >= 1000 &&
        (l.history.at(-1)?.board?.profit ?? 0) > 400 &&
        (l.business?.[me]?.capacity ?? 25000) < 60000;
      const ticket = l.ticket ?? (l.career.fans >= 70 ? 1000 : 800);
      return [
        { ...(expansion ? commercialDeal(l, 0, 0) : l), ticket },
        'Tickets ₹' + ticket + (expansion ? ' · added 5,000 seats' : ''),
      ];
    });
    run('staff', () => {
      if (!reserve() || l.career.staff?.['Head coach']) return;
      const candidate = candidates(l, 'Head coach')
        .filter(
          (q) =>
            !Object.values(l.career.staff ?? {}).includes(q.name) &&
            !Object.values(l.affiliate?.staff ?? {}).includes(q.name),
        )
        .sort((a, b) => b.level - a.level || a.cost - b.cost)[0];
      if (!candidate) return;
      const n = hire(l, 'Head coach', candidate.name, 1);
      if (l.career.budget - n.career.budget <= 120) return [n, 'Hired ' + candidate.name + ' as head coach'];
    });
  }
  run('training', () => {
    const players = { ...l.players };
    for (const p of squad()) {
      const focus =
        p.age >= 33 || p.profile.injuries.length >= 2
          ? 'Fitness'
          : p.age < 24
            ? 'Weakness'
            : p.role === 'AR'
              ? 'Balanced'
              : p.role === 'BAT' || p.role === 'WK'
                ? 'Batting'
                : 'Bowling';
      players[p.id] = { ...p, training: { fitness: 0, fielding: 0, ...p.training, focus } };
    }
    return [{ ...l, players }, 'Updated individual training plans'];
  });
  run('scouting', () => {
    if (!reserve()) return;
    const targets = Object.values(l.players).filter(
      (p) =>
        !p.retired && !p.contract && p.age <= 25 && !l.career.scouts.includes(p.id) && p.origin !== 'prospect',
    );
    const score = (p: (typeof targets)[number]) => overall(p) + Number(l.shortlist?.includes(p.id)) * 100;
    const p = targets.sort((a, b) => score(b) - score(a))[0];
    if (p) return [scout(l, p.id), 'Scouted ' + p.name];
  });
  if (l.affiliate?.owner === me) {
    run('academy', () => {
      if (accounts(l).cash < 150) return;
      if (!l.affiliate!.upgrades?.Medical && l.career.budget >= 500)
        return [invest(l, 'Medical'), 'Improved affiliate medicine'];
      const role = ['Physio', 'Coach', 'Scout'].find((k) => !l.affiliate!.staff?.[k]);
      if (role)
        for (const name of alumni) {
          if (Object.values(l.players).some((p) => p.name === name && !p.retired)) continue;
          try {
            return [specialist(l, role, name), 'Affiliate ' + role + ' · ' + name];
          } catch (e) {
            if (!(e instanceof RuleError)) throw e;
          }
        }
    });
    if (delegated(l, 'affiliate')) {
      const players = squad();
      const injuries = players.filter((p) => p.injury && !p.onLoan);
      if (injuries.length) {
        const q = players.find((p) => p.onLoan && injuries.some((hurt) => p.role === hurt.role));
        if (q)
          run('affiliate', () => [recall(l, q.id), 'Recalled ' + q.name + ' for injury cover'], 'recall' + q.id);
      } else if (completed <= 2 && !players.some((p) => p.onLoan)) {
        run('affiliate', () => {
          const plan = loanPlan(l);
          if (plan) return [plan.next, 'Sent ' + plan.player.name + ' on loan'];
        });
      }
    }
    if (delegated(l, 'recovery'))
      for (const p of squad())
        if ((p.injury?.left ?? 0) >= 3)
          run('recovery', () => [treatment(l, p.id), 'Started rehab for ' + p.name], 'rehab' + p.id);
  }
  if (!delegated(l, 'national') && l.national && l.national.year !== year) {
    const pool = eligibleNation(l, l.national.country);
    const ids = l.national.ids.filter((id) => pool.some((p) => p.id === id));
    l = selectNation(l, l.national.country, ids, ids.includes(l.national.captain) ? l.national.captain : '');
  }
  return {
    ...l,
    office: {
      ...source.office,
      year,
      done: [...done],
      log: log.slice(0, 30),
      read: same ? source.office.read : [],
    },
  };
}
export function autoCaptain(l: League, ids: string[]) {
  const id = [...ids].sort(
    (a, b) => attributes(l.players[b]!).leadership - attributes(l.players[a]!).leadership,
  )[0];
  return id ? { id, style: 'Adaptive' } : undefined;
}

// The dashboard and the assistant use the same checks. Trial loans are immutable.
export function loanPlan(l: League) {
  const me = l.userTeam,
    date = nextUserFixture(l)?.date;
  if (!date || l.phase !== 'season' || l.affiliate?.owner !== me) return;
  const players = squadOf(l, me);
  const team = l.teams[me]!;
  const protect = new Set([
    ...projectedXI(l, me, date, players).ids,
    ...(team.lineup ?? []),
    ...(team.subs ?? []),
    l.skipper?.id,
    ...(l.protectedPlayers ?? []),
    ...(l.inquiries ?? []).filter((q) => q.status === 'pending').flatMap((q) => q.give),
  ]);
  const options = players
    .filter(
      (p) =>
        p.age <= 23 &&
        !p.onLoan &&
        !p.injury &&
        !protect.has(p.id) &&
        !p.seasons.some((s) => s.season === l.season && s.m),
    )
    .sort((a, b) => b.potential - a.potential || a.age - b.age);
  for (const player of options) {
    try {
      return { player, next: loan(l, player.id, player.bowl > player.bat ? 'Death' : 'Open') };
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
    }
  }
}
export function setLoanHelp(l: League, enabled: boolean) {
  const manual = (l.office?.manual ?? dutyKeys).filter((key) => key !== 'affiliate');
  return configure(l, enabled ? manual : [...manual, 'affiliate']);
}
