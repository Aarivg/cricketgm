import { isMoney } from '../money.ts';
import { RuleError, purseEffect } from './league.ts';
import { academyPrice, agentTerms, scoutPrice, windowPlayers } from './career.ts';
import { nextMegaAfter } from './rules.ts';
import type { Career, League, DPlayer, Transaction } from './types.ts';

function update(l: League, changes: Partial<Career>, cost = 0): League {
  if (l.career.budget < cost) throw new RuleError('The club budget cannot cover this expense.');
  return { ...l, revision: l.revision + 1,
    career: { ...l.career, ...changes, spent: l.career.spent + cost, budget: l.career.budget - cost } };
}

export function upgradeAcademy(l: League): League {
  const level = l.career.academy;
  if (l.phase !== 'season' || level >= 3) throw new RuleError('Academy upgrades are closed.');
  return update(l, { academy: level + 1 }, academyPrice(level));
}

export function scout(l: League, id: string): League {
  if (!l.players[id] || l.players[id]!.retired || l.phase === 'recap' || l.career.scouts.includes(id)) throw new RuleError('Scouting unavailable.');
  return update(l, { scouts: [...l.career.scouts, id] }, scoutPrice);
}

export function chooseToss(l: League, toss: Career['toss']): League {
  return update(l, { toss });
}

export function offerContract(l: League, id: string, salary: number): League {
  const p = windowPlayers(l).find(q => q.id === id);
  if (!p || !isMoney(salary) || !salary) throw new RuleError('Choose an available player and enter a positive salary.');
  const { prior, floor, fee } = agentTerms(l, p);
  if (salary <= prior) throw new RuleError('The agent wants a higher offer.');
  if (salary < floor) return update(l, { offers: { ...l.career.offers, [id]: salary } });
  const from = p.contract?.teamId;
  const until = Math.min(l.season + 1, nextMegaAfter(l.rules, l.season) - 1, l.rules.finalSeason);
  const signed: DPlayer = { ...p, contract: { teamId: l.userTeam, salary, since: l.season, until, via: from ? 'transfer' : 'renewal' } };
  const players = { ...l.players, [id]: signed };
  const squad = Object.values(players).filter(q => q.contract?.teamId === l.userTeam);
  if (squad.length > l.rules.squad.max) throw new RuleError('Your squad is full.');
  if (squad.filter(q => q.overseas).length > l.rules.squad.maxOverseas) throw new RuleError('All overseas places are filled.');
  const effect = purseEffect({ ...l, players }, l.userTeam, l.decisions);
  if (effect.problems.length) throw new RuleError(effect.problems.join(' '));
  const move: Transaction = { playerId: id, type: from ? 'transferred' : 'renewed', teamId: l.userTeam, season: l.season, amount: salary,
    note: from ? `From ${from} for a fee of ₹${fee} lakh` : 'Agreed with agent' };
  return { ...update(l, {}, fee), players, transactions: [...l.transactions, move] };
}

export function setMatchLimit(l: League, id: string, limit: number): League {
  const plan = l.auction, rights = plan?.setup.rights;
  const option = rights?.options[id];
  if (!plan || !rights || !option || option.teamId !== l.userTeam || !isMoney(limit) || limit > l.teams[l.userTeam]!.purse) {
    throw new RuleError('Choose an eligible player and a limit within your purse.');
  }
  const options = { ...rights.options, [id]: { ...option, limit } };
  return { ...l, revision: l.revision + 1, auction: { ...plan, setup: { ...plan.setup, rights: { ...rights, options } } } };
}
