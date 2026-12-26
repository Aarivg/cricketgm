import { worldInternational } from './worldPlayers.ts';
import { direction, timelineFit } from './direction.ts';
import { clubLines } from './clubStats.ts';
import { roll } from '../rng.ts';
import { ROLES, ROLE_PLURAL, type LotEntry } from '../types.ts';
import { SOURCE } from './source.ts';
import { overall } from './lineup.ts';
import { attributes } from './development.ts';
import type { League, DPlayer } from './types.ts';

const status = new Map(SOURCE.auctionPlayers.map(p => [p.id,p.capStatus]));
export function capped(p: DPlayer) {
  const supplied = status.get(p.id);
  if (supplied === 'capped' || p.international?.length || worldInternational(p.id)) return true;
  // International selection after the snapshot is simulated. Once selected, a player stays capped.
  return (!supplied && p.origin === 'retained-2027' && (p.overseas || (p.ratings[0]?.[1] ?? overall(p)) >= 77))
    || p.nationalEnd !== undefined
    // Keep cap status earned under the previous rules in older careers.
    || (p.international === undefined && p.seasons.some(s=>s.m>=8 && (s.runs>=300 || s.wkts>=13)));
}
export const slabs = [1800,1400,1100,1800,1400,1100,1800,1400];
export function auctionSets(pool: DPlayer[]) {
  const ranked = [...pool].sort((a,b) => overall(b)-overall(a) || a.id.localeCompare(b.id));
  const marquee = ranked.filter(p => capped(p) && overall(p) >= 78).slice(0,12);
  const remaining = ranked.filter(p => !marquee.includes(p));
  const order: LotEntry[] = [], setNames: Record<string,string> = {};
  function add(group: DPlayer[], label: string) {
    if (!group.length) return;
    const setId = 'S' + (Object.keys(setNames).length+1);
    setNames[setId] = label;
    for (const p of group) order.push({ playerId:p.id, setId, basePrice:p.basePrice, overseas:p.overseas });
  }
  add(marquee.slice(0,6),'Marquee 1');
  add(marquee.slice(6),'Marquee 2');
  const sets = [true,false].flatMap(flag => ROLES.map(role => ({
    players: remaining.filter(p => capped(p) === flag && p.role === role),
    label: (flag ? 'Capped ' : 'Uncapped ') + ROLE_PLURAL[role].toLowerCase(),
  })));
  for (let round=1; sets.some(x => x.players.length); round++) {
    for (const set of sets) add(set.players.splice(0,7), set.label + ' · ' + round);
  }
  return { order, setNames };
}

const identity: Record<string,string> = { CSK:'Continuity', MI:'Development', RCB:'Star power', RR:'Youth', KKR:'Versatility', SRH:'Power hitting', GT:'Balance', PBKS:'Rebuild', DC:'Young core', LSG:'Matchups' };
export function strategy(l: League, id: string) {
  const years = l.history.flatMap(h => h.table.filter(t => t.teamId === id));
  const last = years.at(-1);
  const {mode}=direction(l,id);
  const bowling = !!last && last.runsAgainst / last.ballsAgainst > 1.5;
  const focus = !last ? 'Best available' : bowling ? 'Contain runs' : 'Batting depth';
  const coach = l.teams[id]?.coach ? l.players[l.teams[id]!.coach!] : undefined;
  return { label: [identity[id] ?? 'Balance', mode, focus, coach && 'Coach ' + coach.name].filter(Boolean).join(' · '),
    fit(p: DPlayer) {
      const a = attributes(p), familiar = p.seasons.flatMap(clubLines).some(s => s.teamId === id && s.m >= 6);
      const youth = p.age <= 24, star = overall(p) >= 83;
      const preferred = id === 'CSK' ? familiar : id === 'MI' ? youth && a.dedication > 68 : id === 'RCB' ? star :
        id === 'KKR' ? p.role === 'AR' : id === 'SRH' ? a.power >= 80 : id === 'LSG' ? Math.max(p.profile.skills.spin,p.profile.skills.pace) >= 83 :
        ['RR','DC','PBKS'].includes(id) ? youth : Math.abs(p.bat-p.bowl) <= 10;
      return (l.history.length ? timelineFit(mode,p,l.season) : 1) + (preferred ? .115 : 0) + (familiar ? .045 : 0)
        + (last && (bowling ? p.bowl : p.bat) >= 75 ? .075 : 0)
        + (coach && coach.role === p.role ? .04 : 0);
    } };
}

// Appoint former players after consecutive bottom-half finishes.
export function appointCoaches(l: League) {
  const teams = { ...l.teams };
  const taken = new Set(Object.values(teams).map(t => t.coach));
  for (const t of Object.values(teams)) {
    if (l.history.length < 2 || !l.history.slice(-2).every(h => h.table.some(r => r.teamId === t.id && r.rank > h.table.length/2))) continue;
    const score = (p: DPlayer) => attributes(p).leadership + (p.seasons.flatMap(clubLines).some(s => s.teamId === t.id) ? 20 : 0) + roll(l.seed + t.id + p.id);
    const choice = Object.values(l.players).filter(p => p.retired && !taken.has(p.id) && p.origin !== 'prospect' && p.seasons.length).sort((a,b) => score(b)-score(a))[0];
    if (choice) {
      taken.add(choice.id);
      teams[t.id] = { ...t, coach:choice.id, style: attributes(choice).dedication >= 70 ? 'youth' : 'win-now' };
    }
  }
  return teams;
}
