import { roll } from '../rng.ts';
import type { League } from './types.ts';
import { venueFor } from './season.ts';

// These are game tuning values, not measured ground statistics.
interface Ground { name: string; dew: number; crowd: number; profile: string }
const grounds: Record<string,Ground> = {
  CSK: { name:'Chepauk', dew:.32, crowd:1.2, profile:'Slow surface, grip for spin' },
  MI: { name:'Wankhede Stadium', dew:.67, crowd:1.2, profile:'Fast outfield, rewarding chases' },
  GT: { name:'Narendra Modi Stadium', dew:.36, crowd:1, profile:'Alternating red and black soil strips' },
  KKR: { name:'Eden Gardens', dew:.52, crowd:1.45, profile:'Loud home support, variable bounce' },
  RCB: { name:'M. Chinnaswamy Stadium', dew:.38, crowd:1.15, profile:'Short boundaries, high scoring' },
  SRH: { name:'Rajiv Gandhi Stadium', dew:.47, crowd:1, profile:'True bounce for stroke play' },
  DC: { name:'Arun Jaitley Stadium', dew:.42, crowd:1, profile:'Compact square boundaries' },
  LSG: { name:'Ekana Stadium', dew:.3, crowd:1, profile:'Low bounce, rewards changes of pace' },
  RR: { name:'Sawai Mansingh Stadium', dew:.27, crowd:1, profile:'Room to defend the square boundaries' },
  PBKS: { name:'Mullanpur', dew:.44, crowd:1, profile:'New-ball seam movement' },
  GUW: { name:'Barsapara', dew:.55, crowd:1, profile:'Quick outfield, damp evenings' },
  IDR: { name:'Holkar Stadium', dew:.36, crowd:1, profile:'Short straight boundaries' },
  RNC: { name:'JSCA Stadium', dew:.31, crowd:1, profile:'Gripping surface for cutters' },
  VZG: { name:'Visakhapatnam', dew:.59, crowd:1, profile:'Coastal humidity, late dew' },
};

export const ground = (id: string) => grounds[id] ?? { name:id, dew:.4, crowd:1, profile:'Balanced conditions' };

export function surface(seed: string, id: string) {
  const [career, fixture] = seed.split('|match|');
  const annual = roll(career + '|square|' + fixture?.slice(0,4) + '|' + id) - .5;
  const strip = roll(seed + '|strip|' + id);
  const soil = id === 'GT' ? (strip < .5 ? 'Black soil' : 'Red soil') : '';
  const turn = soil ? (strip < .5 ? 3 : -2) : Math.round(annual * 2);
  return { soil, turn, runs:annual * .06 - turn * .012, dew:ground(id).dew + annual * .16 };
}

export function groundRecord(l: League, id: string) {
  const games = l.fixtures.filter(f => f.result && venueFor(l,f) === id);
  if (!games.length) return 'First match here this season';
  const par = Math.round(games.reduce((sum,f) => sum + f.result!.innings[0].runs,0) / games.length);
  const chases = games.filter(f => f.result!.innings[1].teamId === f.result!.winner).length;
  return 'First innings average ' + par + ' · ' + chases + ' successful chases in ' + games.length;
}
