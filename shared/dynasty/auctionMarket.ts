import { overall } from './lineup.ts';
import { projection } from './potential.ts';
import type { DPlayer, League, SeasonStats } from './types.ts';

const bound = (n:number, max:number) => Math.max(-max, Math.min(n,max));

// Runs above a neutral T20 scoring rate, with a wicket worth 10 runs.
// Shrink small samples and cap one exceptional season's effect on a bid.
export function recentImpact(s?:SeasonStats):number {
  if (!s) return 0;
  const bat = s.runs - 1.4*s.balls + 10*(s.balls/20-s.outs);
  const bowl = 1.4*s.bowlBalls - s.conceded + 10*(s.wkts-s.bowlBalls/20);
  return bound(6*(bat+bowl)/(180+s.balls+s.bowlBalls),1.5);
}

export function scoutingEdge(l:League,p:DPlayer) {
  const form = recentImpact(p.seasons.find(s=>s.season===l.season-1));
  const growth = p.age<=26 ? Math.min(1.5,Math.max(0,projection(l,p).pot-overall(p))*.16) : 0;
  const decline = Math.min(1.5,Math.max(0,p.age-32)*.25);
  return { form, upside:growth-decline };
}

// Count clubs competing for each comparable alternative, including this lot.
export function scarcityPremium(buyers:number,alternatives:number) {
  return 1 + Math.min(.2, .06*Math.max(0,buyers/(1+alternatives)-1));
}

// Ratings are ordered best first. A bench upgrade must clear a larger margin
// because it ties up a roster place for relatively few overs.
export function upgrade(ovr:number,same:number[],starters:number,depthMargin:number) {
  const starter=same[starters-1];
  if (starter===undefined || ovr>=starter+2) return 'starter';
  if (same.length>starters && ovr>=same[same.length-1]!+depthMargin) return 'depth';
  return null;
}
