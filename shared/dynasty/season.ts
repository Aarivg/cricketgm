import { roll } from '../rng.ts';
import type { TeamId } from '../types.ts';
import type { DynastyRules } from './rules.ts';
import type { Fixture, League, TableRow } from './types.ts';

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const seededOrder = <T extends string>(items: readonly T[], key: string): T[] =>
  items.map((v) => ({ v, r: roll(`${key}|${v}`) })).sort((a, b) => a.r - b.r || (a.v < b.v ? -1 : 1)).map((x) => x.v);

type Pair = [TeamId, TeamId];
/** Ten teams: two seeded groups of five. Own group twice, one cross-group partner twice, the other four once. */
function roundsForTen(draw: readonly TeamId[]): Pair[][] {
  const A = draw.slice(0, 5), B = draw.slice(5);
  const rounds: Pair[][] = [];
  for (let leg = 0; leg < 2; leg++) for (let k = 0; k < 5; k++) {
    // Team k in each group sits out its group round and meets its partner instead.
    const round: Pair[] = [leg ? [B[k]!, A[k]!] : [A[k]!, B[k]!]];
    for (const g of [A, B]) for (const d of [1, 2]) {
      const x = g[(k + d) % 5]!, y = g[(k + 5 - d) % 5]!;
      round.push(leg ? [y, x] : [x, y]);
    }
    rounds.push(round);
  }
  for (let d = 1; d <= 4; d++) rounds.push(A.map((a, i) => (d <= 2 ? [a, B[(i + d) % 5]!] : [B[(i + d) % 5]!, a]) as Pair));
  return rounds;
}
/**
 * Any larger even number of teams: everyone meets once, then the first few rounds are played again with the venue switched.
 * Single meetings get their venue by walking round each closed loop of them, which leaves every team level at home and away.
 */
function roundsForMany(draw: readonly TeamId[]): Pair[][] {
  const n = draw.length, single: Pair[][] = [];
  for (let k = 0; k < n - 1; k++) {
    const at = (i: number) => (i === 0 ? draw[0]! : draw[1 + ((i - 1 + k) % (n - 1))]!);
    single.push(Array.from({ length: n / 2 }, (_, i): Pair => [at(i), at(n - 1 - i)]));
  }
  // Every side plays five opponents twice and the rest once.
  const again = 5;
  const open = new Map(draw.map((t): [TeamId, Pair[]] => [t, []]));
  for (const round of single.slice(again)) for (const m of round) for (const t of m) open.get(t)!.push(m);
  const done = new Set<Pair>();
  for (const from of draw) for (let at = from; ;) {
    const m = open.get(at)!.find((x) => !done.has(x));
    if (!m) { if (at === from) break; throw new Error('The schedule does not balance'); }
    done.add(m);
    if (m[0] !== at) m.reverse();
    at = m[1];
  }
  return [...single, ...single.slice(0, again).map((round) => round.map(([x, y]): Pair => [y, x]))];
}

/** Read the saved calendar so a season already in progress keeps its original length. */
export const leagueRounds = (fixtures: readonly Fixture[]) =>
  fixtures.findLast(f => f.stage === 'league')?.round ?? 0;

export function seasonProgress(fixtures: readonly Fixture[]) {
  const total = leagueRounds(fixtures);
  const next = fixtures.find(f => f.stage === 'league' && !f.result);
  return { total, completed: next ? next.round - 1 : total };
}

