import { hash, mulberry32, roll } from '../rng.ts';
import type { DPlayer } from './types.ts';

function makeAttributes(p: DPlayer) {
  const rnd = mulberry32(hash(p.id + '|traits'));
  const grade = (base: number, spread = 13) => base ? Math.round(Math.min(99, Math.max(1, base + (rnd() * 2 - 1) * spread))) : 0;
  const bat = () => grade(p.bat), bowl = () => grade(p.bowl);
  const body = 72 - Math.max(0, p.age - 31) * 2;
  return {
    power: bat(), timing: bat(), rotation: bat(), finishing: bat(), defence: bat(), chasing: bat(),
    swing: bowl(), yorkers: bowl(), variations: bowl(), accuracy: bowl(), movement: bowl(), economy: bowl(), strike: bowl(),
    composure: grade(p.profile.clutch ? 87 : 69), consistency: grade(68, 24), leadership: grade(56 + Math.min(24, p.age - 15), 20),
    fitness: grade(body, 20), resilience: grade(body, 21), adaptability: grade(70, 21), dedication: grade(70, 25),
    fielding: grade(body), catching: grade(p.role === 'WK' ? 86 : body),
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

// Hidden career paths change the age curve, independently of a hot or cold season.
export function careerDrift(p: DPlayer, year: number, seed: string) {
  const x = roll(seed + '|path|' + p.id), a = attributes(p);
  const age = p.age;
  const peak = p.joined + 1 + Math.floor(roll(seed + '|peak|' + p.id) * 4);
  const path = x < .035 ? (age < 26 ? 1.6 : 0)
    : x < .16 ? (age <= 23 ? 1.2 : age >= 28 ? -1 : 0)
    : x < .33 ? (age < 24 ? -.65 : age <= 29 ? 1.4 : 0)
    : x < .42 ? (year === peak ? 4 : year === peak + 1 ? -4 : 0)
    : x < .52 ? (age < 26 ? -1.7 : 0)
    : x < .68 && age > 31 ? 1 : 0;
  const comeback = p.profile.injuries.some(i => i.kind === 'long' && i.since.startsWith(String(year - 1)));
  return path + (a.dedication - 70) / 45 + (comeback && a.dedication >= 70 ? 1.2 : 0);
}

export interface DomesticLine { event: string; games: number; runs: number; wickets: number; rate: number; economy: number }
export function domestic(p: DPlayer, year: number, seed: string): DomesticLine[] {
  const rnd = mulberry32(hash(seed + '|circuit|' + year + '|' + p.id));
  const events = p.overseas ? ['Overseas T20','First class'] : ['Syed Mushtaq Ali','Vijay Hazare','Ranji Trophy','State T20'];
  if (p.age <= 19) events.unshift('U19');
  return events.map(event => {
    const long = event === 'Ranji Trophy' || event === 'First class';
    const factor = long ? .42 : event === 'Vijay Hazare' || event === 'U19' ? .68 : 1;
    const games = 3 + Math.floor(rnd() * 6);
    const batting = Math.max(1, p.profile.talent.bat + 32 * (rnd() - .5));
    const bowling = p.bowl ? Math.max(1,p.profile.talent.bowl + 32 * (rnd() - .5)) : 0;
    return { event, games, runs: Math.round(games * (batting / 72) ** 2 * (14 + rnd() * 18) / Math.sqrt(factor)),
      wickets: Math.round(games * (bowling / 72) ** 2 * (.55 + rnd()) / factor),
      rate: Math.round((61 + batting + 20 * (rnd() - .5)) * factor),
      economy: bowling ? +(Math.max(4, 13 - bowling / 15 + rnd() * 2 - 1) * factor).toFixed(2) : 0 };
  });
}
export function circuitForm(lines: DomesticLine[]) {
  const totals = lines.reduce((a, x) => a + Math.max(x.runs / 28, x.wickets / 1.35) / x.games, 0);
  return Math.max(-1, Math.min(1.5, (totals / Math.max(1,lines.length) - .85) * 1.6));
}
