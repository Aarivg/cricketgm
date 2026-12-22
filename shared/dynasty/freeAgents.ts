import {tour} from './tours.ts';
import { nextUserFixture, RuleError } from './league.ts';
import { isAvailable, overall, unavailableWhy } from './lineup.ts';
import { ratingValue, squadOf } from './owners.ts';
import { reviewTrade } from './trades.ts';
import type { DPlayer, League } from './types.ts';

/** Quote a remaining-season contract against the open purse. The manager cannot flip it. */
export function freeAgentMarket(l: League, negotiating=false) {
  const a=l.affiliate;
  const protectedNames=new Set(a&&!negotiating?tour(a.index,l.seed,l.season,0,a).roster.filter(p=>p.club===a.club&&!p.id.startsWith('loan-')).map(p=>p.name.toLowerCase().replace(/[^a-z]/g,'')):[]);
  const team=l.teams[l.userTeam]!;
  const squad=squadOf(l,l.userTeam);
  const overseas=squad.filter(p=>p.overseas).length;
  const games=l.fixtures.filter(f=>f.stage==='league' && [f.home,f.away].includes(l.userTeam));
  const remaining=games.filter(f=>!f.result).length;
  const next=nextUserFixture(l);
  const open=l.phase==='season' && remaining>0 && !!next;
  function quote(p:DPlayer) {
    const annual=Math.max(p.basePrice, ratingValue(overall(p)));
    const salary=Math.max(5,Math.ceil(annual*remaining/Math.max(1,games.length)/5)*5);
    const issue=!open ? 'Window closed' :
      p.contract || p.retired !== null || p.origin==='prospect' || p.joined>l.season ? 'Unavailable' :
      protectedNames.has(p.name.toLowerCase().replace(/[^a-z]/g,''))?'Affiliate negotiation rights' :
      !isAvailable(p,next!.date) ? unavailableWhy(p,next!.date) :
      squad.length>=l.rules.squad.max ? 'Squad full' :
      p.overseas && overseas>=l.rules.squad.maxOverseas ? 'Overseas limit' :
      salary>team.purse ? 'Over budget' : '';
    return {salary,issue};
  }
  return {open,remaining,purse:team.purse,slots:l.rules.squad.max-squad.length,
    overseasSlots:l.rules.squad.maxOverseas-overseas,quote};
}

export function signFreeAgent(l: League, id: string, expected: number, negotiated=false): League {
  const p=l.players[id];
  if (!p) throw new RuleError('Player not found.');
  const { salary: quote, issue } = freeAgentMarket(l, negotiated).quote(p);
  const salary = negotiated ? expected : quote;
  if (!Number.isInteger(salary) || salary < Math.ceil(0.9 * quote) || salary > l.teams[l.userTeam]!.purse)
    throw new RuleError('Check price and purse.');
  if (issue) throw new RuleError(issue);
  if (salary!==expected) throw new RuleError('The price changed. Check the current offer.');
  const {userTeam:teamId,season}=l;
  const team=l.teams[teamId]!;
  const signed:League={
    ...l,revision:l.revision+1,
    players:{...l.players,[id]:{...p,unsigned:0,contract:{teamId,salary,since:season,until:season,via:'free-agent'}}},
    teams:{...l.teams,[teamId]:{...team,purse:team.purse-salary}},
    transactions:[...l.transactions,{season,teamId,type:'signed',playerId:id,amount:salary,note:'Free agent · '+nextUserFixture(l)!.date}],
  };
  // A signing may fill a slot that an outstanding proposal requires.
  if (signed.inquiries) signed.inquiries=signed.inquiries.map(q=>q.status==='pending' && reviewTrade(signed,q).issue ?
    {...q,status:'withdrawn'} : q);
  return signed;
}
