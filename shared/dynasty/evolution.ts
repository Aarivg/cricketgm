import { roll } from '../rng.ts';
import { capFor, type DynastyRules } from './rules.ts';
import type { League } from './types.ts';

type Change = NonNullable<DynastyRules['amendments']>[number];
export const changeDetails = ({ kind, after }: Change) => {
  switch (kind) {
    case 'powerplay':
      return `Set the powerplay to ${after} overs. The middle overs start in over ${after + 1}.`;
    case 'impact':
      return `Name up to ${after} Impact Player substitutes. Only one can enter the match.`;
    case 'squad':
      return `Raise the squad limit to ${after}. The overseas limit stays the same.`;
    case 'purse':
      return `Add ₹2.5 Cr to every team's annual purse. The new cap would be ₹${after / 100} Cr.`;
    case 'bonus':
      return after
        ? 'Award one bonus point for a league win by 50+ runs or with 24+ balls left. Rain-adjusted matches and Super Overs are excluded.'
        : 'End the bonus point for dominant wins.';
    case 'deadline':
      return after
        ? 'Close trades when either club has two league games left.'
        : 'Allow trades until either club finishes its last league game.';
    case 'tiebreak':
      return after
        ? 'Rank head-to-head wins above net run rate when teams are tied on points and wins.'
        : 'Restore net run rate ahead of head-to-head wins.';
  }
};
export const passed = (c: Change) => !c.vote || c.vote.yes > c.vote.total / 2;
export const resultLabel = (c: Change) =>
  c.vote
    ? `${passed(c) ? 'Passed' : 'Rejected'} ${c.vote.yes}–${c.vote.total - c.vote.yes} · Your club voted ${c.vote.mine ? 'yes' : 'no'}`
    : 'Adopted';

export function proposal(r: DynastyRules, seed: string, season: number) {
  if (!r.ipl || r.format || r.fixedRules || season < 2029 || season > r.finalSeason) return;
  const history = r.amendments ?? [];
  const key = seed + '|league-meeting|' + season;
  if (history.some((c) => c.season >= season) || roll(key) >= 0.4) return;
  const choices: Change[] = [];
  const add = (kind: Change['kind'], before: number, after: number) => {
    if (!history.some((c) => c.kind === kind && c.season >= season - 2))
      choices.push({ season, kind, before, after });
  };
  const power = r.match.phases[0]!.toOver;
  if (r.season.maxOvers === 20 && [5, 6].includes(power) && r.match.phases[1]!.fromOver === power + 1)
    add('powerplay', power, power === 6 ? 5 : 6);
  if ([4, 5].includes(r.lineup.subs)) add('impact', r.lineup.subs, r.lineup.subs === 5 ? 4 : 5);
  if (r.squad.max >= 25 && r.squad.max < 27) add('squad', r.squad.max, r.squad.max + 1);
  if (!r.policy) add('purse', capFor(r, season), capFor(r, season) + 250);
  if (r.season.maxOvers === 20) add('bonus', Number(!!r.bonusPoint), Number(!r.bonusPoint));
  add('deadline', Number(!!r.earlyDeadline), Number(!r.earlyDeadline));
  const order = r.season.tieBreakers;
  if (order.includes('headToHead') && order.includes('netRunRate')) {
    const h = order.indexOf('headToHead') < order.indexOf('netRunRate');
    add('tiebreak', Number(h), Number(!h));
  }
  return choices[Math.floor(roll(key + '|proposal') * choices.length)];
}

export function castVote(l: League, choice: boolean | null): League {
  if (l.phase !== 'recap' || !proposal(l.rules, l.seed, l.season + 1)) return l;
  return {
    ...l,
    revision: l.revision + 1,
    rules: {
      ...l.rules,
      ballot: choice === null ? undefined : { year: l.season + 1, team: l.userTeam, choice },
    },
  };
}

// Each current club votes once. Larger benches favour more slots, strong run rates
// favour margin-based rules, and cash-strapped clubs favour a higher salary cap.
function clubVote(l: League, team: string, c: Change) {
  const b = l.rules.ballot;
  if (b?.year === c.season && b.team === team) return b.choice;
  const roster = Object.values(l.players).filter((p) => p.contract?.teamId === team);
  const deep = roster.length >= l.rules.squad.max - 2;
  const row = l.history.at(-1)?.table.find((t) => t.teamId === team);
  const positive = (row?.nrr ?? 0) > 0;
  const support = {
    squad: deep,
    impact: deep === c.after > c.before,
    purse: l.teams[team]!.purse < 500,
    bonus: positive === !!c.after,
    tiebreak: positive !== !!c.after,
    deadline: deep === !!c.after,
    powerplay: roster.filter((p) => p.profile.skills.powerplay >= 75).length >= 4 === c.after > c.before,
  };
  return roll([l.seed, 'ballot', c.season, c.kind, team].join('|')) < (support[c.kind] ? 0.72 : 0.43);
}

export function evolveRules(l: League): DynastyRules {
  const r = l.rules;
  const c = proposal(r, l.seed, l.season + 1);
  if (!c) return r;
  const teams = Object.keys(l.teams);
  const voters = teams.filter((id) => clubVote(l, id, c));
  c.vote = { total: teams.length, yes: voters.length, mine: voters.includes(l.userTeam) };
  const rules = { ...r, ballot: undefined, amendments: [...(r.amendments ?? []), c] };
  if (!passed(c)) return rules;
  const { kind, after } = c;
  if (kind === 'impact') rules.lineup = { ...r.lineup, subs: after };
  if (kind === 'squad') rules.squad = { ...r.squad, max: after };
  if (kind === 'bonus') rules.bonusPoint = !!after;
  if (kind === 'deadline') rules.earlyDeadline = !!after;
  if (kind === 'tiebreak')
    rules.season = {
      ...r.season,
      tieBreakers: r.season.tieBreakers.map((k) =>
        k === 'netRunRate' ? 'headToHead' : k === 'headToHead' ? 'netRunRate' : k,
      ),
    };
  if (kind === 'powerplay')
    rules.match = {
      ...r.match,
      phases: r.match.phases.map((p, i) =>
        i === 0 ? { ...p, toOver: after } : i === 1 ? { ...p, fromOver: after + 1 } : p,
      ),
    };
  return rules;
}
