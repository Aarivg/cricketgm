import { isMoney } from '../money.ts';
import { RuleError, purseEffect } from './league.ts';
import { academyPrice, agentTerms, scoutPrice, windowPlayers, tradeList } from './career.ts';
import { ratingValue, squadOf } from './owners.ts';
import { overall } from './lineup.ts';
import { isMegaSeason, nextMegaAfter, rulesProblems } from './rules.ts';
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

export function retainOffer(l:League, id:string, salary:number) {
  const p = l.players[id];
  if (l.phase !== 'offseason' || !isMegaSeason(l.rules,l.season) || !l.decisions.retain.includes(id) ||
      !p || p.contract?.teamId !== l.userTeam || !isMoney(salary) || !salary) throw new RuleError('Choose a retained player and a valid salary.');
  const {prior,floor} = agentTerms(l,p);
  if (salary <= prior) throw new RuleError('The agent wants a higher offer.');
  if (salary < floor) return update(l,{offers:{ ...l.career.offers,[id]:salary }});
  const revised = update(l,{agreements:{ ...l.career.agreements,[id]:salary }});
  const e = purseEffect(revised,l.userTeam,l.decisions);
  if (e.problems.length) throw new RuleError(e.problems.join(' '));
  return revised;
}

export function sellerPrice(l:League,p:DPlayer,outgoing:string[]) {
  const fee = agentTerms(l,p).fee;
  const discount = outgoing.reduce((n,id) => n + Math.floor(ratingValue(overall(l.players[id]!))*.25),0);
  return Math.max(0,fee-discount);
}
export function offerContract(l: League, id: string, salary: number, outgoing:string[]=[], cash?:number): League {
  const p = windowPlayers(l).find(q => q.id === id);
  if (!p || !isMoney(salary) || !salary) throw new RuleError('Choose an available player and enter a positive salary.');
  const { prior, floor } = agentTerms(l, p);
  const eligible = tradeList(l,l.userTeam);
  if (outgoing.length > 2 || new Set(outgoing).size !== outgoing.length || outgoing.some(x => !eligible.some(q=>q.id === x) || l.decisions.release.includes(x))) throw new RuleError('Only consenting squad players can move. Clear release decisions first.');
  const minimum = sellerPrice(l,p,outgoing), fee = cash ?? minimum;
  if (!isMoney(fee) || (!p.contract && (outgoing.length || fee))) throw new RuleError('Invalid cash or swap terms.');
  if (fee < minimum) throw new RuleError(p.contract!.teamId + ' counter at ₹' + minimum + ' lakh. Add cash or another player.');
  if (salary <= prior) throw new RuleError('The agent wants a higher offer.');
  if (salary < floor) return update(l, { offers: { ...l.career.offers, [id]: salary } });
  const from = p.contract?.teamId;
  const until = Math.min(l.season + 1, nextMegaAfter(l.rules, l.season) - 1, l.rules.finalSeason);
  const signed: DPlayer = { ...p, contract: { teamId: l.userTeam, salary, since: l.season, until, via: from ? 'transfer' : 'renewal' } };
  const players = { ...l.players, [id]: signed };
  const swaps:Transaction[] = [];
  if (from) {
    for (const x of outgoing) {
      const q = players[x]!, salary = q.contract!.salary;
      players[x] = { ...q,contract:{ ...q.contract!, teamId:from,since:l.season,via:'transfer' } };
      swaps.push({season:l.season,type:'transferred',teamId:from,playerId:x,amount:salary,note:'Swap from '+l.userTeam});
    }
    const seller = { ...l,players };
    if (squadOf(seller,from).length > l.rules.squad.max || purseEffect(seller,from,{release:[],retain:[]}).problems.length)
      throw new RuleError(from+' cannot fit the proposed package under squad and salary limits.');
  }
  const squad = Object.values(players).filter(q => q.contract?.teamId === l.userTeam);
  if (squad.length > l.rules.squad.max) throw new RuleError('Your squad is full.');
  if (squad.filter(q => q.overseas).length > l.rules.squad.maxOverseas) throw new RuleError('All overseas places are filled.');
  const effect = purseEffect({ ...l, players }, l.userTeam, l.decisions);
  if (effect.problems.length) throw new RuleError(effect.problems.join(' '));
  const move: Transaction = { playerId: id, type: from ? 'transferred' : 'renewed', teamId: l.userTeam, season: l.season, amount: salary,
    note: from ? `From ${from} for a fee of ₹${fee} lakh` : 'Agreed with agent' };
  return { ...update(l, {}, fee), players, transactions: [...l.transactions, ...swaps, move] };
}

export function adoptIplFormat(l:League) {
  if (l.phase !== 'offseason' || l.rules.ipl) throw new RuleError('Auction rules can change only before locking squads.');
  const rules = { ...l.rules, ipl:true, retention:{ ...l.rules.retention,maxPlayers:6,costsLakh:[1800,1400,1100,1800,1400,400] } };
  const problems = rulesProblems(rules);
  if (problems.length) throw new RuleError(problems.join(' '));
  return { ...l, revision:l.revision+1, rules };
}

export function nominate(l: League, id: string) {
  const plan = l.auction;
  if (!plan || !plan.setup.order.some(o => o.playerId === id)) throw new RuleError('Select a player in this auction.');
  const recall = [id, ...(plan.setup.recall ?? []).filter(x => x !== id)];
  return { ...l, revision:l.revision+1, auction: { ...plan, setup:{...plan.setup,recall} } };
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

// A straight swap requires playing-time consent and a role shortage on both sides.
export function rivalSwaps(l:League) {
  const rivals = Object.keys(l.teams).filter(id => id !== l.userTeam);
  const used = new Set<string>();
  for (const a of rivals) for (const b of rivals) {
    if (a >= b || used.has(a) || used.has(b)) continue;
    const left = tradeList(l,a), right = tradeList(l,b);
    const depth = (team:string) => {
      const group = squadOf(l,team);
      return (p:DPlayer) => group.filter(q => q.role === p.role).length;
    };
    const mine = depth(a), theirs = depth(b);
    for (const p of left) {
      if (mine(p) <= theirs(p)) continue;
      const q = right.find(q => theirs(q) > mine(q) && p.overseas === q.overseas && Math.abs(overall(p)-overall(q)) <= 5);
      if (!q) continue;
      const players = { ...l.players };
      const transactions = [...l.transactions];
      for (const [player,teamId] of [[p,b],[q,a]] as const) {
        players[player.id] = { ...player,contract:{...player.contract!,teamId,since:l.season,via:'transfer'} };
        transactions.push({ season:l.season,type:'transferred',teamId,playerId:player.id,amount:player.contract!.salary,note:'Swap from '+player.contract!.teamId });
      }
      if ([a,b].some(t => purseEffect({...l,players},t,{release:[],retain:[]}).problems.length)) continue;
      l = { ...l,players,transactions };
      used.add(a); used.add(b); break;
    }
  }
  return l;
}
