import { expect, it } from 'vitest';
import { circuitForm, agingRate } from '../shared/dynasty/development.ts';
import { aboveRating, progress, seasonNorms } from '../shared/dynasty/progression.ts';
import { developSkills } from '../shared/dynasty/profile.ts';
import type { DPlayer, SeasonStats } from '../shared/dynasty/types.ts';
import { newLeague } from './dynasty-helpers.ts';

const l = newLeague('development');
const original = Object.values(l.players).find(p=>p.role==='AR' && p.contract)!;
const player:DPlayer = {...original,age:22,potential:84,bat:70,bowl:70,
  profile:{...original.profile,talent:{bat:70,bowl:70},skills:{powerplay:70,spin:70,pace:70,death:70}}};
const line:SeasonStats = {season:2028,teamId:l.userTeam,m:12,inn:12,runs:225,balls:150,outs:9,hs:55,fours:12,sixes:8,
  bowlBalls:180,conceded:270,wkts:11,bestW:3,bestR:20};
const norms = {...seasonNorms([],2028),rpb:1.5,opb:.06,cpb:1.5,wpb:.06,
  bat:{mx:70,my:0,slope:.015},bowl:{mx:70,my:0,slope:.015}};
const train = (s:SeasonStats,coach=0) => progress({...player,seasons:[s]},2028,l.seed,norms,l.rules,coach);

it('judges a death bowler against the scoring rate at the death and supports partial split histories',()=>{
  const n={...norms,context:{'Bowl · Death':1.5,'Bowl · Middle':.9}};
  const result=(phase:string,balls:number)=>aboveRating(player,{...line,splits:{[phase]:[balls,0,0,0,0]}},n).bowl!;
  expect(result('Bowl · Death',180)).toBeGreaterThan(result('Bowl · Middle',180));
  expect(result('Bowl · Death',90)).toBeCloseTo((result('Bowl · Death',180)+aboveRating(player,line,n).bowl!)/2);
});

it('keeps a one-ball result small and never turns a hot innings into hidden skill',()=>{
  const short={...line,balls:1,m:1,inn:1};
  const six=train({...short,runs:6,outs:0}), duck=train({...short,runs:0,outs:1});
  expect(Math.abs(six.bat-duck.bat)).toBeLessThan(.2);
  const hot=train({...line,runs:295}), cold=train({...line,runs:145});
  expect(hot.bat-cold.bat).toBeGreaterThan(2);
  expect(hot.profile.talent).toEqual(cold.profile.talent);
});

it('uses last season as evidence only when new deliveries are available',()=>{
  const move=(runs:number,balls=150)=>progress({...player,age:28,seasons:[{...line,season:2027,runs},{...line,runs:245,balls}]},
    2028,l.seed,norms,l.rules,0,[norms]).bat;
  expect(move(280)).toBeGreaterThan(move(150));
  expect(move(280,0)).toBe(move(150,0));
});

it('gives all-rounders discipline-specific reps and reports the academy contribution after caps',()=>{
  const unused={...line,bowlBalls:0,wkts:0,conceded:0};
  const full=train(line,3), bat=train(unused,3);
  expect(full.bat).toBe(bat.bat);
  expect(full.profile.talent.bowl).toBeGreaterThan(bat.profile.talent.bowl);
  expect(full.change.bowl!.coaching).toBeCloseTo(full.bowl-train(line).bowl);
  expect(full.change.bat!.to).toBe(full.bat);
});

it('models different aging for pace and spin without changing a young batter',()=>{
  const age=(age:number,bowlStyle:'pace'|'spin',key:'bat'|'bowl')=>agingRate({...player,age,bowlStyle},key,l.seed,l.rules);
  expect(age(34,'pace','bowl')).toBeLessThan(age(34,'spin','bowl'));
  expect(age(20,'pace','bat')).toBe(age(20,'spin','bat'));
});

it('keeps practice gains bounded and domestic runs separate from wickets',()=>{
  const domestic=[{event:'State T20',games:8,runs:400,wickets:0,rate:180,economy:11}];
  expect(circuitForm(domestic,'bat')).toBeGreaterThan(0);
  expect(circuitForm(domestic,'bowl')).toBeLessThan(0);
  let profile=player.profile;
  for(let i=0;i<12;i++) profile=developSkills({...player,profile:{...profile,practice:{spin:110,powerplay:0,pace:0,death:0}}},70,70,profile.talent);
  expect(profile.skills.spin).toBeGreaterThan(profile.skills.pace);
  expect(profile.skills.spin).toBeLessThan(82);
});

it('credits actual domestic appearances without turning a great score into permanent ability',()=>{
  const trainDomestic=(games:number,runs:number)=>progress({...player,contract:null,seasons:[],
    domestic:[{event:'State T20',games,runs,wickets:games,rate:150,economy:8}]},2028,l.seed,norms,l.rules);
  const full=trainDomestic(20,600), cameo=trainDomestic(1,30);
  expect(full.profile.talent.bat).toBeGreaterThan(cameo.profile.talent.bat);
  expect(full.profile.talent).toEqual(trainDomestic(20,100).profile.talent);
});
