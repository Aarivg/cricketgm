import { bonus as staffing } from './staff.ts';
import { circuitForm } from './development.ts';
import { roll } from '../rng.ts';
import type { DPlayer, Profile, Skills, Injury, League } from './types.ts';

export const emptyPractice = (): Skills => ({ powerplay: 0, death: 0, spin: 0, pace: 0 });
export const rating = (x: number) => Math.round(Math.min(95, Math.max(1, x)) * 10) / 10;

export function profileFor(p: Pick<DPlayer, 'age' | 'id' | 'bat' | 'bowl'>, seed: string): Profile {
  const draw = (key: string) => roll(`${seed}|profile|${p.id}|${key}`);
  const spread = p.age <= 24 ? 10 : 5;
  const talent = (base: number, key: string) => base ? rating(base + (draw(key) * 2 - 1) * spread) : 0;
  const specialty = (base: number, key: string) => base ? rating(base + (draw(key) - 0.5) * 22) : 0;
  return {
    talent: { bat: talent(p.bat, 'bat'), bowl: talent(p.bowl, 'bowl') },
    skills: { powerplay: specialty(p.bat, 'pp'), spin: specialty(p.bat, 'spin'), pace: specialty(p.bat, 'pace'), death: specialty(p.bowl, 'death') },
    clutch: draw('clutch') < 0.2, confidence: 0, streak: 0, recovery: 0,
    practice: emptyPractice(), injuries: [],
  };
}

export function scoutReport(l: League, p: DPlayer): string {
  const key = p.role === 'PACE' || p.role === 'SPIN' || (p.role === 'AR' && p.bowl > p.bat) ? 'bowl' : 'bat';
  const error = (1-.18*((l.career.departments?.Scouting??0)+staffing(l,'Scouting')))*(roll(`${l.seed}|scout|${p.id}|${l.season}`) - 0.5) * (8 - l.career.academy * 2);
  const gap = p.profile.talent[key] - p[key] + error;
  const verdict = gap > 3 ? 'looks underrated' : gap < -3 ? 'may be overrated' : 'looks close to the rating';
  const range = 6 - l.career.academy;
  const form = p.domestic?.length ? circuitForm(p.domestic,key) : 0;
  const middle = Math.round(p[key] + gap + form);
  const forecast = Math.round(middle + Math.min(8,Math.max(0,27-p.age)*.9) - Math.max(0,p.age-31)*1.2);
  const band = (v:number) => Math.max(1,Math.min(95,v-range)) + '–' + Math.max(1,Math.min(95,v+range));
  return `${key === 'bat' ? 'Batting' : 'Bowling'} ${verdict}. Current estimate ${band(middle)}. ${form ? 'Circuit form ' + (form > 0 ? 'positive. ' : 'below par. ') : ''}Two-year projection ${band(forecast)}. ${['Low','Moderate','Good','High'][l.career.academy]} confidence. ${p.profile.clutch ? 'Composed under playoff pressure.' : 'Can tighten up in the playoffs.'}`;
}

export function hurtPlayer(p: DPlayer, injury: Injury): DPlayer {
  const profile = p.profile;
  const { what, kind, matches, since } = injury;
  const loss = kind === 'long' ? 2 : 0;
  const reduce = (x: number) => x ? rating(x - loss) : 0;
  const { powerplay, death, spin, pace } = profile.skills;
  return { ...p, injury, bat: reduce(p.bat), bowl: reduce(p.bowl),
    profile: { ...profile, recovery: loss ? 3 : 1,
      injuries: [...profile.injuries, { what, kind, matches, since }],
      talent: { bat: reduce(profile.talent.bat), bowl: reduce(profile.talent.bowl) },
      skills: { powerplay: reduce(powerplay), death: reduce(death), spin: reduce(spin), pace: reduce(pace) },
    },
  };
}

export function afterMatch(p: DPlayer, swing: number, usage: Skills[]): Profile {
  const profile = p.profile;
  const practice = { ...profile.practice };
  for (const line of usage) {
    for (const k of Object.keys(practice) as (keyof Skills)[]) practice[k] += line[k];
  }
  const direction = swing > 0.4 ? 1 : swing < -0.4 ? -1 : 0;
  const streak = Math.sign(profile.streak) === direction ? profile.streak + direction : direction;
  const confidence = Math.round(Math.max(-10, Math.min(10, profile.confidence * 0.75 + swing + Math.sign(streak) * Math.min(2, Math.abs(streak) / 2)))) || 0;
  return { ...profile, practice, streak, confidence, recovery: Math.max(0, profile.recovery - 1) };
}

/** Specialties follow the main discipline plus extra growth for balls actually faced or bowled in that situation. */
export function developSkills(p: DPlayer, bat: number, bowl: number, talent: Profile['talent'], evidence: Skills = emptyPractice()): Profile {
  const profile = p.profile;
  const skills = { ...profile.skills };
  for (const key of Object.keys(skills) as (keyof Skills)[]) {
    if (!skills[key]) continue;
    const delta = key === 'death' ? bowl - p.bowl : bat - p.bat;
    const practice = Math.min(1, profile.practice[key] / (key === 'death' ? 48 : 90));
    const base = key === 'death' ? bowl : bat;
    const edge = skills[key] + delta - base;
    // Room to improve shrinks as a specialist gets further ahead of his base skill.
    const training = (p.age <= 27 ? 1.35 : .45) * practice * Math.max(0,1-edge/12);
    const updated = edge * .95 + training + evidence[key];
    skills[key] = rating(base + Math.max(-14,Math.min(14,updated)));
  }
  return { ...profile, talent, skills, practice: emptyPractice() };
}
