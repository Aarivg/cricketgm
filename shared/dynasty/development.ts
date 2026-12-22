import {tourLines,tours} from './tours.ts'
import { seasonProgress } from './season.ts';
import { hash, mulberry32, roll } from '../rng.ts';
import type { DynastyRules } from './rules.ts';
import type { DPlayer, League } from './types.ts';

function makeAttributes(p: DPlayer) {
  const rnd = mulberry32(hash(p.id + '|traits'));
  const grade = (base: number, spread = 13) => base ? Math.round(Math.min(99, Math.max(1, base + (rnd() * 2 - 1) * spread))) : 0;
  const bat = () => grade(p.bat), bowl = () => grade(p.bowl);
  const body = 72 - Math.max(0, p.age - 31) * 2;
  return {
    power: bat(), timing: bat(), rotation: bat(), finishing: bat(), defence: bat(), chasing: bat(),
    swing: bowl(), yorkers: bowl(), variations: bowl(), accuracy: bowl(), movement: bowl(), economy: bowl(), strike: bowl(),
    composure: grade(p.profile.clutch ? 87 : 69), consistency: grade(68, 24), leadership: grade(56 + Math.min(24, p.age - 15), 20),
    fitness: Math.min(99,grade(body, 20)+(p.training?.fitness??0)), resilience: grade(body, 21), adaptability: grade(70, 21), dedication: grade(70, 25),
    fielding: Math.min(99,grade(body)+(p.training?.fielding??0)), catching: grade(p.role === 'WK' ? 86 : body), technique:bat(),temperament:grade(p.profile.clutch?84:70),pace:p.bowlStyle==='pace'?bowl():0,
  };
}
const cache = new WeakMap<DPlayer, ReturnType<typeof makeAttributes>>();
export function attributes(p: DPlayer) {
  let a = cache.get(p);
  if (!a) { a = makeAttributes(p); cache.set(p, a); }
  return a;
}
export function archetype(p: DPlayer) {
  const a = attributes(p);
  if (p.role === 'AR') return p.bat >= p.bowl ? 'Batting all-rounder' : 'Bowling all-rounder';
  if (p.role === 'SPIN') return a.variations > a.accuracy ? 'Mystery spinner' : 'Control spinner';
  if (p.role === 'PACE') return p.profile.skills.death + a.yorkers > a.swing + a.movement ? 'Death specialist' : 'New-ball seamer';
  const best = Math.max(a.finishing, p.profile.skills.powerplay, a.rotation, a.power);
  return best === a.finishing ? 'Finisher' : best === p.profile.skills.powerplay ? 'Explosive opener' : best === a.rotation ? 'Anchor' : 'Middle-order hitter';
}

/** Smooth the configured steps across adjacent ages. Physical demands matter most after 26. */
export function agingRate(p: DPlayer, key: 'bat'|'bowl', seed: string, r: DynastyRules) {
  const a = attributes(p);
  const wear = key === 'bowl' ? (p.bowlStyle === 'pace' ? 1.15 : -.9) : p.role === 'WK' ? .3 : 0;
  const timing = (roll(seed+'|aging|'+p.id)-.5)*2 + (70-a.resilience)/30;
  const age = p.age + 1 + (timing + wear)*Math.min(1,Math.max(0,p.age-23)/4);
  const curve = r.development.curve;
  const at = (year:number) => (curve.find(c => year <= c.maxAge) ?? curve[curve.length-1]!).drift;
  const smooth = (year:number) => (at(year-1) + 2*at(year) + at(year+1))/4;
  const lo = Math.floor(age);
  return smooth(lo) + (age-lo)*(smooth(lo+1)-smooth(lo));
}

// Hidden career paths change the age curve, independently of a hot or cold season.
export function careerDrift(p: DPlayer, year: number, seed: string) {
  const x = roll(seed + '|path|' + p.id), a = attributes(p);
  const age = p.age;
  const peak = p.joined + 1 + Math.floor(roll(seed + '|peak|' + p.id) * 4);
  const path = x < .035 ? (age < 26 ? 1.6 : 0)
    : x < .16 ? (age <= 23 ? 1.2 : age >= 28 ? -1 : 0)
    : x < .33 ? (age < 24 ? -.65 : age <= 29 ? 1.4 : 0)
    : x < .42 ? (age < 29 && year === peak ? 2 : age < 30 && year === peak + 1 ? .6 : 0)
    : x < .52 ? (age < 26 ? -1.7 : 0)
    : x < .68 && age > 31 ? .6 : 0;
  const comeback = p.profile.injuries.some(i => i.kind === 'long' && i.since.startsWith(String(year - 1)));
  return path + (a.dedication - 70) / 45 + (comeback && a.dedication >= 70 ? 1.2 : 0);
}

