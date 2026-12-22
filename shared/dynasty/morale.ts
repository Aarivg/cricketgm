import { bonus as staffing } from './staff.ts';
import { roll } from '../rng.ts';
const traits=['Loyal','Money motivated','Winner','Ambitious','Leader','Professional','Big market'] as const;
export const personality=(p:DPlayer)=>traits[Math.floor(roll('character|'+p.id)*traits.length)]!;
import { overall } from './lineup.ts';
import { ratingValue } from './owners.ts';
import { clubSeason } from './clubStats.ts';
import type { DPlayer, League } from './types.ts';

export interface Mood {
  team:string; year:number; games:number; played:number;
  opportunity:number; role:number; pay:number; results:number; score:number; request:boolean;
}

export function happiness(l:League,p:DPlayer):Mood|undefined {
  const previous=p.mood;
  if (!l.fixtures.length && previous?.year===l.season-1 &&
      (!p.contract || p.contract.teamId===previous.team)) return previous;
  if (!p.contract || p.retired) return;
  const {teamId:team,salary}=p.contract;
  const arrival=l.trades?.find(t=>t.season===l.season && Object.hasOwn(t.earned,p.id))?.date ??
    (p.contract.via==='free-agent' ? l.transactions.find(t=>t.season===l.season && t.playerId===p.id && t.type==='signed')?.note?.slice(-10) : undefined);
  const fixtures=l.fixtures.filter(f=>f.result && (f.home===team || f.away===team) &&
    (!arrival || f.date>=arrival) && (!p.availableAfter || f.date>p.availableAfter));
  const missed=p.profile.injuries.reduce((n,i)=>n+(fixtures.some(f=>f.date===i.since) ?
    Math.min(i.matches,fixtures.filter(f=>f.date>i.since).length) : 0),0);
  const s=clubSeason(p,l.season,team);
  const played=s?.m??0, games=Math.max(played,fixtures.length-missed);
  const traits=motivations(p);
  const expectation=personality(p)==='Ambitious'? .85 : overall(p)>=80 ? .9 : overall(p)>=74 ? .7 : p.age<=23 ? .4 : .32;
  // JSON saves serialize negative zero as zero. Normalize rounded contributions before storage.
  const rounded=(value:number)=>Math.round(value)||0;
  const opportunity=rounded((42+traits.ambition/5)*(played-games*expectation)/Math.max(7,games));
  const slots=fixtures.map(f=>f.result!.innings.find(i=>i.teamId===team)?.bat.findIndex(b=>b.id===p.id)??-1).filter(i=>i>=0);
  const topOrder=(p.role==='BAT'||p.role==='WK') && p.profile.skills.powerplay>=78;
  const buried=topOrder && slots.length>=4 && slots.filter(i=>i>=5).length>slots.length/2;
  const underbowled=(p.role==='PACE'||p.role==='SPIN') && played>=4 && (s?.bowlBalls??0)<played*10;
  const role=(buried||underbowled ? -10 : 0)+(team===l.userTeam?2*((l.career.departments?.Facilities??0)+staffing(l,'Facilities')):0);
  const pay=rounded(Math.max(-14,Math.min(7,(8+traits.money*.08)*(salary/ratingValue(overall(p))-1))));
  const wins=fixtures.filter(f=>f.result!.winner===team).length;
  const results=(personality(p)==='Leader'?4:0)+rounded((wins-fixtures.length/2)*28/Math.max(8,fixtures.length))+
    (fixtures.some(f=>f.stage!=='league') ? 6 : 0);
  const score = Math.max(
    0,
    Math.min(
      100,
      59 +
        Math.round((traits.loyalty - 50) / 20 + ((traits.competitiveness - 50) * results) / 250) +
        opportunity +
        role +
        pay +
        results,
    ),
  );
  return {team,year:l.season,games,played,opportunity,role,pay,results,score,request:games>=6 && score<35 && opportunity+role < -10};
}

export function moodText(m:Mood) {
  return m.request ? 'Wants a trade' : m.score>=70 ? 'Happy' : m.score>=50 ? 'Settled' : 'Unsettled';
}

export function motivations(p: DPlayer) {
  const grade = (s: string) =>
    Math.min(99, Math.round(roll(p.id + s) * 80 + 10 + (personality(p) === s ? 25 : 0)));
  return {
    loyalty: grade('Loyal'),
    ambition: grade('Ambitious'),
    money: grade('Money motivated'),
    professionalism: grade('Professional'),
    competitiveness: grade('Winner'),
  };
}

export function motivationEffects(p: DPlayer) {
  const m = motivations(p);
  return {
    premium: (m.money - m.loyalty) / 1200,
    practice: (m.professionalism - 50) / 125,
    exit: (50 - m.competitiveness) / 1800,
    ambition: (m.ambition - 50) / 1500,
  };
}
