import { staffRoles,candidates,terms } from './staff.ts';
import { departments,level } from './departments.ts';
import { starFloor } from './tradeValue.ts';
import { isMoney } from '../money.ts';
import { RuleError, purseEffect } from './league.ts';
import { academyPrice, agentTerms, scoutPrice, windowPlayers, tradeList } from './career.ts';
import { ratingValue, squadOf } from './owners.ts';
import { overall } from './lineup.ts';
import { capFor, DEFAULT_RULES, isMegaSeason, nextMegaAfter, rulesProblems } from './rules.ts';
import type { Career, League, DPlayer, Transaction } from './types.ts';

function update(l: League, changes: Partial<Career>, cost = 0): League {
  if (l.career.budget < cost) throw new RuleError('The club budget cannot cover this expense.');
  return { ...l, revision: l.revision + 1,
    inquiries: cost ? l.inquiries?.map(q => q.status === 'pending' && q.cash > l.career.budget - cost
      ? { ...q, status: 'withdrawn' as const } : q) : l.inquiries,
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
  const credit = outgoing.reduce((n,id) => n + Math.max(starFloor(l.players[id]!),Math.round(ratingValue(overall(l.players[id]!))*.5)),0);
  return Math.max(0,fee-discount,starFloor(p)-credit);
}
export function listForTrade(l: League, id: string) {
  const block = new Set(l.career.tradeBlock);
  if (l.phase !== 'offseason' || isMegaSeason(l.rules,l.season) ||
      !tradeList(l,l.userTeam).some(p => p.id === id)) throw new RuleError('Player unavailable for trade.');
  if (block.has(id)) block.delete(id);
  else block.add(id);
  return update(l, { tradeBlock:[...block] });
}

// A third club takes our player and sends one of its consenting players to the seller.
export function thirdClubOptions(l: League, target: DPlayer, give: DPlayer) {
  return Object.keys(l.teams).filter(t => t !== l.userTeam && t !== target.contract?.teamId)
    .flatMap(t => tradeList(l,t))
    .filter(q => overall(q) <= overall(give) + 2 && q.overseas === give.overseas)
    .filter(q=>{
      if(!target.contract||!give.contract||!q.contract)return false;
      const receiving=q.contract.teamId, seller=target.contract.teamId;
      const trial={...l,players:{...l.players,
        [target.id]:{...target,contract:null},
        [give.id]:{...give,contract:{...give.contract,teamId:receiving}},
        [q.id]:{...q,contract:{...q.contract,teamId:seller}},
      }};
      return [receiving,seller].every(id=>!purseEffect(trial,id,{release:[],retain:[]}).problems.length);
    });
}

export function tradeGrade(l: League, target: DPlayer, outgoing: string[], fee: number, salary: number) {
  const cost = salary + fee + outgoing.reduce((sum,id) => sum + ratingValue(overall(l.players[id]!)),0);
  const value = ratingValue(overall(target)) * (target.age < 26 ? 1.15 : 1);
  const ratio = value / Math.max(1,cost);
  return ratio >= 1.05 ? 'A' : ratio >= .8 ? 'B' : ratio >= .6 ? 'C' : ratio >= .4 ? 'D' : 'F';
}

export function offerContract(l: League, id: string, salary: number, outgoing:string[]=[], cash?:number, bridge?:string,guarantee=0,release=false): League {
  const p = windowPlayers(l).find(q => q.id === id);
  if (!p || !isMoney(salary) || !salary) throw new RuleError('Choose an available player and enter a positive salary.');
  const { prior, floor } = agentTerms(l, p);
  const eligible = tradeList(l,l.userTeam);
  if (outgoing.length > 2 || new Set(outgoing).size !== outgoing.length || outgoing.some(x => !eligible.some(q=>q.id === x) || l.decisions.release.includes(x))) throw new RuleError('Only consenting squad players can move. Clear release decisions first.');
  const third = bridge && outgoing.length === 1 && p.contract
    ? thirdClubOptions(l,p,l.players[outgoing[0]!]!).find(q => q.id === bridge) : undefined;
  if (bridge && !third) throw new RuleError('Third club declined or the package is no longer available.');
  const minimum = sellerPrice(l,p,third ? [third.id] : outgoing), fee = cash ?? minimum;
  if (!isMoney(fee) || (!p.contract && (outgoing.length || fee))) throw new RuleError('Invalid cash or swap terms.');
  if (fee < minimum) throw new RuleError(p.contract!.teamId + ' counter at ₹' + minimum + ' lakh. Add cash or another player.');
  if (salary <= prior) throw new RuleError('The agent wants a higher offer.');
  if (!Number.isInteger(guarantee) || guarantee < 0 || guarantee > 14)
    throw new RuleError('Choose 0–14 appearances');
  if (salary < Math.ceil(floor * (1 - Math.min(0.08, guarantee * 0.004 + (release && guarantee ? 0.02 : 0)))))
    return update(l, { offers: { ...l.career.offers, [id]: salary } });
  const from = p.contract?.teamId;
  const until = Math.min(l.season + 1, nextMegaAfter(l.rules, l.season) - 1, l.rules.finalSeason);
  const signed: DPlayer = {
    ...p,
    promise: guarantee ? { games: guarantee, year: l.season, club: l.userTeam, release } : undefined,
    contract: { teamId: l.userTeam, salary, since: l.season, until, via: from ? 'transfer' : 'renewal' },
  };
  const players = { ...l.players, [id]: signed };
  const swaps:Transaction[] = [];
  if (from) {
    const moves: [string,string][] = third
      ? [[outgoing[0]!,third.contract!.teamId],[third.id,from]]
      : outgoing.map(x => [x,from]);
    for (const [x,destination] of moves) {
      const q = players[x]!, salary = q.contract!.salary;
      players[x] = { ...q,contract:{ ...q.contract!, teamId:destination,since:l.season,via:'transfer' } };
      swaps.push({season:l.season,type:'transferred',teamId:destination,playerId:x,amount:salary,note:'Swap from '+q.contract!.teamId});
    }
    const seller = { ...l,players };
    for (const team of new Set(moves.map(([,dest]) => dest).concat(from))) {
      if (squadOf(seller,team).length > l.rules.squad.max || purseEffect(seller,team,{release:[],retain:[]}).problems.length)
        throw new RuleError(team+' cannot fit the proposed package under squad and salary limits.');
    }
  }
  const squad = Object.values(players).filter(q => q.contract?.teamId === l.userTeam);
  if (squad.length > l.rules.squad.max) throw new RuleError('Your squad is full.');
  if (squad.filter(q => q.overseas).length > l.rules.squad.maxOverseas) throw new RuleError('All overseas places are filled.');
  const effect = purseEffect({ ...l, players }, l.userTeam, l.decisions);
  if (effect.problems.length) throw new RuleError(effect.problems.join(' '));
  const exchange=l.season+'-'+l.transactions.length;
  for(const swap of swaps) swap.exchange={id:exchange,from:l.players[swap.playerId]!.contract!.teamId,fee:0};
  const move: Transaction = { ...(from?{exchange:{id:exchange,from,fee}}:{}), playerId: id, type: from ? 'transferred' : 'renewed', teamId: l.userTeam, season: l.season, amount: salary,
    note: from ? `From ${from} for a fee of ₹${fee} lakh` : 'Agreed with agent' };
  return { ...update(l, { tradeBlock:l.career.tradeBlock?.filter(x => !outgoing.includes(x)) }, fee), players, transactions: [...l.transactions, ...swaps, move] };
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
        transactions.push({ exchange:{id:l.season+'-'+l.transactions.length,from:player.contract!.teamId,fee:0}, season:l.season,type:'transferred',teamId,playerId:player.id,amount:player.contract!.salary,note:'Swap from '+player.contract!.teamId });
      }
      if ([a,b].some(t => purseEffect({...l,players},t,{release:[],retain:[]}).problems.length)) continue;
      l = { ...l,players,transactions };
      used.add(a); used.add(b); break;
    }
  }
  return l;
}

