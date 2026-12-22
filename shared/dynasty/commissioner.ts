import type { League } from './types.ts';
import { RuleError } from './league.ts';
import { newCareer } from './career.ts';
import { openSave } from './save.ts';
function validated(l: League): League {
  const check = openSave({ ...l, revision: l.revision + 1 });
  if (!check.ok || l.phase !== 'season') throw new RuleError(check.ok ? 'Season required' : check.message);
  return check.league;
}
export function editPlayer(l: League, id: string, fields: Record<string, number>) {
  const p = l.players[id];
  if (!p || p.origin === 'prospect') throw new RuleError('Choose a real player.');
  const { age, bat, bowl, potential, salary, until } = fields;
  if (
    !age ||
    age < 15 ||
    age > 55 ||
    !bat ||
    bat < 1 ||
    bowl === undefined ||
    bowl < 0 ||
    !potential ||
    potential > 95 ||
    potential < 1
  )
    throw new RuleError('Use ages 15–55 and ratings up to 95.');
  if (p.contract && (!salary || salary < 1 || !until || until < l.season || until > l.rules.finalSeason))
    throw new RuleError('Check contract length and salary.');
  const teams = { ...l.teams },
    club = p.contract?.teamId;
  if (club) teams[club] = { ...teams[club]!, purse: teams[club]!.purse + p.contract!.salary - salary! };
  const contract = p.contract ? { ...p.contract, salary: salary!, until: until! } : null;
  const talent = {
    bat: bat === p.bat ? p.profile.talent.bat : bat,
    bowl: bowl === p.bowl ? p.profile.talent.bowl : bowl,
  };
  return validated({
    ...l,
    teams,
    players: {
      ...l.players,
      [id]: {
        ...p,
        age,
        bat,
        bowl,
        potential,
        profile: { ...p.profile, talent },
        contract,
        retired: fields.return ? null : p.retired,
      },
    },
  });
}
export function editRules(l: League, budget: number, growth: number, risk: number) {
  return validated({
    ...l,
    career: { ...l.career, budget },
    rules: {
      ...l.rules,
      purse: { ...l.rules.purse, growthPerSeasonLakh: growth },
      injuries: { ...l.rules.injuries, perMatch: risk / 100 },
    },
  });
}
export function switchClub(l: League, team: string) {
  if (!l.teams[team] || l.fixtures.some((f) => f.result) || l.trades?.some((t) => t.season === l.season))
    throw new RuleError('Switch before any games or trades.');
  const { budget, academy, fans } = l.career;
  const clubs = { ...l.career.clubs, [l.userTeam]: { budget, academy, fans } };
  return validated({
    ...l,
    userTeam: team,
    career: { ...newCareer(), ...clubs[team], clubs },
    history: l.history.map((h) => ({ ...h, user: { ...h.user, team: h.user.team ?? l.userTeam } })),
    inquiries: [],
    savedTrades: [],
  });
}

export function tiers(l: League, upper: string[], rounds: number) {
  if (
    l.phase !== 'offseason' ||
    l.rules.format ||
    ![1, 2, 3].includes(rounds) ||
    upper.some((id) => !l.teams[id]) ||
    new Set(upper).size !== upper.length ||
    (upper.length &&
      (upper.length < (l.rules.policy?.spots ?? 6) || Object.keys(l.teams).length - upper.length < 2))
  )
    throw new RuleError('Leave at least two clubs below and enough playoff teams above.');
  return { ...l, revision: l.revision + 1, rules: { ...l.rules, tiers: { upper, rounds } } };
}
