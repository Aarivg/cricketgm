import { newCareer } from './career.ts';
import { beginOffseason, RuleError } from './league.ts';
import type { League, SeasonRecord } from './types.ts';

const qualified=(h:SeasonRecord,id:string)=>h.playoffs.some(f=>f.home===id||f.away===id);
export function board(l:League) {
  const years:SeasonRecord[]=[];
  for(const h of [...l.history].reverse()){
    if((h.user.team??l.userTeam)!==l.userTeam) break;
    years.unshift(h);
  }
  let trust=65;
  for(const h of years){
    const result=h.champion===l.userTeam ? 28 : qualified(h,l.userTeam) ? 14 :
      h.user.rank>h.table.length*.7 ? -20 : -10;
    const money=h.board ? (h.board.profit>0 ? 4 : -5) : 0;
    const support=h.board ? Math.round((h.board.fans-50)/12) : 0;
    const prospects = Object.values(l.players).filter(
      (p) =>
        p.age - ((p.retired ?? l.season) - h.season) < 24 &&
        p.seasons.some((s) => s.season === h.season && s.teamId === l.userTeam && s.m >= 6) &&
        p.progress.some((x) => x.season === h.season && x.to > x.from),
    ).length;
    const deal=l.gmDeal
    const underContract=deal?.team===l.userTeam&&deal.year<=h.season&&deal.until>=h.season
    const met=deal?.mandate==='Develop a young core'?prospects>=2:qualified(h,l.userTeam)
    const evaluation=underContract?(met?8:-8)-Math.max(0,Math.floor((deal.salary-70)/15)):0
    trust = Math.min(100, Math.max(0, trust + result + money + support + Math.min(4, prospects * 2)+evaluation));
  }
  const last=years.at(-1);
  const protectedTerm=l.gmDeal?.team===l.userTeam&&l.gmDeal.until>l.season;
 const fired=!protectedTerm&&years.length>=3 && trust<27 && years.slice(-2).every(h=>!qualified(h,l.userTeam));
  const open=l.phase==='recap' && l.season<l.rules.finalSeason && last?.season===l.season;
  const reputation=l.history.slice(-4).reduce((n,h)=>n+(h.champion===(h.user.team??l.userTeam)?3:qualified(h,h.user.team??l.userTeam)?1:0),0);
  // Poor finishes create vacancies. Successful managers can also take over a near contender.
  const offers=!open?[]:last.table.filter(r=>r.teamId!==l.userTeam && !qualified(last,r.teamId))
    .sort((a,b)=>b.rank-a.rank).slice(0,2+Math.min(3,reputation)).reverse()
    .slice(0,reputation>=3?3:2).map(r=>{
      const team=r.teamId;
      const returning=l.career.clubs?.[team];
      return {team,mandate:r.rank>last.table.length*.75?"Develop a young core":"Return to the playoffs",rank:r.rank,won:r.wins,lost:r.losses,
        budget:returning?.budget??(Math.min(300,reputation*50)+(r.rank>last.table.length*.75?1350:1000)),
        academy:returning?.academy??0,fans:returning?.fans??Math.round(35+40*r.wins/Math.max(1,r.played))};
    });
  return {trust,tenure:years.length,offers,fired:!!open && fired};
}

// One atomic offseason transition. A club keeps its facilities and cash, a GM keeps career history.
export function interview(rank:number,clubs:number,trust:number,strategy:string,years:number){
 const mandate=rank>clubs*.75?'Develop a young core':'Return to the playoffs'
 const score=trust+(strategy===mandate?20:-10)-10*(years-1);
 return {mandate,accepted:years===1||score>=35,salary:Math.max(20,Math.round(40+score*.6)),boost:Math.max(0,score*2)}
}
export function enterOffseason(l:League,team=l.userTeam,strategy='',years=1) {
  const review=board(l);
  if(team===l.userTeam){
    if(review.fired) throw new RuleError('Your contract has ended. Choose a job in the season review.');
    return beginOffseason(l);
  }
  const offer=review.offers.find(o=>o.team===team);
  if(!offer) throw new RuleError('That job is no longer available.');
  const deal = interview(offer.rank, Object.keys(l.teams).length, review.trust, strategy, years);
  if (![1, 2, 3].includes(years) || !deal.accepted)
    throw new RuleError('The board declined. Shorten the term or align your plan.');
  const { budget, academy, fans } = l.career;
  const clubs={...l.career.clubs,[l.userTeam]:{budget,academy,fans}};
  const history=l.history.map(h=>({...h,user:{...h.user,team:h.user.team??l.userTeam}}));
  const career = {
    ...newCareer(),
    clubs,
    budget: offer.budget + (strategy ? deal.boost : 0),
    academy: offer.academy,
    fans: offer.fans,
  };
  return beginOffseason({
    ...l,
    userTeam: team,
    gmDeal: { team, year: l.season + 1, until: l.season + years, salary: deal.salary, mandate: deal.mandate },
    history,
    career,
    inquiries: [],
    savedTrades: [],
  });
}
