import { clubLines } from './clubStats.ts';
import type { Fixture, League } from './types.ts';

const regional = ['CSK-RCB','MI-RCB','DC-PBKS','DC-LSG','GT-MI','SRH-VZG','IDR-MI','KKR-RNC','GUW-KKR','GT-RR'];
const traditional = ['CSK-MI','KKR-RCB','CSK-RCB'];

export function archiveMatch(f: Fixture) {
  const m = f.result!;
  const [a,b] = m.innings;
  const close = !!m.superOver || (a.runs >= b.runs ? a.runs-b.runs <= 5 : b.wkts >= 8 || b.balls >= 118);
  return {card:m.innings as typeof m.innings|undefined, odds:m.odds,first:a.teamId,id:f.id, date:f.date, stage:f.stage, home:f.home, away:f.away, winner:m.winner,
    margin:m.margin, best:m.best, close, superOver:!!m.superOver,
    score:m.innings.map(i=>i.teamId+' '+i.runs+'/'+i.wkts).join(' · ') };
}

export function rivalry(l: League, a: string, b: string, before = l.fixtures.length) {
  const pair = [a,b].sort().join('-');
  const meets = (x:string,y:string) => (x===a && y===b) || (x===b && y===a);
  const reasons:string[] = [];
  let heat = 0, wins = 0, losses = 0, thrillers = 0, playoffs = 0, finals = 0;
  if (regional.includes(pair)) { heat += 12; reasons.push('Regional derby'); }
  if (traditional.includes(pair)) { heat += 24; reasons.push('Traditional rivals'); }
  const record = (winner:string) => { if(winner==="NR")return;if (winner===a) wins++; else losses++; };
  for (const h of l.history) {
    if (h.season >= l.season) continue;
    for (const [x,y,w] of h.games ?? []) if (meets(x,y)) record(w);
    const weight = .78 ** (l.season - h.season - 1);
    for (const f of h.playoffs) if (meets(f.home,f.away)) {
      if (f.id==='F') finals++;
      playoffs++;
      heat += weight * (f.id==='F' ? 40 : 18);
    }
    for (const m of h.matches ?? []) if (m.close && meets(m.home,m.away)) {
      thrillers++; heat += 16 * weight;
    }
  }
  for (const f of l.fixtures.slice(0,before)) if (f.result && meets(f.home,f.away)) {
    record(f.result.winner);
    if (archiveMatch(f).close) { thrillers++; heat += 16; }
    if (f.stage!=='league') { playoffs++; heat += 18; }
  }
  if (finals) reasons.push('Final rematch');
  else if (playoffs) reasons.push('Playoff history');
  if (thrillers) reasons.push(thrillers + (thrillers===1?' close finish':' close finishes'));
  const crossed = Object.values(l.players).filter(p => p.contract && [a,b].includes(p.contract.teamId) &&
    p.seasons.flatMap(clubLines).some(s=>s.season===l.season-1 && meets(s.teamId,p.contract!.teamId) && s.m>=5));
  if (crossed.length) { reasons.push(crossed[0]!.name + ' faces former club'); heat += Math.min(24,crossed.length*12); }
  if (wins+losses>=3 && Math.abs(wins-losses)<=1) { heat+=12; reasons.push('Evenly matched'); }
  const rating = Math.min(100,Math.round(heat));
  return { rating, wins, losses, reasons, premium:rating>=60 ? 50 : rating>=24 ? 25 : 0 };
}

export function rivalryIncome(l: League) {
  return l.fixtures.reduce((sum,f,i)=>sum+(f.result && f.stage==='league' && f.home===l.userTeam
    ? rivalry(l,f.home,f.away,i).premium : 0),0);
}