/** The next draft must precede a mega auction, without changing an active schedule. */
export function expansionOptions(l: League) {
  const waves = l.rules.expansion.waves;
  const pending = waves.filter(w => w.teams.some(id => !l.teams[id]));
  const pair = l.rules.format?(l.rules.format.kind==='custom'&&l.rules.format.clubs.length<=18&&!waves.length?{season:2029,teams:['EXP 1','EXP 2']}:undefined):DEFAULT_RULES.expansion.waves.find(w => w.teams.every(id =>
    !l.teams[id] && !waves.some(v => v.teams.includes(id))));
  let year = l.season + Number(l.phase !== 'offseason');
  for (const wave of pending) year = nextMegaAfter(l.rules, Math.max(year,wave.season)-1)+1;
  const years: number[] = [];
  if (pair && l.phase !== 'draft') {
    for (let y=Math.max(year,pair.season); y<=l.rules.finalSeason; y++) {
      if (isMegaSeason(l.rules,y)) years.push(y);
    }
  }
  return { pair, years, pending };
}

export function planExpansion(l: League, season: number | null): League {
  const { pair, years, pending } = expansionOptions(l);
  const waves = [...l.rules.expansion.waves];
  if (season === null) {
    if (l.phase === 'draft' || !pending.length || waves.at(-1) !== pending.at(-1)) {
      throw new RuleError('Only a future draft can be cancelled.');
    }
    waves.pop();
  } else {
    if (!pair || !years.includes(season)) throw new RuleError('Choose an available mega auction for expansion.');
    waves.push({ season, teams:[...pair.teams] });
  }
  const rules = { ...l.rules, expansion:{ ...l.rules.expansion, waves } };
  const problems = rulesProblems(rules);
  if (problems.length) throw new RuleError(problems.join(' '));
  return { ...l, revision:l.revision+1, rules };
}

