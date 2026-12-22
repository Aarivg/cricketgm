import type { League } from './types.ts';
import { clubLines } from './clubStats.ts';
import { RuleError } from './league.ts';
export function jersey(l: League, id: string, number: number, retire = false) {
  const team = l.userTeam,
    p = l.players[id],
    list = l.jerseys?.[team] ?? {};
  if (
    !p ||
    list[id]?.retired ||
    number < 1 ||
    number > 99 ||
    !Number.isInteger(number) ||
    Object.entries(list).some(
      ([key, v]) => key !== id && v.number === number && (v.retired || l.players[key]?.contract?.teamId === team),
    )
  )
    throw new RuleError('Number unavailable');
  const points = p.seasons
    .flatMap(clubLines)
    .filter((x) => x.teamId === team)
    .reduce((sum, x) => sum + x.runs + 22 * x.wkts, 0);
  if (retire ? !p.retired || points < 3000 : p.contract?.teamId !== team)
    throw new RuleError('Only active squad players or retired legends qualify');
  return {
    ...l,
    revision: l.revision + 1,
    jerseys: { ...l.jerseys, [team]: { ...list, [id]: { number, retired: retire ? l.season : undefined } } },
  };
}