/** One match per team per round. Ten, twelve and fourteen teams play 14, 16 and 18 rounds respectively. */
export function makeSchedule(teams: readonly TeamId[], season: number, seed: string, r: DynastyRules): Fixture[] {
  const divisions=r.tiers??r.format;
  if(divisions){
    const {upper,rounds}=divisions;
    const groups=upper.length?[upper,teams.filter(t=>!upper.includes(t))]:[teams];
    const list:Fixture[]=[];
    for(const group of groups){
      const ring=seededOrder(group,seed+season);
      if(ring.length%2)ring.push('');
      for(let leg=0;leg<rounds;leg++)for(let j=0;j<ring.length-1;j++){
        const round=leg*(ring.length-1)+j+1;
        for(let i=0;i<ring.length/2;i++){
          const a=ring[i]!,b=ring[ring.length-i-1]!;
          if(!a||!b)continue;
          const reverse=(leg+(i?i:j))%2;
          list.push({id:season+'-'+(list.length+1),stage:'league',round,date:addDays(season+'-'+r.season.start,(round-1)*3+i%2),home:reverse?b:a,away:reverse?a:b,result:null});
        }
        ring.splice(1,0,ring.pop()!);
      }
    }
    return list.sort((a,b)=>a.date.localeCompare(b.date))
  }
  if (![10, 12, 14].includes(teams.length)) throw new Error('The schedule needs 10, 12 or 14 teams');
  const draw = seededOrder(teams, `${seed}|${season}|groups`);
  const rounds = teams.length === 10 ? roundsForTen(draw) : roundsForMany(draw);
  const size = teams.length / 2;

  const order = seededOrder(rounds.map((_, i) => String(i)), `${seed}|${season}|rounds`).map(Number);
  const start = `${season}-${r.season.start}`;
  // Use four-day rounds and extra double-headers after expansion to keep the March–May window.
  const roundDays = teams.length === 10 ? r.season.roundDays : Math.min(4, r.season.roundDays);
  const perDay = r.season.matchesPerDay.slice(0, roundDays);
  for (let extra = size - perDay.reduce((a, b) => a + b, 0), d = perDay.length - 1; extra > 0; extra--, d = d ? d - 1 : perDay.length - 1) perDay[d]!++;
  const lastDay = new Set<TeamId>();
  return order.flatMap((ri, n) => {
    const games = seededOrder(rounds[ri]!.map((_, i) => String(i)), `${seed}|${season}|day|${ri}`).map((i) => rounds[ri]![Number(i)]!);
    // Give clubs from the previous double-header a rest before their next game.
    if (teams.length > 10 && lastDay.size) {
      const rested = ([a,b]: Pair) => Number(!lastDay.has(a) && !lastDay.has(b));
      games.sort((a,b) => rested(b) - rested(a));
    }
    lastDay.clear();
    let day = 0, used = 0;
    return games.map(([home, away], i): Fixture => {
      while (used >= (perDay[day % perDay.length] ?? 1)) { day++; used = 0; }
      used++;
      if (day === roundDays - 1) { lastDay.add(home); lastDay.add(away); }
      return { id: `${season}-${String(n * size + i + 1).padStart(2, '0')}`, stage: 'league', round: n + 1, date: addDays(start, n * roundDays + day), home, away, result: null };
    });
  });
}

/** Net run rate from whole runs and balls. A side that is all out is charged its full allotment of balls. */
export const netRunRate = (runsFor: number, ballsFor: number, runsAgainst: number, ballsAgainst: number) =>
  (ballsFor ? (runsFor * 6) / ballsFor : 0) - (ballsAgainst ? (runsAgainst * 6) / ballsAgainst : 0);

export function standings(teams: readonly TeamId[], fixtures: readonly Fixture[], r: DynastyRules): TableRow[] {
  const rows = new Map(teams.map((id): [TeamId, TableRow] => [id, { teamId: id, rank: 0, played: 0, wins: 0, losses: 0, points: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0, nrr: 0 }]));
  const beat = new Map<string, number>();
  const full = r.season.maxOvers * 6;
  for (const f of fixtures) {
    if (f.stage !== 'league' || !f.result) continue;
    if (f.result.winner === 'NR') {
      for (const id of [f.home, f.away]) {
        const row = rows.get(id)!;
        row.played++;
        row.points += r.season.pointsForWin / 2;
      }
      continue;
    }
    const [first,b]=f.result.innings,rain=f.result.rain;
    const a=rain?{...first,runs:rain.par,balls:rain.overs*6}:first;
    for (const [me, them] of [[a, b], [b, a]] as const) {
      const row = rows.get(me.teamId)!;
      row.played++;
      row.runsFor += me.runs; row.ballsFor += me.wkts === 10 ? (rain?rain.overs*6:full) : me.balls;
      row.runsAgainst += them.runs; row.ballsAgainst += them.wkts === 10 ? (rain?rain.overs*6:full) : them.balls;
      if (f.result.winner === me.teamId) {
        row.wins++; row.points += r.season.pointsForWin;
        if (r.bonusPoint && !rain && !f.result.superOver &&
          (me===a ? a.runs-b.runs>=50 : full-b.balls>=24)) row.points++;
        const k = `${me.teamId}>${them.teamId}`;
        beat.set(k, (beat.get(k) ?? 0) + 1);
      } else row.losses++;
    }
  }
  for (const x of rows.values()) x.nrr = netRunRate(x.runsFor, x.ballsFor, x.runsAgainst, x.ballsAgainst);
  const list = [...rows.values()];
  // Head-to-head is measured against everyone level on the keys before it, so the order is always consistent.
  const before = r.season.tieBreakers.slice(0, Math.max(0, r.season.tieBreakers.indexOf('headToHead')));
  const value = (x: TableRow, k: string) => (k === 'points' ? x.points : k === 'wins' ? x.wins : k === 'netRunRate' ? Math.round(x.nrr * 1e6) : 0);
  const level = (x: TableRow, y: TableRow) => before.every((k) => value(x, k) === value(y, k));
  const h2h = new Map(list.map((x) => [x.teamId, list.filter((y) => y !== x && level(x, y)).reduce((n, y) => n + (beat.get(`${x.teamId}>${y.teamId}`) ?? 0), 0)]));
  list.sort((x, y) => {
    for (const k of r.season.tieBreakers) {
      const d = k === 'headToHead' ? h2h.get(y.teamId)! - h2h.get(x.teamId)! : k === 'teamId' ? 0 : value(y, k) - value(x, k);
      if (d) return d;
    }
    return x.teamId < y.teamId ? -1 : 1;
  });
  const upper=r.tiers?.upper??r.format?.upper;
  if(upper?.length)list.sort((a,b)=>Number(upper.includes(b.teamId))-Number(upper.includes(a.teamId)));
  list.forEach((x, i) => { x.rank = i + 1; });
  return list;
}

