import { RuleError, teamIds } from './league.ts';
import { autoPick, isAvailable, overall } from './lineup.ts';
import { preseason } from './preview.ts';
import { seededOrder } from './season.ts';
import type { League, DPlayer } from './types.ts';

export const draftTag = 'Fantasy draft · pick ';
export function draftRestriction(l: League) {
  if (l.transactions.some((t) => t.season === l.season && t.note?.startsWith(draftTag)))
    return 'Fantasy draft completed for this season.';
  if (l.phase !== 'season' || !l.fixtures.length || l.fixtures.some((f) => f.result))
    return 'Open the fantasy draft after the auction and before the first league match.';
  if (
    Object.values(l.players).some((p) => p.contract && (p.onLoan || p.retired !== null || p.origin === 'prospect'))
  )
    return 'All contracted players must be active and back from loans.';
  return '';
}
type Selection = { team: string; round: number; player: DPlayer; salary: number };
export function fantasyBoard(l: League, choices: string[], finish = false) {
  const issue = draftRestriction(l);
  if (issue) throw new RuleError(issue);
  const order = seededOrder(teamIds(l), l.seed + '|fantasy|' + l.season);
  const pool = Object.values(l.players)
    .filter((p) => p.contract)
    .sort((a, b) => overall(b) - overall(a) || a.age - b.age || a.id.localeCompare(b.id));
  // Matching slots guarantee that even the final club can fill a legal opening XI.
  const slot = (p: DPlayer) => [p.role, p.overseas, isAvailable(p, l.fixtures[0]!.date)].join('|');
  const slots = new Map(
    order.map((team) => [
      team,
      pool.filter((p) => p.contract!.teamId === team).sort((a, b) => b.contract!.salary - a.contract!.salary),
    ]),
  );
  if (pool.some((p) => !slots.has(p.contract!.teamId))) throw new RuleError('Unknown franchise.');
  const salaries = new Map([...slots].map(([team, players]) => [team, players.map((p) => p.contract!.salary)]));
  const picks: Selection[] = [];
  let cursor = 0;
  for (let round = 1; pool.length; round++) {
    for (const team of round % 2 ? order : [...order].reverse()) {
      const remaining = slots.get(team)!;
      if (!remaining.length) continue;
      const allowed = new Set(remaining.map(slot));
      const available = pool.filter((p) => allowed.has(slot(p)));
      if (team === l.userTeam && cursor === choices.length && !finish)
        return { order, picks, available, round, salary: salaries.get(team)![round - 1]! };
      const requested = team === l.userTeam && cursor < choices.length ? choices[cursor++] : undefined;
      const player = requested === undefined ? available[0] : available.find((p) => p.id === requested);
      if (!player) throw new RuleError('That player is unavailable. Restart the fantasy draft.');
      // Salary follows the pick number, independent of the position chosen.
      const salary = salaries.get(team)![round - 1]!;
      const index = remaining.findIndex((p) => slot(p) === slot(player));
      remaining.splice(index, 1);
      pool.splice(pool.indexOf(player), 1);
      picks.push({ team, player, round, salary });
    }
  }
  if (cursor !== choices.length) throw new RuleError('Too many fantasy selections.');
  return { order, picks, available: [], round: 0, salary: 0 };
}
export function commitFantasy(l: League, choices: string[]) {
  const { picks, available } = fantasyBoard(l, choices);
  if (available.length) throw new RuleError('Complete the draft before applying rosters.');
  const players = { ...l.players },
    teams = { ...l.teams },
    transactions = [...l.transactions];
  picks.forEach(({ team, player, salary }, i) => {
    players[player.id] = {
      ...player,
      promise: undefined,
      contract: { teamId: team, salary, since: l.season, until: l.season, via: 'draft' },
    };
    transactions.push({
      season: l.season,
      type: 'drafted',
      playerId: player.id,
      teamId: team,
      amount: salary,
      note: draftTag + (i + 1),
    });
  });
  for (const id of teamIds(l)) {
    if (
      !autoPick(
        Object.values(players).filter((p) => p.contract?.teamId === id),
        l.rules,
        l.fixtures[0]!.date,
      )
    )
      throw new RuleError(id + ' cannot field an XI.');
    teams[id] = { ...teams[id]!, lineup: null, subs: null };
  }
  const next: League = {
    ...l,
    revision: l.revision + 1,
    teams,
    players,
    transactions,
    skipper: undefined,
    overs: undefined,
    protectedPlayers: [],
    savedTrades: [],
    inquiries: l.inquiries?.map((q) => (q.status === 'pending' ? { ...q, status: 'withdrawn' as const } : q)),
    career: { ...l.career, tradeBlock: [], agreements: {}, offers: {} },
  };
  return { ...next, previews: [...(l.previews ?? []).filter((p) => p.season !== l.season), preseason(next)] };
}