export function invest(l:League,id:string){
 if(l.phase!=='season'||!Object.hasOwn(departments,id)||level(l,id)>=3)throw new RuleError('Department cannot be upgraded.');
 return update(l,{departments:{...l.career.departments,[id]:level(l,id)+1}},50);
}

export function hire(l:League,role:string,name:string,years=1,offer?:number){
 const staffDeals={...l.career.staffDeals};
 const staff={...l.career.staff};
 if(!name){delete staff[role];delete staffDeals[role];return update(l,{staff,staffDeals});}
 const candidate=candidates(l,role).find(c=>c.name===name);
 if(!candidate||!Object.hasOwn(staffRoles,role)||l.phase!=='season'||staff[role]||Object.values(staff).includes(name))throw new RuleError('Unavailable staff member.');
 if(!Number.isInteger(years)||years<1||years>3||l.season+years-1>l.rules.finalSeason)throw new RuleError('Choose an available contract length.');
 const quote=terms(l,role,name,candidate.cost,years);
 const pay=offer??quote.floor;
 if(!Number.isSafeInteger(pay)||pay<quote.floor)throw new RuleError(name+' counters at ₹'+quote.floor+' lakh per season.');
 staffDeals[role]={until:l.season+years-1,pay};
 return update(l,{staff:{...staff,[role]:name},staffDeals},pay*years);
}

export function extendDeal(l:League,id:string):League{
 const p=l.players[id],year=l.season+1;
 if(!p?.contract||l.phase!=='season'||p.contract.teamId!==l.userTeam||p.contract.until!==l.season||year>=nextMegaAfter(l.rules,l.season)||year>l.rules.finalSeason)throw new RuleError('Extension unavailable.');
 if(agentTerms(l,p).floor>p.contract.salary)throw new RuleError('The agent declined a flat salary. Negotiate in the offseason.');
 const committed=squadOf(l,l.userTeam).reduce((sum,q)=>sum+(q.contract!.until>=year?q.contract!.salary:0),0);
 if(committed+p.contract.salary>capFor(l.rules,year))throw new RuleError('Insufficient future room.');
 return {...l,revision:l.revision+1,players:{...l.players,[id]:{...p,contract:{...p.contract,until:year}}},transactions:[...l.transactions,{season:l.season,teamId:l.userTeam,playerId:id,type:'renewed',amount:p.contract.salary,note:'Extended through '+year}]};
}

export function brokenPromise(p:DPlayer,year:number){
const q=p.promise;if(!q||q.year!==year)return false;
const missed=p.profile.injuries.filter(i=>i.since.startsWith(String(year))).reduce((n,i)=>n+i.matches,0);
return (p.seasons.find(s=>s.season===year&&s.teamId===q.club)?.m??0)+missed<q.games
}
