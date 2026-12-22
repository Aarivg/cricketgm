/** Run with node --import tsx scripts/ipl-auctions.ts [career count]. */
import { createLeague,finishAuction } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { DEFAULT_RULES as defaults } from '../shared/dynasty/rules.ts';
import { playSeason,runAuction,toAuction,leagueProblems } from '../tests/dynasty-helpers.ts';

const careers=Number(process.argv[2]??12);
const results:{year:number;used:number;sold:number;cheap:number;unsold75:number;unsold70:number}[]=[];
for(let i=0;i<careers;i++){
  const rules={...defaults,ipl:true,retention:{...defaults.retention,costsLakh:[1800,1400,1100,1800,1400,400]}};
  let l=createLeague({id:'test',name:'Test',seed:'review'+i,userTeam:'DC',rules});
  for(;;){
    const a=runAuction(l);
    const purse=l.auction!.setup.teams.reduce((n,t)=>n+t.purse,0);
    const sales=new Map(a.history.filter(h=>h.teamId).map(h=>[h.playerId,h.price!]));
    const players=l.auction!.setup.order.map(o=>l.players[o.playerId]!);
    const spent=[...sales.values()].reduce((a,b)=>a+b,0);
    if(Object.values(a.teams).reduce((n,t)=>n+t.purse,spent)!==purse) throw Error('Unbalanced purse');
    const strong=players.filter(p=>overall(p)>=75);
    results.push({year:l.season,used:spent/purse,sold:sales.size,
      cheap:strong.filter(p=>sales.has(p.id) && sales.get(p.id)!<=100).length,
      unsold75:strong.filter(p=>!sales.has(p.id)).length,
      unsold70:players.filter(p=>overall(p)>=70 && !sales.has(p.id)).length});
    const ready=finishAuction(l,a);
    const problems=leagueProblems(ready);
    if(problems.length) throw Error(problems.join(', '));
    if(l.season===2029) break;
    l=toAuction(playSeason(ready));
  }
}
console.table([2027,2028,2029].map(year=>{
  const rows=results.filter(r=>r.year===year);
  const sum=(key:keyof typeof rows[number])=>rows.reduce((n,r)=>n+r[key],0);
  return {year,careers,meanSpendPct:(100*sum('used')/careers).toFixed(2),sold:sum('sold'),
    cheap75:sum('cheap'),unsold75:sum('unsold75'),unsold70:sum('unsold70')};
}));
