import register from '../../data/world-cricketers.v1.json' with {type:'json'};
import archive from '../../data/eras.json' with { type: 'json' };
const births = new Map(archive.filter((p) => !p.estimated).map((p) => [p.id, p.born]));
import type { Affiliate } from './types.ts';
import data from '../../data/circuits.json' with { type: 'json' };
import { hash, mulberry32, roll } from '../rng.ts';
export const tours = [
  'BBL',
  'SA20',
  'The Hundred',
  'CPL',
  'ILT20',
  'MLC',
  'Bangladesh Premier League',
  'Nepal Premier League',
];
type Entry = {
  name: string;
  id: string;
  club: string;
  m: number;
  r: number;
  b: number;
  w?: number;
  c?: number;
  d?: number;
};
type Member = Entry & {
  games: number;
  runs: number;
  balls: number;
  wickets: number;
  delivered: number;
  against: number;
};
type Game = { date?:string; a: string; b: string; stage: string; score: string; winner: string };
function simulate(index: number, seed: string, year: number, fraction: number, affiliate?: Affiliate) {
  const source = data[index]!;
  const roster = (source.players as Entry[]).map((p) => ({
    ...p,
    r: p.r ?? 0,
    b: p.b ?? 0,
    games: 0,
    runs: 0,
    balls: 0,
    wickets: 0,
    delivered: 0,
    against: 0,
  }));
  const clubs = [...new Set(roster.map((p) => p.club))];
  const transfers: { name: string; from: string; to: string;fee?:number }[] = [];
  // Re-evaluate the market every year so a player who left never returns via a later swap.
  // Move one expiring batter and bowler per club in separate windows, preserving squad size.
  for (let y = 2028; y <= year; y++) {
    for (const bowling of [false, true]) {
      const clubsInOrder = clubs
        .slice()
        .sort((a, b) => roll(seed + y + a + bowling) - roll(seed + y + b + bowling));
      const picks = clubsInOrder
        .map(
          (t) =>
            roster
              .filter((p) => p.club === t && !((affiliate?.deals?.[p.id]?.from??Infinity)<y&&(affiliate?.deals?.[p.id]?.until??0)>=y) && (p.d ?? 0) > 30 === bowling)
              .sort((a, b) => roll(seed + y + a.id) - roll(seed + y + b.id))[0],
        )
        .filter((p): p is Member => !!p);
      const dest = picks.map((p) => p.club);
const budget=new Map(clubs.map(t=>[t,100+Math.floor(roll(seed+t+y)*200)]));
      if (picks.length > 1)
        picks.forEach((p, i) => {
          const eligible=dest.filter(t=>t!==p.club&&!(dest.length===2&&t===picks[i+1]?.club&&dest.includes(p.club)===false));
const bids=eligible.map(t=>({t,price:Math.min(budget.get(t)!,Math.round((p.r+20*(p.w??0)+200)/(p.m+4)*(2+roll(seed+y+t+p.id)*3)))})).sort((a,b)=>b.price-a.price);
const to=bids[0]?.t??dest[0]!;
dest.splice(dest.indexOf(to),1);
const fee=Math.min(bids[0]?.price??0,(bids[1]?.price??10)+5);
budget.set(to,budget.get(to)!-fee);
          if(y===year&&to!==p.club)transfers.push({name:p.name,from:p.club,to,fee});
          p.club = to;
        });
    }
    // Release veterans only where the remaining registered squad covers a full XI and attack.
    for (const p of [...roster]) {
      const age = y - (births.get(p.id) ?? y);
      if (age < 38 || roll(seed + p.id + 'exit') > Math.min(1, (age - 37) * 0.2)) continue;
      const rest = roster.filter((q) => q.club === p.club && q !== p);
      if (rest.length >= 13 && rest.filter((q) => q.d).length >= 5) {
        roster.splice(roster.indexOf(p), 1);
const next=register.players.filter(q=>q.country!=='India'&&q.entry<=y&&y-q.born<34&&!roster.some(x=>x.name===q.name)).sort((a,b)=>b.ovr-a.ovr)[0];
if(next){
const bowl=['AR','PACE','SPIN'].includes(next.role);
roster.push({club:p.club,id:next.id,name:next.name,m:6,b:70,r:Math.round(next.ovr*1.5),d:bowl?110:0,c:bowl?150:0,w:bowl?6:0,games:0,runs:0,balls:0,wickets:0,delivered:0,against:0});
if(y===year)transfers.push({name:next.name,from:'Register',to:p.club,fee:next.ovr});
}
        if (y === year) transfers.push({ name: p.name, from: p.club, to: 'Retired' });
      }
    }
  }
  const fixtures = source.matches.map(([a, b]) => [a!, b!] as const);
  const count = (t: string) => fixtures.filter((g) => g.includes(t)).length;
  const max = Math.max(...clubs.map(count));
  // Restore games with no scorecard, favouring opponents that have not met.
  for (let n = 0; n < 20; n++) {
    const missing = clubs.filter((t) => count(t) < max).sort((a, b) => count(a) - count(b));
    if (missing.length < 2) break;
    const a = missing.shift()!;
    const meetings = (t: string) => fixtures.filter((g) => g.includes(a) && g.includes(t)).length;
    const b = missing.sort((a, b) => meetings(a) - meetings(b))[0]!;
    fixtures.push([a, b]);
  }
  // Resolve conflicting registrations against the same scorecard identity.
  // Keep players in the competition where they had more appearances.
  const unavailable = new Set<string>();
  for (const p of roster) {
    const conflict = clashes[index]!.has(p.id);
    if (!conflict) continue;
    const rest = roster.filter((q) => q.club === p.club && q !== p && !unavailable.has(q.id));
    if (rest.length >= 13 && rest.filter((q) => q.d).length >= 5) unavailable.add(p.id);
  }
  const table = clubs.map((club) => ({
    club,
    played: 0,
    wins: 0,
    scored: 0,
    allowed: 0,
    balls: 0,
    bowled: 0,
    nrr: 0,
  }));
  const moves = affiliate?.index === index ? affiliate.moves.filter((m) => m.season === year) : [];
  const placements=affiliate?.rivals?.filter(r=>r.index===index&&r.year===year)??[];
 const loans = [...moves.filter(m=>m.kind==='loan'),...placements.map(r=>({...r,start:.09,guaranteed:false,minimum:0,duty:'Auto'}))];
  for (const m of loans)
    roster.push({
      id: 'loan-' + m.id,
      club: placements.find(r=>r.id===m.id)?.club??affiliate!.club,
      name: m.name,
      m: 15,
      b: 120,
      r: Math.round(m.bat * 2.25),
      d: m.bowl ? 220 : 0,
      c: Math.round((2 - m.bowl / 110) * 220),
      w: Math.round(m.bowl / 6),
      games: 0,
      runs: 0,
      balls: 0,
      wickets: 0,
      against: 0,
      delivered: 0,
    });
  const games: Game[] = [];
  const limit = index === 2 ? 100 : 120,
    block = index === 2 ? 5 : 6;
  const random = mulberry32(hash(seed + '|' + year + '|tour|' + index));
  function game(a: string, b: string, stage: string) {
    const xi = (t: string) => {
      const terms = (p: Member) => loans.find((m) => 'loan-' + m.id === p.id);
      const players = roster
        .filter((p) => {
          if (p.club !== t || unavailable.has(p.id)) return false;
          const loan = loans.find((m) => 'loan-' + m.id === p.id);
          const active = (start: number, end = 2) =>
            games.length >= Math.floor(circuitClock(index,start)*fixtures.length) &&
            games.length < Math.floor(circuitClock(index,end)*fixtures.length);
          if (loan) return active(loan.start, loan.end);
          return !moves.some((m) => (m.source === p.id || m.name === p.name) && active(m.start, m.end));
        })
        .map((p) => ({
          p,
          weight:
            (terms(p)?.guaranteed||p.games<(terms(p)?.minimum??0) ? 1000 : 0) + (terms(p)?.duty === 'Captain' ? 100 : 0) + p.m * (0.6 + random()),
        }))
        .sort((a, b) => b.weight - a.weight)
        .map((x) => x.p);
      const attack = players
        .slice()
        .sort(
          (a, b) =>
            (terms(b)?.duty === 'Death' && b.d ? 999 : (b.d ?? 0)) -
            (terms(a)?.duty === 'Death' && a.d ? 999 : (a.d ?? 0)),
        )
        .slice(0, 5);
      const side = [...attack, ...players.filter((p) => !attack.includes(p)).slice(0, 6)].sort(
        (a, b) => b.r / b.m - a.r / a.m,
      );
      for (const p of [...side]) {
        const duty = terms(p)?.duty;
        if (duty === 'Open' || duty === 'Finish') {
          side.splice(side.indexOf(p), 1);
          side.splice(duty === 'Open' ? 0 : 5, 0, p);
        }
        if (duty === 'Death' && attack.includes(p)) {
          attack.splice(attack.indexOf(p), 1);
          attack.push(p);
        }
      }
      side.forEach((p) => p.games++);
      return { attack, side };
    };
    const x = xi(a),
      y = xi(b);
    function innings(bat: Member[], bowl: Member[], target = Infinity) {
      let runs = 0,
        w = 0,
        balls = 0,
        strike = 0,
        other = 1;
      while (balls < limit && w < 10 && runs < target) {
        const p = bat[strike]!,
          q = bowl[Math.floor(balls / block) % 5]!;
        const rate = (p.r + 100) / (p.b + 80),
          economy = ((q.c ?? 0) + 135) / ((q.d ?? 0) + 100);
        balls++;
        p.balls++;
        q.delivered++;
        if (random() < 0.028 + (((q.w ?? 0) + 4) / ((q.d ?? 0) + 100)) * 0.5) {
          w++;
          q.wickets++;
          strike = w + 1;
        } else {
          const r =
            random() +
            Math.min(0.065, Math.max(-0.07, (rate + economy - 2.6) * 0.065)) +
            (balls > limit * 0.8 ? 0.04 : 0);
          const v = r < 0.32 ? 0 : r < 0.71 ? 1 : r < 0.805 ? 2 : r < 0.94 ? 4 : 6;
          p.runs += v;
          q.against += v;
          runs += v;
          if (v % 2) [strike, other] = [other, strike];
        }
        if (!(balls % block)) [strike, other] = [other, strike];
      }
      return { runs, w, balls: w === 10 ? limit : balls };
    }
    const first = innings(x.side, y.attack),
      second = innings(y.side, x.attack, first.runs + 1);
    const tied = first.runs === second.runs;
    const winner = tied ? (random() < 0.5 ? a : b) : first.runs > second.runs ? a : b;
    if (stage === 'League')
      for (const [club, line, opp] of [
        [a, first, second],
        [b, second, first],
      ] as const) {
        const row = table.find((t) => t.club === club)!;
        row.played++;
        row.wins += Number(winner === club);
        row.scored += line.runs;
        row.allowed += opp.runs;
        row.balls += line.balls;
        row.bowled += opp.balls;
        row.nrr = block * (row.scored / row.balls - row.allowed / row.bowled);
      }
    games.push({
      stage,
      a,
      b,
      score: first.runs + '/' + first.w + ' · ' + second.runs + '/' + second.w + (tied ? ' (tiebreak)' : ''),
      winner,
    });
    return winner;
  }
  const completed=Math.floor(fixtures.length*circuitClock(index,fraction));
  fixtures.forEach(([a, b], i) => {
    if (i < completed) game(a, b, 'League');
    else games.push({ stage: 'League', a, b, score: 'Scheduled', winner: '' });
  });
  table.sort((a, b) => b.wins - a.wins || b.nrr - a.nrr);
  let champion = '';
  if (completed === fixtures.length) {
    const [a, b, c, d] = table.map((t) => t.club) as [string, string, string, string];
    if (index === 2) champion = game(a, game(b, c, 'Eliminator'), 'Final');
    else {
      const q = game(a, b, 'Qualifier'),
        e = game(c, d, 'Eliminator');
      champion = game(q, game(q === a ? b : a, e, 'Qualifier 2'), 'Final');
    }
  }
  games.forEach((g,i)=>g.date=circuitDate(index,year,i/fixtures.length));
return { roster, unavailable, table, games, transfers, champion, source: source.season };
}
const cache = new Map<string, ReturnType<typeof simulate>>();
export function tour(index: number, seed: string, year: number, fraction = 1, affiliate?: Affiliate) {
  const key = JSON.stringify([index, seed, year, fraction, affiliate?.index === index ? affiliate : affiliate?.rivals?.filter(r=>r.index===index&&r.year===year)??null]);
  let result = cache.get(key);
  if (!result) {
    result = simulate(index, seed, year, fraction, affiliate);
    if (cache.size >= 32) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
  }
  return result;
}
export function tourLines(name: string, seed: string, year: number, fraction: number, affiliate?: Affiliate) {
  const lines = [];
  for (const [i, event] of tours.entries()) {
    const p = tour(i, seed, year, fraction, affiliate).roster.find(
      (q) => q.name === name && !q.id.startsWith('loan-'),
    );
    if (p?.games)
      lines.push({
        event,
        games: p.games,
        runs: p.runs,
        wickets: p.wickets,
        rate: Math.round((100 * p.runs) / Math.max(1, p.balls)),
        economy: +((6 * p.against) / Math.max(1, p.delivered)).toFixed(2),
      });
  }
  return lines;
}

export const windows = ['Dec–Jan', 'Jan–Feb', 'Aug', 'Aug–Sep', 'Dec–Jan', 'Jun–Jul', 'Jan–Feb', 'Nov–Dec'];

const clashes = data.map(
  (source, index) =>
    new Set(
      source.players
        .filter((p) =>
          data.some(
            (league, j) =>
              j !== index &&
              windows[j]!.split('–').some((m) => windows[index]!.includes(m)) &&
              league.players.some((q) => q.id === p.id && (q.m > p.m || (q.m === p.m && j < index))),
          ),
        )
        .map((p) => p.id),
    ),
);

const starts=[-17,8,211,233,-27,166,0,318],duration=[44,33,29,34,35,29,42,25];
export function circuitDate(i:number,y:number,part:number){return new Date(Date.UTC(y,0,1+starts[i]!+Math.floor(duration[i]!*part))).toISOString().slice(0,10)}
export function circuitClock(i:number,progress:number){
if(progress>=1)return progress;
return Math.max(0,Math.min(1,(progress*390-30-starts[i]!)/duration[i]!))
}

export function seasonFraction(i:number,part:number){return (30+starts[i]!+duration[i]!*part)/390}
