import { roll } from '../rng.ts';
import { capFor, type DynastyRules } from './rules.ts';

type Change = NonNullable<DynastyRules['amendments']>[number];
export const changeDetails = (change: Change) => {
  const { before, after } = change;
  switch (change.kind) {
    case 'powerplay':
      return `Powerplay length changes from ${before} to ${after} overs. The middle overs now start in over ${after + 1}.`;
    case 'impact':
      return `Teams can name ${after} Impact Player substitutes instead of ${before}. Only one can enter the match.`;
    case 'squad':
      return `The squad limit rises from ${before} to ${after}. The overseas limit stays the same.`;
    case 'purse':
      return `Each team gets an extra ₹2.5 Cr from this year onward. This season’s cap rises from ₹${before / 100} Cr to ₹${after / 100} Cr.`;
  }
};

export function evolveRules(r: DynastyRules, seed: string, season: number): DynastyRules {
  if (!r.ipl || r.format || r.fixedRules || season < 2029 || season > r.finalSeason) return r;
  const history = r.amendments ?? [];
  const key = seed + '|league-meeting|' + season;
  if (history.some((c) => c.season >= season) || roll(key) >= 0.4) return r;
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
  const change = choices[Math.floor(roll(key + '|proposal') * choices.length)];
  if (!change) return r;
  const rules = { ...r, amendments: [...history, change] };
  const { kind, after } = change;
  if (kind === 'impact') rules.lineup = { ...r.lineup, subs: after };
  if (kind === 'squad') rules.squad = { ...r.squad, max: after };
  if (kind === 'powerplay')
    rules.match = {
      ...r.match,
      phases: r.match.phases.map((p, i) =>
        i === 0 ? { ...p, toOver: after } : i === 1 ? { ...p, fromOver: after + 1 } : p,
      ),
    };
  return rules;
}