// Preserve the draw of an expanded save that has already started the old qualifiers.
export function playoffPlaces(l: Pick<League, 'teams' | 'fixtures'> & Partial<Pick<League,'rules'>>) {
  if(l.rules?.policy)return l.rules.policy.spots;
  if(l.rules?.format)return l.rules.format.spots;
  return Object.keys(l.teams).length >= 12 && !l.fixtures.some(f => f.stage === 'Q1') ? 6 : 4;
}

const knockout = [
  { id: 'WC1', name: 'Wild card 1', home: 'seed:3', away: 'seed:6' },
  { id: 'WC2', name: 'Wild card 2', home: 'seed:4', away: 'seed:5' },
  { id: 'SF1', name: 'Semifinal 1', home: 'seed:1', away: 'wild:lower' },
  { id: 'SF2', name: 'Semifinal 2', home: 'seed:2', away: 'wild:higher' },
  { id: 'F', name: 'Final', home: 'winner:SF1', away: 'winner:SF2' },
];
const eight=[...[1,2,3,4].map(n=>({id:'QF'+n,name:'Quarterfinal '+n,home:'seed:'+n,away:'seed:'+(9-n)})),{id:'SF1',name:'Semifinal 1',home:'winner:QF1',away:'winner:QF4'},{id:'SF2',name:'Semifinal 2',home:'winner:QF2',away:'winner:QF3'},knockout[4]!];
export const bracket = (r: DynastyRules, places: number) => places===8?eight:places === 6 ? knockout : r.season.playoffs;
export const roundName = (l: League, id: string) => bracket(l.rules, playoffPlaces(l)).find(p => p.id === id)?.name ?? id;
export const finalGround = (l: League) => seededOrder(Object.keys(l.teams), l.seed + '|final|' + l.season)[0]!;
export const venueFor = (l: League, f: Fixture) => f.stage === 'F' && playoffPlaces(l) === 6 ? finalGround(l) : f.home;
export const isNeutral = (l: League, f: Fixture) => f.stage !== 'league' && (playoffPlaces(l) === 4 || f.stage === 'F');

const winnerOf = (f: Fixture) => f.result!.winner;
const loserOf = (f: Fixture) => (f.result!.winner === f.home ? f.away : f.home);

/** The next playoff match, once everyone in it is known. Null when the final has been played. */
export function nextPlayoff(table: readonly TableRow[], fixtures: readonly Fixture[], season: number, r: DynastyRules): Fixture | null {
  const done = new Map(fixtures.filter((f) => f.stage !== 'league').map((f) => [f.stage, f]));
  const spec = bracket(
    r,
    r.policy?.spots ?? r.format?.spots ?? (table.length >= 12 && !done.has('Q1') ? 6 : 4),
  ).find((p) => !done.has(p.id));
  if (!spec) return null;
  const who = (ref: string): TeamId => {
    const [kind, arg] = ref.split(':') as [string, string];
    if (kind === 'wild') {
      const survivors = table.filter(t => [winnerOf(done.get('WC1')!), winnerOf(done.get('WC2')!)].includes(t.teamId));
      return survivors[arg === 'higher' ? 0 : 1]!.teamId;
    }
    if (kind === 'seed') return table[Number(arg) - 1]!.teamId;
    return kind === 'winner' ? winnerOf(done.get(arg)!) : loserOf(done.get(arg)!);
  };
  const last = fixtures[fixtures.length - 1]!;
  return {
    id: `${season}-${spec.id}`, stage: spec.id, round: last.round + 1, date: addDays(last.date, r.season.playoffGapDays),
    home: who(spec.home), away: who(spec.away), result: null,
  };
}