export interface DomesticLine { event: string; games: number; runs: number; wickets: number; rate: number; economy: number }
export const foreignEvents=tours;
export const competitions = ['Ranji Trophy','Vijay Hazare Trophy','Syed Mushtaq Ali Trophy','U19','State T20',...foreignEvents,'First class'];
// Simulate each appearance in order, so a mid-season report is a prefix of the final card.
export function domestic(p: DPlayer, year: number, seed: string, rounds = 1, totalRounds = 1, affiliate?:League['affiliate']): DomesticLine[] {
  if (p.origin === 'prospect' || p.retired || !rounds) return [];
  const rnd = mulberry32(hash(seed + '|circuit|' + year + '|' + p.id));
  const events = p.overseas ? ['First class'] : ['Syed Mushtaq Ali Trophy','Vijay Hazare Trophy','Ranji Trophy','State T20'];
  if (p.age <= 19) events.unshift('U19');
  const recorded=year>=2027&&p.overseas?tourLines(p.name,seed,year,rounds/totalRounds,affiliate):[];
  return [...recorded,...events.flatMap(event => {
    const long = event === 'Ranji Trophy' || event === 'First class';
    const factor = long ? .42 : event === 'Vijay Hazare Trophy' || event === 'U19' ? .68 : 1;
    const scheduled = 4 + Math.floor(rnd() * 5);
    const games = Math.min(scheduled, Math.ceil(rounds * scheduled / totalRounds));
    const draw = mulberry32(hash([seed,year,event,p.id].join('|')));
    const bat = Math.max(1, p.profile.talent.bat + 24 * (draw() - .5));
    const bowl = p.bowl ? Math.max(1,p.profile.talent.bowl + 24 * (draw() - .5)) : 0;
    let runs=0, wickets=0, balls=0, conceded=0;
    const overs = long ? 24 : event==='The Hundred'? 20/6 : factor === 1 ? 4 : 9;
    for (let i=0; i<games; i++) {
      const score = Math.round(69 * draw() ** 2 * (bat/72) ** 2 / Math.sqrt(factor));
      runs += score;
      balls += Math.max(1, Math.round(100 * score / ((61 + bat + 42*(draw()-.5))*factor)));
      wickets += Math.min(long ? 12 : 6, Math.round(3.45 * draw() ** 2 * (bowl/72) ** 2 / factor));
      conceded += Math.round(overs * Math.max(2,13-bowl/15+6*(draw()-.5)) * factor);
    }
    return { event, games, runs, wickets, rate:Math.round(100*runs/balls),
      economy:bowl ? +(conceded/(games*overs)).toFixed(2) : 0 };
  })];
}
export function circuitReport(l: League, p: DPlayer) {
  if (p.contract || (l.phase !== 'season' && l.phase !== 'playoffs')) return p;
  const { completed, total } = seasonProgress(l.fixtures);
  return completed ? { ...p, domestic:domestic(p,l.season,l.seed,completed,total,l.affiliate) } : p;
}

export function circuitForm(lines: DomesticLine[], discipline?: 'bat' | 'bowl') {
  const totals = lines.reduce((a, x) => {
    const scale = ['Ranji Trophy','First class'].includes(x.event) ? .42 : /Vijay|U19/.test(x.event) ? .68 : 1;
    const batting = x.runs * Math.sqrt(scale) / 28;
    const bowling = x.wickets * scale / 1.35;
    return a + (discipline === 'bat' ? batting : discipline === 'bowl' ? bowling : Math.max(batting,bowling)) / Math.max(1,x.games);
  }, 0);
  return Math.max(-1, Math.min(1.5, (totals / Math.max(1,lines.length) - .85) * 1.6));
}
