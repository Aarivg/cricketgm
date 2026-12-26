import {ledger} from './ledger.ts'
import {archiveCircuits,networkOf} from './tours.ts'
import {autoCaptain,delegated,manage} from './office.ts'
import {academyBoard,enroll,processCallUps} from './academy.ts'
import {pendingRight} from './affiliate.ts'
import {chemistry} from './chemistry.ts'
import {brokenPromise} from './management.ts'
import {states} from './states.ts'
import {motivationEffects} from './morale.ts'
import {coaching,accounts} from './affiliate.ts';
import {rivalNetwork,matchWindow} from './affiliate.ts';
function tired(p:DPlayer,date:string){
const days=p.load?Math.max(0,(Date.parse(date)-Date.parse(p.load.date))/86400000):0;
return Math.max(0,(p.load?.stress??0)-(days||0)*(5+attributes(p).fitness/12))
}
import {circuitIntake,loanLine} from './affiliate.ts'
import {archiveClass} from './archive.ts';
import {curve,chaseImpact} from './wins.ts';
import { circuitForm } from './development.ts';
import { recruit,rivalBonus,bonus as staffing } from './staff.ts';
import { personality } from './morale.ts';
import { INVITE_NOTE, INVITATIONS, registrations, eligibleRegister } from './register.ts';
import { evolveRules } from './evolution.ts';
import { careerPool,WORLD_PLAYERS,domesticPool,worldIntake, worldSource } from './worldPlayers.ts';
import { auctionReport } from './auctionReport.ts';
import { preseason } from './preview.ts';
import { direction } from './direction.ts';
import { happiness } from './morale.ts';
import { tradeMarket } from './tradeMarket.ts';
import { clubSeason } from './clubStats.ts';
import { internationalSeason } from './international.ts';
import { archiveMatch, rivalry } from './rivalry.ts';
/**
 * The dynasty loop. Every function takes a league and returns a new one, so a save is always a complete, lawful state.
 * auction -> season -> playoffs -> recap -> offseason -> auction -> ...
 */
import { rivalSwaps } from './management.ts';
import { appointCoaches, auctionSets, capped, slabs } from './market.ts';
import { addSplits, bestStand } from './splits.ts';
import { attributes, domestic } from './development.ts';
import { RECALL_SET, type AuctionSetup } from '../engine.ts';
import { callOrder } from '../order.ts';
import { formatCr } from '../money.ts';
import { hash, mulberry32, roll } from '../rng.ts';
import type { AuctionState, LotEntry, Role, TeamId } from '../types.ts';
import { EXPANSION_IDS, TEAM_IDS } from '../data.ts';
import { autoPick, autoSubs, isAvailable, lineupProblems, overall, selectionValue, subsProblems } from './lineup.ts';
import { finances, matchRecap, newCareer } from './career.ts';
import { afterMatch, hurtPlayer } from './profile.ts';
import { forecast, impacts, simulateMatch, type LiveBall } from './match.ts';
import { IDEAL, bowlingOptions, ratingValue, keepScore, roleDepth, squadOf } from './owners.ts';
import { newcomersFor } from './newcomers.ts';
import { progress, seasonForm, seasonNorms } from './progression.ts';
import { DEFAULT_RULES, capFor, cappedLimit, expandedRetentions, retentionLimit, isMegaSeason, nextMegaAfter, rulesSchema, type DynastyRules } from './rules.ts';
import { leagueRounds, makeSchedule, nextPlayoff, seededOrder, standings, roundName, venueFor, isNeutral, playoffPlaces } from './season.ts';
import { SOURCE_ID, openingOrder, openingPlayers, openingPurse } from './source.ts';
import type { AuctionPlan, Contract, DPlayer, DraftPick, ExpansionDraft, Fixture, League, MatchResult, RecordKey, SeasonStats, Transaction } from './types.ts';

export const SCHEMA = 9;
/** Every franchise in this league right now, originals first. */
export const teamIds = (l: Pick<League, 'teams'> & Partial<Pick<League,'rules'>>): TeamId[] => l.rules?.format?Object.keys(l.teams):[...TEAM_IDS, ...EXPANSION_IDS].filter((id) => id in l.teams);
export class RuleError extends Error {}
const next = (l: League, patch: Partial<League>): League => ({ ...l, ...patch, revision: l.revision + 1 });
const active = (l: League) => Object.values(l.players).filter((p) => p.retired === null);

// ---- starting ----

export function createLeague(o: { id: string; name: string; seed: string; userTeam: TeamId; rules?: DynastyRules }): League {
  const rules = rulesSchema.parse(o.rules ?? DEFAULT_RULES);
  rules.lineup.maxOverseas = 4;
  if (rules.ipl && !rules.format) rules.poolStart = 2027;
  if (!TEAM_IDS.includes(o.userTeam)) throw new RuleError('Unknown franchise');
  const players = Object.fromEntries(openingPlayers(o.seed).map((p) => [p.id, p]));
  // Preserve the source's lot order in the IPL preset.
  const { order, setNames } = rules.ipl ? openingOrder() : callOrder(openingOrder().order.map((o) => ({ ...o, role: players[o.playerId]!.role, rating: overall(players[o.playerId]!) })));
  const l: League = {
    app: 'paddle-up-dynasty', schema: SCHEMA, id: o.id, name: o.name, revision: 1, seed: o.seed, dataId: SOURCE_ID, rules,
    career: newCareer(), userTeam: o.userTeam, season: 2027, phase: 'auction', players,
    teams: Object.fromEntries(TEAM_IDS.map((id) => [id, { id, style: rules.teamStyles[id] ?? 'value', purse: openingPurse(id), lineup: null, subs: null }])),
    fixtures: [], auction: null, draft: null, agedFor: 2027, developed: 2026, decisions: { retain: [], release: [] }, notes: [], watch: [], history: [], records: {},
    transactions: Object.values(players).filter((p) => p.contract).map((p) => ({ season: 2027, type: 'opening', playerId: p.id, teamId: p.contract!.teamId, amount: p.contract!.salary })),
  };
  if (rules.ipl) return worldOpening(l,order,setNames);
  return { ...l, auction:planFor(l,'mini',order,setNames) };
}

/** Only before the auction starts. Keep the original 2027 lots in order
 * and interleave extra role sets after the corresponding published sets. */
export function prepareOpening(l:League):League {
  if (l.rules.format || !l.rules.ipl || l.season!==2027 || !l.auction) return l;
  return worldOpening(l,l.auction.setup.order,l.auction.setNames);
}

function worldOpening(l:League,original:LotEntry[],labels:Record<string,string>):League {
  const pool = l.rules.poolStart ? careerPool(WORLD_PLAYERS,l.seed,l.rules.poolStart) : WORLD_PLAYERS;
  // Opening prep also runs on reload. Never draw additional lots for an existing auction.
  const opening = !l.auction && l.rules.poolStart===2027 ? [...pool,...registrations(l.seed,2027,Object.values(l.players))] : pool;
  const extra=worldIntake(2027,Object.values(l.players),l.seed,opening);
  if (!extra.length) return l;
  const players={...l.players};
  for (const p of extra) players[p.id]=p;
  const setNames={...labels};
  const codes={BAT:'BA',AR:'AL',WK:'WK',PACE:'FA',SPIN:'SP'};
  const sets=new Map<string,DPlayer[]>();
  for (const p of extra.sort((a,b)=>overall(b)-overall(a))) {
    const after=(p.overseas?'':'U')+codes[p.role]+'1';
    const group=sets.get(after)??[];
    group.push(p);
    sets.set(after,group);
  }
  const order:LotEntry[]=[];
  for (const [i,lot] of original.entries()) {
    order.push(lot);
    if (original[i+1]?.setId===lot.setId) continue;
    const group=sets.get(lot.setId);
    if (!group) continue;
    for (const [j,p] of group.entries()) {
      const setId='WORLD-'+lot.setId+'-'+Math.floor(j/7);
      setNames[setId]=(p.overseas?'World':'Domestic')+' · '+p.role+' '+(1+Math.floor(j/7));
      order.push({playerId:p.id,setId,basePrice:p.basePrice,overseas:p.overseas});
    }
    sets.delete(lot.setId);
  }
  // A legacy save may have a different set structure.
  for (const group of sets.values()) for (const p of group) {
    setNames.WORLD='Additional players';
    order.push({playerId:p.id,setId:'WORLD',basePrice:p.basePrice,overseas:p.overseas});
  }
  const auction=planFor({...l,players},'mini',order,setNames);
  // Preserve the manager's first recall nomination when upgrading a save.
  const first=l.auction?.setup.recall?.[0];
  if (first && first!==planFor(l,'mini',original,labels).setup.recall?.[0]) {
    auction.setup.recall=[first,...auction.setup.recall!.filter(id=>id!==first)];
  }
  return {...l,players,auction};
}

export const RECALL_NAME = 'Final round · Top 10 unsold';
/** Players good enough to be called back if they go unsold, best first. */
export const recallList = (players: League['players'], order: readonly LotEntry[], r: DynastyRules): string[] =>
  order.map((o) => players[o.playerId]!).filter((p) => overall(p) >= r.pricing.recallFrom)
    .sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1)).map((p) => p.id);

export function matchRights(l: League, setup: AuctionSetup): NonNullable<AuctionSetup['rights']> {
  const expanded = expandedRetentions(l.rules,l.season);
  const {order} = setup;
  const released = l.transactions.filter(t => t.season === l.season && t.type === 'released');
  const formerOwners = new Set(released.map(t => t.teamId));
  const cards = Object.fromEntries(setup.teams.map(t => [t.id, formerOwners.has(t.id) ? Math.max(0, retentionLimit(l.rules,l.season) - t.squadCount) : 0]));
  const options: NonNullable<AuctionSetup['rights']>['options'] = {};
  for (const t of released) {
    if (!t.teamId || !cards[t.teamId]) continue;
    const p = l.players[t.playerId]!;
    if (!p || p.contract || !order.some(o => o.playerId === p.id)) continue;
    const category = capped(p);
    const limited = l.rules.ipl && (category || !expanded);
    const quota = (category ? cappedLimit(l.rules,l.season) : 2) - squadOf(l,t.teamId).filter(q => capped(q) === category).length;
    if (limited && quota <= 0) continue;
    options[p.id] = { ...(limited ? { capped:category, quota } : {}), teamId: t.teamId, limit: t.teamId === l.userTeam ? 0 : Math.round(ratingValue(overall(p)) * 1.65) };
  }
  return { cards, options };
}

function planFor(l: League, kind: 'mini' | 'mega', order: LotEntry[], setNames: Record<string, string>): AuctionPlan {
  const { squad } = l.rules;
  const setup: AuctionSetup = {
    datasetId: `dynasty:${l.id}:${l.season}`,
    limits: { maxSquad: squad.max, maxOverseas: squad.maxOverseas, minSquad: squad.min, minFillCost: squad.minFillCostLakh, maxRecall: l.rules.pricing.recallMax },
    order: order.map(o => ({ ...o, recallRating: overall(l.players[o.playerId]!) })), recall: recallList(l.players, order, l.rules),
    teams: teamIds(l).map((id) => {
      const s = squadOf(l, id);
      return { id, purse: l.teams[id]!.purse, squadCount: s.length, overseasCount: s.filter((p) => p.overseas).length };
    }),
  };
  if (l.rules.ipl) {
    const nominees = setup.teams.filter(t => t.id !== l.userTeam).flatMap(t => {
      const squad = squadOf(l,t.id);
      const need = (p:DPlayer) => IDEAL[p.role] - squad.filter(q => q.role === p.role).length;
      const pick = order.map(o => l.players[o.playerId]!).filter(p => p.basePrice <= t.purse && (!p.overseas || t.overseasCount < l.rules.squad.maxOverseas))
        .map(p => ({ p,score:overall(p) + 4*need(p) + 6*roll(l.seed+t.id+p.id) })).sort((a,b) => b.score-a.score)[0];
      return pick ? [pick.p.id] : [];
    });
    setup.recall = [...new Set([...nominees,...setup.recall!])];
  }
  if (kind === 'mega' && l.rules.retention.rightToMatch) {
    setup.rights = matchRights(l,setup);
  }
  return { id: `${l.id}:${l.season}`, kind, season: l.season, seed: `${l.seed}|${l.season}|auction`, setup, setNames: { ...setNames, [RECALL_SET]: RECALL_NAME } };
}

// ---- auction to season ----

export function contractEnd(l: League, kind: 'mini' | 'mega', price: number): number {
  const t = l.rules.contracts[kind];
  return Math.min(l.season + (price < t.cheapBelowLakh ? t.cheapSeasons : t.seasons) - 1, nextMegaAfter(l.rules, l.season) - 1);
}

/** Turns a finished auction into squads, tops up any short squad, and draws up the season. Refuses to run twice. */
export function finishAuction(l: League, s: AuctionState): League {
  if (l.phase !== 'auction' || !l.auction) throw new RuleError('There is no auction to finish.');
  if (s.datasetId !== l.auction.setup.datasetId) throw new RuleError('That auction belongs to a different season.');
  if (s.phase !== 'complete') throw new RuleError('The auction is still running.');
  const players = { ...l.players };
  const transactions: Transaction[] = [...l.transactions];
  const teams = { ...l.teams };
  for (const t of Object.values(s.teams)) {
    for (const b of t.bought) {
      const p = players[b.playerId]!;
      if (p.contract || p.retired !== null) throw new RuleError(`${p.name} is not free to be signed.`);
      players[p.id] = { ...p, unsigned: 0, contract: { teamId: t.id, salary: b.price, since: l.season, until: contractEnd(l, l.auction.kind, b.price), via: 'auction' } };
      transactions.push({ season: l.season, type: 'bought', playerId: p.id, teamId: t.id, amount: b.price,
        ...(s.history.some(h => h.playerId === p.id && h.matched) ? { note: 'Right to Match' } : {}) });
    }
    teams[t.id] = { ...teams[t.id]!, purse: t.purse, lineup: null, subs: null };
  }
  const fixtures = makeSchedule(teamIds(l), l.season, l.seed, l.rules);
  const auctionReports=[...(l.auctionReports??[]),auctionReport(l,s)];
  const ready=fillSquads(next(l, { players, teams, transactions, bidLimits:{}, auctionReports, fixtures, auction: null, phase: 'season', notes: [], watch: [] }));
  const opening = processCallUps(ready);
  return {...opening,previews:[...(opening.previews??[]),preseason(opening)]};
}

/** Brings every squad up to the minimum and makes sure it can field a lawful XI, at base price, in turn. */
export function fillSquads(l: League): League {
  const r = l.rules;
  const date = l.fixtures[0]!.date;
  const players = { ...l.players }, teams = { ...l.teams }, transactions = [...l.transactions], notes = [...l.notes];
  const mine = (id: TeamId) => Object.values(players).filter((p) => p.contract?.teamId === id);
  const legal = (id: TeamId) => autoPick(mine(id), r, date) !== null;
  const order = seededOrder(teamIds(l), `${l.seed}|${l.season}|fill`);
  const free = () => Object.values(players).filter((p) => !p.contract && p.origin !== 'prospect' && p.retired === null && isAvailable(p, date));

  for (let guard = 0; guard < 400; guard++) {
    const id = order.find((t) => mine(t).length < r.squad.min || !legal(t));
    if (!id) return next(l, { players, teams, transactions, notes });
    order.push(order.splice(order.indexOf(id), 1)[0]!);
    const squad = mine(id), ready = squad.filter((p) => isAvailable(p, date));
    const needWk = !ready.some((p) => p.role === 'WK');
    const needBowl = bowlingOptions(ready) < r.lineup.minBowlingOptions;
    const homeOnly = squad.filter((p) => p.overseas).length >= Math.min(r.squad.maxOverseas, ready.length >= 11 ? 0 : 99);
    const after = Math.max(0, r.squad.min - squad.length - 1) * r.squad.minFillCostLakh;
    const fillCost=(p:DPlayer)=>r.format?Math.min(p.basePrice,r.squad.minFillCostLakh):p.basePrice;
    const want = free()
      .filter((p) => (!needWk || p.role === 'WK') && (needWk || !needBowl || p.role === 'PACE' || p.role === 'SPIN' || p.role === 'AR') && !(p.overseas && homeOnly))
      .filter((p) => squad.length < r.squad.max && fillCost(p) + after <= teams[id]!.purse)
      .sort((a, b) => fillScore(b, squad) - fillScore(a, squad) || (a.id < b.id ? -1 : 1))[0];
    if (want) {
      const cost=fillCost(want);
      players[want.id] = { ...want, unsigned: 0, contract: { teamId: id, salary: cost, since: l.season, until: contractEnd(l, 'mini', want.basePrice), via: 'signing' } };
      teams[id] = { ...teams[id]!, purse: teams[id]!.purse - cost };
      transactions.push({ season: l.season, type: 'signed', playerId: want.id, teamId: id, amount: cost });
      notes.push({ teamId: id, text: `Signed ${want.name} on a fill contract (${formatCr(cost)}) to ${squad.length < r.squad.min ? 'reach the minimum squad' : 'be able to field a lawful XI'}.` });
      continue;
    }
    // After the last real keeper is sold, seek a reserve from a club with cover.
    // Preserve the contract price and both caps. Never sell the manager's players.
    if (needWk && squad.length < r.squad.max && !free().some(p=>p.role==='WK'&&!p.overseas)) {
      const reserve = Object.values(players)
        .filter(p => p.role==='WK' && p.contract && p.contract.teamId!==id && p.contract.teamId!==l.userTeam &&
          isAvailable(p,date) && p.contract.salary+after<=teams[id]!.purse &&
          (!p.overseas || squad.filter(q=>q.overseas).length<r.squad.maxOverseas))
        .sort((a,b)=>overall(a)-overall(b)||a.id.localeCompare(b.id))
        .find(p=>{
          const others=mine(p.contract!.teamId).filter(q=>q.id!==p.id);
          return others.length>=r.squad.min && others.some(q=>q.role==='WK' && overall(q)>=overall(p)) && autoPick(others,r,date);
        });
      if(reserve){
        const contract=reserve.contract!, from=contract.teamId, amount=contract.salary;
        players[reserve.id]={...reserve,contract:{...contract,teamId:id}};
        teams[from]={...teams[from]!,purse:teams[from]!.purse+amount};
        teams[id]={...teams[id]!,purse:teams[id]!.purse-amount};
        transactions.push({season:l.season,type:'transferred',teamId:id,playerId:reserve.id,amount,note:'Emergency keeper cover from '+from});
        notes.push({teamId:id,text:'Acquired '+reserve.name+' from '+from+' for wicketkeeping cover at '+formatCr(amount)+'.'});
        continue;
      }
    }
    // No room or money: free a place by releasing the least useful player who isn't covering the gap. Their salary comes back.
    const drop = squad.filter((p) => !(p.role === 'WK' && squad.filter((q) => q.role === 'WK').length === 1) && p.contract!.salary >= r.squad.minFillCostLakh)
      .sort((a, b) => (roleDepth(b, squad) - IDEAL[b.role]) - (roleDepth(a, squad) - IDEAL[a.role]) || overall(a) - overall(b) || (a.id < b.id ? -1 : 1))[0];
    if (!drop) throw new RuleError(`${id} cannot complete a lawful squad.`);
    players[drop.id] = { ...drop, contract: null };
    teams[id] = { ...teams[id]!, purse: teams[id]!.purse + drop.contract!.salary };
    transactions.push({ season: l.season, type: 'released', playerId: drop.id, teamId: id, amount: drop.contract!.salary, note: 'To make room for a lawful XI' });
    notes.push({ teamId: id, text: `Released ${drop.name} to make room for a lawful XI.` });
  }
  throw new RuleError('Squads could not be completed.');
}
const fillScore = (p: DPlayer, squad: readonly DPlayer[]) => overall(p) + 5 * Math.max(0, IDEAL[p.role] - squad.filter((q) => q.role === p.role).length);

// ---- playing ----

export const nextFixture = (l: League): Fixture | null => l.fixtures.find((f) => !f.result) ?? null;
export const nextUserFixture = (l: League): Fixture | null => l.fixtures.find((f) => !f.result && (f.home === l.userTeam || f.away === l.userTeam)) ?? null;
export const table = (l: League) => standings(teamIds(l), l.fixtures, l.rules);

/** The XI a team will field on a date: the user's own pick when set, otherwise the strongest lawful side. */
export function lineupFor(l: League, teamId: TeamId, date: string | null): { ids: string[]; problems: string[] } {
  const squad = squadOf(l, teamId);
  const own = teamId===l.userTeam&&delegated(l,'lineup')?null:l.teams[teamId]!.lineup;
  if (own) return { ids: own, problems: lineupProblems(own, squad, l.rules, date) };
  return projectedXI(l,teamId,date,squad);
}

/** Run the same opposition and venue selection on a proposed squad before a transfer. */
export function projectedXI(l: League, teamId: TeamId, date: string | null, squad: DPlayer[]): { ids: string[]; problems: string[] } {
  // If injuries leave no lawful side, injured players may be picked rather than the match being forfeited.
  const fixture = l.fixtures.find(f => !f.result && f.date === date && (f.home === teamId || f.away === teamId));
  let candidates = squad;
  if (fixture) {
    const opponent = squadOf(l, fixture.home === teamId ? fixture.away : fixture.home);
    const attack = opponent.filter(p => p.bowlStyle && isAvailable(p, date)).sort((a, b) => b.bowl - a.bowl).slice(0, 5);
    const spinShare = attack.filter(p => p.bowlStyle === 'spin').length / Math.max(1, attack.length);
    const { cond, dew } = forecast(`${l.seed}|match|${fixture.id}`, venueFor(l, fixture), l.rules);
    const mode=teamId===l.userTeam ? 'Compete' : direction(l,teamId).mode;
    const boost=mode==='Rebuild'?6:mode==='Develop'?5:mode==='Contend'?1:l.teams[teamId]!.style==='youth'?5:3;
    candidates = squad.map(p => {
      const { skills, recovery } = p.profile;
      const matchup=skills.spin*spinShare+skills.pace*(1-spinShare);
      const fit=matchup+(teamId===l.userTeam?((l.career.departments?.Analytics??0)+staffing(l,'Analytics'))*.1*(matchup-p.bat):0);
      // Selectors give high-upside prospects a chance in close calls, especially during a rebuild.
      const upside = p.age <= 23 ? Math.max(0, p.potential - overall(p)) : 0;
      const opportunity = Math.min(1, upside / 8) * boost;
      const surface = p.bowlStyle === 'spin' ? cond.spin - (dew ? 2 : 0) : cond.pace;
      return { ...p, bat: p.bat * 0.5 + fit * 0.35 + skills.powerplay * 0.15 + opportunity - recovery,
        bowl: p.bowl ? p.bowl * 0.8 + skills.death * 0.2 + surface + opportunity - recovery : 0 };
    });
  }
  const ids = autoPick(candidates, l.rules, date) ?? autoPick(candidates.map((p) => (p.injury ? { ...p, injury: null } : p)), l.rules, date);
  return ids ? { ids, problems: [] } : { ids: [], problems: ['This squad cannot field a lawful XI.'] };
}
/** The Impact Player substitutes a team names for a match: the user's own list when set (minus anyone unavailable), otherwise the best five on the bench. */
export function subsFor(l: League, teamId: TeamId, xi: readonly string[], date: string | null): string[] {
  const squad = squadOf(l, teamId);
  const own = l.teams[teamId]!.subs;
  if (own) return own.filter((id) => !xi.includes(id) && l.players[id] && l.players[id]!.contract?.teamId === teamId && isAvailable(l.players[id]!, date)).slice(0, l.rules.lineup.subs);
  return autoSubs(squad, xi, l.rules, date);
}
export function setSubs(l: League, ids: string[] | null): League {
  if (l.phase !== 'season' && l.phase !== 'playoffs') throw new RuleError('You can change the substitutes during the season.');
  if (ids) {
    const xi = lineupFor(l, l.userTeam, nextUserFixture(l)?.date ?? null).ids;
    const problems = subsProblems(ids, xi, squadOf(l, l.userTeam), l.rules);
    if (problems.length) throw new RuleError(problems.join(' '));
  }
  return next(l, { teams: { ...l.teams, [l.userTeam]: { ...l.teams[l.userTeam]!, subs: ids } } });
}
export function setLineup(l: League, ids: string[] | null): League {
  if (l.phase !== 'season' && l.phase !== 'playoffs') throw new RuleError('You can change the XI during the season.');
  if (ids) {
    const problems = lineupProblems(ids, squadOf(l, l.userTeam), l.rules, nextUserFixture(l)?.date ?? null);
    if (problems.length) throw new RuleError(problems.join(' '));
  }
  // A substitute who has just been picked in the XI leaves the substitutes.
  const t = l.teams[l.userTeam]!;
  const subs = t.subs && ids ? t.subs.filter((id) => !ids.includes(id)) : t.subs;
  return next(l, { teams: { ...l.teams, [l.userTeam]: { ...t, lineup: ids, subs } } });
}

/** Plays exactly one match, the next on the list, and everything that follows from it. */
export function playMatch(l: League, feed?: LiveBall[]): League {
  l=manage(l)
  if(!l.fixtures[0]?.result)l=recruit(l);
  if (l.phase !== 'season' && l.phase !== 'playoffs') throw new RuleError('There is no match to play.');
  const f = nextFixture(l);
  if (!f) throw new RuleError('There is no match to play.');
  const side = (teamId: TeamId) => {
    const x = lineupFor(l, teamId, f.date);
    if (x.problems.length) throw new RuleError(`${teamId === l.userTeam ? 'Your XI' : teamId} cannot play: ${x.problems.join(' ')}`);
    const unit = chemistry(
      l,
      teamId,
      x.ids.map((id) => l.players[id]!),
    );
    return {
      teamId,
      pair: unit.pair,
      cohesion: unit.boost,
      skipper: teamId === l.userTeam ? (delegated(l,"captain")?autoCaptain(l,x.ids):l.skipper) : undefined,
      overs: teamId === l.userTeam && !delegated(l,"bowling") ? l.overs : undefined,
      fixedOrder: !!l.teams[teamId]!.lineup,
      toss: teamId === l.userTeam ? l.career.toss : undefined,
      xi: x.ids.map((id) => l.players[id]!),
      subs: subsFor(l, teamId, x.ids, f.date).map((id) => l.players[id]!),
    };
  };
  const home = side(f.home), away = side(f.away);
  // Each player carries his season-long lift or dip into every match.
  const boost: Record<string, number> = {};
  for (const s of [home, away]) for (const p of [...s.xi, ...s.subs]) {
    const { confidence, recovery, clutch } = p.profile;
    const pressure = f.stage !== 'league';
    const a = attributes(p);
    const form = seasonForm(p, l.seed, l.season, l.rules) * (1 + (68 - a.consistency) / 90) + confidence * 0.35
      + (pressure ? (a.composure - 70) / 6 : 0) + (a.fitness - 70) / 22
      + ((s.teamId !== f.home || (f.stage === 'F' && playoffPlaces(l) === 6)) ? (a.adaptability - 70) / 18 : 0)
      + (Math.max(...s.xi.map(q => attributes(q).leadership)) - 85) / 10;
    const previous = l.history.at(-1)?.payroll;
    const familiar =
      previous?.[p.id]?.[0] === s.teamId ? s.xi.filter((q) => previous[q.id]?.[0] === s.teamId).length : 0;
    boost[p.id] =
      s.cohesion+(familiar >= 5 ? familiar * (a.leadership >= 85 ? 0.1 : 0.06) : 0) -
      Math.max(0, tired(p, f.date) - 30) / 15 +
      (pressure && clutch ? form * 0.3 + 1 : form - (pressure ? 2 : 0)) -
      recovery * 1.7 +
      (s.teamId === l.userTeam ? 0 : rivalBonus(l, s.teamId, 'Analytics') * 0.25);
  }
  const events=feed??[];
  const start=events.length;
  const result = simulateMatch({knockout:f.stage!=="league",
    wear: l.fixtures.filter((x) => x.result && venueFor(l, x) === venueFor(l, f)).length,
    feed: events,
    seed: `${l.seed}|match|${f.id}`,
    home,
    away,
    venue: venueFor(l, f),
    neutral: isNeutral(l, f),
    rules: l.rules,
    boost,
  });

  const players = { ...l.players };
  // Everyone who took the field, the Impact Player included.
  const cameOn = new Set((result.impact ?? []).map((x) => x.in));
  const played = [home, away].map((s) => ({ teamId: s.teamId, xi: [...s.xi, ...(s.subs ?? []).filter((p) => cameOn.has(p.id))] }));
  const deliveries=start?events.slice(start):events,limit=l.rules.season.maxOvers*6;
  result.odds=curve(deliveries,limit);
  updatePlayers(l, players, played, result, f, chaseImpact(deliveries,limit));
  const duels=new Set<string>();
  for(const b of deliveries){
    if(b.wide||!b.batter||!b.bowler||b.innings>2)continue;
    const id=b.batter.id,q=b.bowler.id,p=players[id]!;
    if(!duels.has(id)){players[id]={...p,duels:{...p.duels}};duels.add(id)}
    const d=players[id]!.duels!,[balls,runs,outs]=d[q]??[0,0,0];
    d[q]=[balls+1,runs+b.scored,outs+Number(b.wicket&&b.batter.by===q)]
  }
  for (const inn of result.innings) { delete inn.practice; delete inn.analysis; delete inn.catches; }
  result.recap = matchRecap(result, players);
  const reserve = result.conditions.includes('played on reserve day');
  const fixtures = l.fixtures.map((x) =>
    x === f
      ? {
          ...f,
          date: reserve ? new Date(Date.parse(f.date) + 86400000).toISOString().slice(0, 10) : f.date,
          result,
        }
      : x,
  );
  result.injuries = injure(l, players, played, f);
  const records = result.winner==='NR'?l.records:updateRecords(l, players, f, result);
  let teams = l.teams;
  if (result.injuries.some((x) => x.teamId === l.userTeam)) teams = repairUserSide({ ...l, players, fixtures }, f);
  const mine = f.home === l.userTeam || f.away === l.userTeam;
  const extra = mine && rivalry(l,f.home,f.away).rating >= 24 ? 2 : 0;
  const fans = Math.min(100, Math.max(0, l.career.fans + (result.winner === l.userTeam ? 4+extra : -3-extra)));
  const career = mine&&result.winner!=='NR' ? { ...l.career, fans } : l.career;
  let n = next(l, { players, fixtures, records, teams, career });
  if (f.stage === 'league') {
    n = tradeMarket(matchWindow(rivalNetwork(n)),f);
    if (fixtures.some(x => !x.result)) return n;
  }
  const follow = nextPlayoff(table(n), fixtures, l.season, l.rules);
  if (follow) return { ...n, phase: 'playoffs', fixtures: [...fixtures, follow] };
  n = closeSeason(n);
  return n;
}

const emptyStats = (season: number, teamId: TeamId): SeasonStats => ({ season, teamId, m: 0, inn: 0, runs: 0, balls: 0, outs: 0, hs: 0, fours: 0, sixes: 0, bowlBalls: 0, conceded: 0, wkts: 0, bestW: 0, bestR: 0 });

function appearance(previous: SeasonStats, teamId: TeamId, p: DPlayer, m: MatchResult, f: Fixture): SeasonStats {
  const s = { ...previous, teamId };
  s.m++;
  s.salary = p.contract!.salary;
  addSplits(s,m.innings,p.id,f);
  for (const inn of m.innings) {
    const b = inn.bat.find((x) => x.id === p.id);
    if (b && (b.b || b.how)) { s.inn++; s.runs += b.r; s.balls += b.b; s.fours += b.f; s.sixes += b.s; s.hs = Math.max(s.hs, b.r); if (b.how) s.outs++; }
    const w = inn.bowl.find((x) => x.id === p.id);
    if (w) {
      s.bowlBalls += w.b; s.conceded += w.r; s.wkts += w.w;
      if (w.w > s.bestW || (w.w === s.bestW && w.w > 0 && w.r < s.bestR)) { s.bestW = w.w; s.bestR = w.r; }
    }
  }
  return s;
}

function updatePlayers(l: League, players: Record<string, DPlayer>, sides: { teamId: TeamId; xi: DPlayer[] }[], m: MatchResult, f: Fixture, changes: ReturnType<typeof chaseImpact>): void {
  const score = impacts(m);
  const { maxForm } = l.rules.match;
  for (const side of sides) {
    const xi = new Set(side.xi.map((p) => p.id));
    for (const p of squadOf(l, side.teamId)) if (!xi.has(p.id) && p.form) players[p.id] = { ...p, form: Math.abs(p.form) < 0.05 ? 0 : p.form * 0.94 };
    for (const p of side.xi) {
      const i = p.seasons.findIndex((x) => x.season === l.season);
      const prev = p.seasons[i] ?? emptyStats(l.season, side.teamId);
      const addImpact=(line:SeasonStats)=>{
        const row=changes.get(p.id);
        if(row){line.firstWpa=(line.firstWpa??0)+row.first;line.wpa=(line.wpa??0)+row.wpa;line.clutchWpa=(line.clutchWpa??0)+row.clutch}
        return line;
      };
      const s = addImpact(appearance(prev, side.teamId, p, m, f));
      if (prev.stints || prev.teamId !== side.teamId) {
        const prior = prev.stints ?? [prev];
        const current = prior.find(x => x.teamId === side.teamId) ?? emptyStats(l.season, side.teamId);
        s.stints = [...prior.filter(x => x.teamId !== side.teamId), addImpact(appearance(current, side.teamId, p, m, f))];
      }
      // Form leans on the latest match but always drifts back towards zero.
      const swing = Math.max(-2.2, Math.min(3, ((score.get(p.id) ?? FORM_PAR[p.role]) - FORM_PAR[p.role]) / 14));
      const profile = afterMatch(p, swing, m.innings.flatMap(inn => inn.practice?.[p.id] ?? []));
      const form = Math.max(-maxForm, Math.min(maxForm, p.form * 0.8 + swing));
      const slot=m.innings.find(inn=>inn.teamId===side.teamId)?.bat.findIndex(b=>b.id===p.id&&b.b>0)??-1;
      const positions=[...p.positions??[0,0,0]];
      if(slot>=0){const band=slot<3?0:slot<5?1:2;positions[band]=positions[band]!+1}
      players[p.id] = { ...p,load:{date:f.date,stress:Math.min(100,tired(p,f.date)+12+(s.bowlBalls-prev.bowlBalls)*.65+(s.balls-prev.balls)*.25)},positions, profile, form: Math.round(form * 100) / 100 + 0, // + 0 turns -0 into 0, which JSON cannot keep
        seasons: i >= 0 ? p.seasons.map((x, k) => (k === i ? s : x)) : [...p.seasons, s] };
    }
  }
}
const HURTS: Record<'short' | 'long', { pace: string[]; any: string[] }> = {
  short: { pace: ['side strain', 'hamstring tightness', 'ankle knock'], any: ['hamstring strain', 'finger injury', 'back spasm', 'groin strain', 'ankle knock', 'hand bruise'] },
  long: { pace: ['back stress fracture', 'torn side muscle', 'knee ligament injury'], any: ['torn hamstring', 'fractured finger', 'shoulder dislocation', 'knee ligament injury'] },
};
/**
 * Seeded injuries for everyone who played. Pace bowlers and players over 33 get hurt more often. Short injuries miss a few
 * matches, long ones much of a season. The player misses that many of his team's matches; all heal by next season.
 */
function injure(l: League, players: Record<string, DPlayer>, sides: { teamId: TeamId; xi: DPlayer[] }[], f: Fixture): NonNullable<MatchResult['injuries']> {
  const r = l.rules.injuries, rnd = mulberry32(hash(`${l.seed}|injury|${f.id}`));
  const out: NonNullable<MatchResult['injuries']> = [];
  // Everyone already hurt on both sides has now missed one more match.
  for (const side of sides) for (const p of squadOf(l, side.teamId)) {
    const q = players[p.id]!;
    if (q.injury) players[p.id] = { ...q, injury: q.injury.left > 1 ? { ...q.injury, left: q.injury.left - 1 } : null };
  }
  for (const side of sides) for (const p of [...side.xi].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const pace = p.bowlStyle === 'pace' && isBowlerRole(p.role);
    const chance =
      r.perMatch *
      (1 + Math.max(0, tired(p, f.date) - 30) / 100) *
      (r.perMatch >= 1 ? 1 : 1 + (72 - attributes(p).resilience) / 54) *
      (pace ? r.paceFactor : 1) *
      (p.age >= 33 ? 1.3 : 1);
    const roll = rnd(), kindRoll = rnd(), lenRoll = rnd(), nameRoll = rnd();
    if (roll >= chance*(side.teamId===l.userTeam ? 1-.08*((l.career.departments?.Medical??0)+staffing(l,'Medical')):1-.08*rivalBonus(l,side.teamId,'Medical'))) continue;
    const kind = kindRoll < r.longShare ? 'long' : 'short';
    const [lo, hi] = r[kind];
    const matches = lo + Math.floor(lenRoll * (hi - lo + 1));
    const names = pace ? [...HURTS[kind].pace, ...HURTS[kind].any] : HURTS[kind].any;
    const what = names[Math.floor(nameRoll * names.length)]!;
    players[p.id] = hurtPlayer(players[p.id]!, { what, kind, matches, left: matches, since: f.date });
    out.push({ id: p.id, teamId: side.teamId, what, kind, matches });
  }
  return out;
}
const isBowlerRole = (role: Role) => role === 'PACE' || role === 'SPIN' || role === 'AR';

/**
 * When one of the user's chosen players is hurt, swap in the best bench player who keeps the XI lawful, and drop him from the
 * substitutes. If nobody fits, the side goes back to being picked automatically.
 */
function repairUserSide(l: League, f: Fixture): League['teams'] {
  const t = l.teams[l.userTeam]!, date = nextUserFixtureAfter(l, f)?.date ?? f.date;
  const squad = squadOf(l, l.userTeam);
  const hurt = (id: string) => !!l.players[id]?.injury;
  const subs = t.subs ? t.subs.filter((id) => !hurt(id)) : null;
  if (!t.lineup || !t.lineup.some(hurt)) return { ...l.teams, [l.userTeam]: { ...t, subs } };
  let ids = [...t.lineup];
  for (const id of t.lineup.filter(hurt)) {
    const bench = squad.filter((p) => !ids.includes(p.id) && isAvailable(p, date)).sort((a, b) => selectionValue(b, l.rules) - selectionValue(a, l.rules) || (a.id < b.id ? -1 : 1));
    const fit = bench.find((p) => !lineupProblems(ids.map((x) => (x === id ? p.id : x)), squad, l.rules, date).length)
      ?? bench.find((p) => lineupProblems(ids.map((x) => (x === id ? p.id : x)), squad, l.rules, date).every((m) => !m.includes(p.name)));
    if (!fit) return { ...l.teams, [l.userTeam]: { ...t, lineup: null, subs } };
    ids = ids.map((x) => (x === id ? fit.id : x));
  }
  const lineup = lineupProblems(ids, squad, l.rules, date).length ? null : ids;
  return { ...l.teams, [l.userTeam]: { ...t, lineup, subs: subs && lineup ? subs.filter((id) => !lineup.includes(id)) : subs } };
}
function nextUserFixtureAfter(l: League, f: Fixture): Fixture | undefined {
  return l.fixtures.find((x) => !x.result && x.id !== f.id && (x.home === l.userTeam || x.away === l.userTeam));
}

/** Typical match impact by role, so average games leave form where it was. */
const FORM_PAR: Record<Role, number> = { BAT: 20, WK: 20, AR: 26, PACE: 22, SPIN: 22 };

function updateRecords(l: League, players: Record<string, DPlayer>, f: Fixture, m: MatchResult): League['records'] {
  const out = { ...l.records };
  const put = (k: RecordKey, value: number, text: string, playerId: string | null, teamId: TeamId, low = false) => {
    const old = out[k];
    if (!old || (low ? value < old.value : value > old.value)) out[k] = { value, text, playerId, teamId, season: l.season };
  };
  for (const i of m.innings) {
    const vs = i.teamId === f.home ? f.away : f.home;
    put('teamTotal', i.runs, `${i.runs}/${i.wkts} v ${vs}`, null, i.teamId);
    if (i.wkts === 10) put('lowTotal', i.runs, `${i.runs} all out v ${vs}`, null, i.teamId, true);
    for (const b of i.bat) put('innings', b.r, `${b.r}${b.how ? '' : '*'} (${b.b}) v ${vs}`, b.id, i.teamId);
    for (const w of i.bowl) put('bowling', w.w * 1000 - w.r, `${w.w}/${w.r} v ${i.teamId}`, w.id, vs);
  }
  for (const i of m.innings) for (const { id } of [...i.bat, ...i.bowl]) {
    const s = players[id]!.seasons.find((x) => x.season === l.season)!;
    put('seasonRuns', s.runs, `${s.runs} runs`, id, s.teamId);
    put('seasonWickets', s.wkts, `${s.wkts} wickets`, id, s.teamId);
  }
  return out;
}

export function leaders(l: League, season: number, key: 'runs' | 'wkts', team?: TeamId): { p: DPlayer; s: SeasonStats }[] {
  const econ = (s: SeasonStats) => (s.bowlBalls ? s.conceded / s.bowlBalls : 99);
  return Object.values(l.players).flatMap((p) => { const s = team ? clubSeason(p,season,team) : p.seasons.find((x) => x.season === season); return s && s[key] > 0 ? [{ p, s }] : []; })
    .sort((a, b) => b.s[key] - a.s[key] || (key === 'runs' ? a.s.balls - b.s.balls : econ(a.s) - econ(b.s)) || (a.p.id < b.p.id ? -1 : 1));
}
export const scoreLine = (m: MatchResult) => m.innings.map((i) => `${i.teamId} ${i.runs}${i.wkts === 10 ? '' : `/${i.wkts}`}`).join(', ');

function closeSeason(l: League): League {
  const rows = table(l);
  const po = l.fixtures.filter((f) => f.stage !== 'league');
  const final = po[po.length - 1]!;
  const champion = final.result!.winner, runnerUp = final.home === champion ? final.away : final.home;
  const bat = leaders(l, l.season, 'runs')[0], bowl = leaders(l, l.season, 'wkts')[0];
  const rank = rows.find((x) => x.teamId === l.userTeam)!.rank;
  const exit = po.filter((f) => (f.home === l.userTeam || f.away === l.userTeam) && f.result!.winner !== l.userTeam).pop();
  const stage = (id: string) => roundName(l, id);
  const players = { ...l.players };
  for (const p of active(l)) players[p.id] = { ...p, mood:happiness(l,p), ratings: [...p.ratings, [l.season, overall(p)]] };
  let settlement=0;
for(const p of Object.values(players))if(p.promise&&brokenPromise(p,l.season)){
 players[p.id]={...p,promise:{...p.promise,broken:true},profile:{...p.profile,confidence:-2}};
 if(p.promise.club===l.userTeam)settlement+=Math.ceil((p.contract?.salary??0)*.1)
}
const { profit, fans, bonus, sales } = finances({...l,career:{...l.career,spent:l.career.spent+settlement}});
  return developSeason(next(l, {
    phase: 'recap', players,
    career: { ...l.career, budget: Math.max(0, l.career.budget + l.career.spent - sales + profit) + bonus },
    history: [...l.history, {
      payroll: Object.fromEntries(active(l).filter(p => p.contract).map(p => [p.id,[p.contract!.teamId,p.contract!.salary] as [string,number]])),
      circuits:archiveCircuits(l),ledger:l.affiliate||l.office?ledger(l,l.season):undefined,matches: l.fixtures.map(archiveMatch),
      games: l.fixtures.map(f => [f.home,f.away,f.result!.winner] as [string,string,string]), stand: bestStand(l.fixtures),
      season: l.season, board: { profit, fans, bonus }, champion, runnerUp, table: rows,
      playoffs: po.map((f) => ({ id: f.stage, home: f.home, away: f.away, winner: f.result!.winner, score: scoreLine(f.result!) })),
      topBat: bat ? { playerId: bat.p.id, teamId: bat.s.teamId, value: bat.s.runs } : null,
      topBowl: bowl ? { playerId: bowl.p.id, teamId: bowl.s.teamId, value: bowl.s.wkts } : null,
      user: { team:l.userTeam, rank, note: champion === l.userTeam ? 'Champions' : exit ? `Lost in ${exit.stage === 'F' ? 'the final' : stage(exit.stage)}` : `Finished ${rank} of ${rows.length}` },
    }],
  }));
}

export type SimMode = 'day' | 'match' | 'week' | 'playoffs';
/**
 * Plays match by match, yielding the league after each one so it can be saved and shown.
 * Returns why it stopped. The route taken never changes a result, only where you pause.
 */
export function* simulate(start: League, mode: SimMode): Generator<League, string, void> {
  let l = start;
  const first = nextFixture(l);
  if (!first) return 'There is no match to play.';
  const weekEnd = Date.parse(first.date) + l.rules.season.weekDays * 86_400_000;
  const stage = l.phase;
  for (;;) {
    const f = nextFixture(l);
    if (!f || l.phase !== stage) return l.phase === 'playoffs' ? 'The league stage is over. Set your side for the playoffs.' : 'The season is over.';
    if(mode==='day'&&f.date!==first.date)return 'Matchday complete.'
    if (mode === 'week' && Date.parse(f.date) >= weekEnd) return 'A week has been played.';
    const mineNow = f.home === l.userTeam || f.away === l.userTeam;
    if (mineNow) { const bad = lineupFor(l, l.userTeam, f.date).problems; if (bad.length) return `Your XI needs a change: ${bad.join(' ')}`; }
    const old=pendingRight(l)
    l = playMatch(l);
    yield l;
    const active=pendingRight(l)
    if(active&&(!old||active.id!==old.id||active.round>=active.deadline!-1&&old.round!==active.round))return active.member.name+' · '+active.rival+' bid. Check Inbox before round '+active.deadline+' ends.'
    const m = l.fixtures.find((x) => x.id === f.id)!.result!;
    const told =
      m.winner === 'NR'
        ? 'Match abandoned · Points shared'
        : `${m.winner} beat ${m.winner === f.home ? f.away : f.home} ${m.superOver ? 'in the super over' : `by ${m.margin.split(',')[0]}`}.`;
    const offer = l.inquiries?.find(q => q.id === f.id && q.status === 'pending');
    if (offer) return told + ' ' + offer.partner + ' sent a trade offer. Open Trades to respond.';
    if (mode === 'match' && f.stage !== 'league') return told;
    if (!mineNow) continue;
    if (mode === 'match') return told;
    if (l.phase !== stage) continue;
    const stop = checkpoint(l, f);
    if (stop) return stop;
  }
}
/** Moments worth stopping for after one of the user's league matches. */
function checkpoint(l: League, f: Fixture): string | null {
  if (!nextUserFixture(l)) return null; // no league match left to change anything for
  const hurt = (l.fixtures.find((x) => x.id === f.id)?.result?.injuries ?? []).filter((x) => x.teamId === l.userTeam);
  if (hurt.length) return `${hurt.map((x) => `${l.players[x.id]!.name} is injured (${x.what}) and misses ${x.matches} ${x.matches === 1 ? 'match' : 'matches'}`).join('. ')}. Check your XI and substitutes.`;
  const mine = l.fixtures.filter((x) => x.stage === 'league' && x.result && (x.home === l.userTeam || x.away === l.userTeam));
  if (mine.length * 2 === leagueRounds(l.fixtures)) return 'Halfway through the league stage. A good time to review your XI.';
  const last = mine.slice(-4).map((x) => x.result!.winner === l.userTeam);
  if (last.length >= 3 && last.slice(-3).every((w) => !w) && (last.length < 4 || last[0])) return 'Three defeats in a row. Want to change the side?';
  const back = squadOf(l, l.userTeam).filter((p) => p.availableAfter && p.availableAfter >= f.date && isAvailable(p, nextUserFixture(l)?.date ?? null));
  if (back.length) return `${back.map((p) => p.name).join(' and ')} can play from your next match.`;
  return null;
}

// ---- offseason ----

/** Moves to the next year: everyone ages once, some retire, expired deals end, new faces arrive. */
export function beginOffseason(l: League): League {
  if (l.phase !== 'recap') throw new RuleError('Finish the season first.');
  if (l.season === l.rules.finalSeason) throw new RuleError(`${l.season} is the last season of this dynasty.`);
  const season = l.season + 1;
  if(l.affiliate)l={...l,affiliate:{...l.affiliate,reserve:Math.max(0,accounts(l).cash+150)}};
  if (l.agedFor >= season) throw new RuleError('Players have already aged for this season.');
  l = developSeason(l); // a save from before ratings moved at the close of the season
  const mega = isMegaSeason(l.rules, season);
  const players: Record<string, DPlayer> = {};
  const transactions = [...l.transactions];
  const log = (type: Transaction['type'], p: DPlayer, teamId: TeamId | null, amount: number | null, note?: string) =>
    transactions.push({ season, type, playerId: p.id, teamId, amount, ...(note ? { note } : {}) });

  for (const old of Object.values(l.players)) {
    if (old.retired !== null) { players[old.id] = old.injury ? { ...old, injury: null } : old; continue; }
    // Every injury heals over the offseason.
    const p = { ...develop(old, l), injury: null };
    const team = old.contract?.teamId ?? null;
    if (!team) p.unsigned = old.unsigned + 1;
    if (retires(old, p, l, season)) { p.retired = season; if (p.international?.length) p.nationalEnd ??= season; p.contract = null; log('retired', p, team, null); }
    else if (!team && p.unsigned >= l.rules.retirement.unsignedSeasonsToLeave && p.age >= l.rules.retirement.unsignedMinAge
      && roll(`${l.seed}|${season}|leave|${p.id}`) < l.rules.retirement.leaveChance) { p.retired = season; log('left', p, null, null, 'Unsigned for several seasons'); }
    else if(p.promise?.broken&&p.promise.year===season-1&&p.promise.release&&p.contract?.teamId===p.promise.club){log('released',p,team,null,'Appearance clause triggered');p.contract=null}
    else if (!mega && p.contract && p.contract.until < season) { log('expired', p, team, p.contract.salary); p.contract = null; }
    players[p.id] = p;
  }
  const known=Object.values(players);
  const intake=l.rules.format?.kind==="history"?archiveClass(season,l.seed,players):newcomersFor(season,l.rules.newcomers.perSeason,known,l.seed,l.rules.newcomers.indianPerSeason);
  if (l.rules.ipl && !l.rules.format) {
    // Older saves keep their current rosters and only shuffle future classes.
    const poolStart = l.rules.poolStart ?? season;
    l = {...l,rules:evolveRules({...l.rules,poolStart},l.seed,season)};
    intake.push(...worldIntake(season,known,l.seed,registrations(l.seed,season,known)));
    intake.push(...worldIntake(season,known,l.seed,careerPool(WORLD_PLAYERS,l.seed,poolStart)),
      ...worldIntake(season,known,l.seed,careerPool(domesticPool,l.seed,poolStart)));
  } else if (l.rules.ipl && l.rules.format?.kind!=='history') {
    intake.push(...worldIntake(season,known,l.seed),...worldIntake(season,known,l.seed,domesticPool));
  }
  // Keep academy players out of public bidding until graduation.
  const graduates = academyBoard(l);
  for (const {p} of graduates) {
    const index = intake.findIndex(q => q.id === p.id || q.name === p.name);
    if (index >= 0) intake.splice(index,1);
    if (p.age === 24) intake.push({...p,age:25,joined:season});
  }
  intake.push(...circuitIntake(l,[...known,...intake]));
  const scouting = new Map(
    states(l.seed, l.season).teams.flatMap((t) => t.squad.map((p) => [p.id, p.points / t.games] as const)),
  );
  for (const p of intake) {
    if(scouting.has(p.id))p.potential=Math.min(96,p.potential+Math.min(3,Math.floor(scouting.get(p.id)!/12)));
    players[p.id]={...p,domestic:p.domestic??domestic({...p,age:p.age-1},season-1,l.seed)};
    log('newcomer',p,null,null);
  }

  const career = { ...l.career, playoffEscrow:0,staff:Object.fromEntries(Object.entries(l.career.staff??{}).filter(([role])=>(l.career.staffDeals?.[role]?.until??0)>=season)), departments:{}, scouts: [], tradeBlock: [], offers: {}, agreements: {}, spent: 0 };
  const n = next(l, {
    rules: {
      ...l.rules,
      squad: { ...l.rules.squad, maxOverseas: season >= 2029 ? 10 : 8 },
      lineup: {
        ...l.rules.lineup,
        subs: l.rules.format?.kind === 'history' ? (season < 2023 ? 0 : 5) : l.rules.lineup.subs,
        maxOverseas: l.rules.policy?.overseas ?? (season >= 2029 ? 6 : season >= 2028 ? 5 : 4),
      },
    },
    career,
    inquiries: [],
    season,
    agedFor: season,
    phase: 'offseason',
    players,
    transactions,
    fixtures: [],
    decisions: { retain: [], release: [] },
    notes: [],
    watch: [],
  });
  for (const id of teamIds(l)) n.teams = { ...n.teams, [id]: { ...n.teams[id]!, lineup: null, subs: null } };
  if (n.rules.tiers?.upper.length) {
    const size = n.rules.tiers.upper.length,
      rows = l.history.at(-1)!.table;
    n.rules.tiers = { ...n.rules.tiers, upper: [...rows.slice(0, size - 1), rows[size]!].map((t) => t.teamId) };
  }
  const fmt=n.rules.format;
  if(fmt?.upper.length){
    const rows=l.history.at(-1)!.table;
    n.rules.format={...fmt,upper:[...rows.slice(0,fmt.upper.length-1),rows[fmt.upper.length]!].map(t=>t.teamId)};
  }
  if (n.affiliate?.academy) n.affiliate = {...n.affiliate,academy:n.affiliate.academy.map(slot =>
    ({...slot,level:graduates.find(row => row.p.id === slot.id)?.ovr}))};
  n.teams = appointCoaches(n);
  return enroll(!mega && n.rules.ipl ? rivalSwaps(n) : n);
}

/** The offseason's birthday. Ratings already moved when the season closed (see `developSeason`). */
function develop(p: DPlayer, l: League): DPlayer {
  return { ...p, profile: { ...p.profile, streak: 0, confidence: 0 }, age: p.age + 1, form: Math.round(p.form * l.rules.development.formCarry * 100) / 100 + 0 };
}
/**
 * Moves every active player's ratings on what he did in the season just finished, plus the age curve. Each change is recorded
 * with its reason. Runs once per season.
 */
export function developSeason(l: League): League {
  if (l.developed >= l.season) return l;
  const all = Object.values(l.players);
  const norms = seasonNorms(all, l.season);
  const prior = [1,2].filter(back => l.season-back >= (l.rules.format?.start??2027)).map(back => seasonNorms(all,l.season-back));
  const players = { ...l.players };
  for (const p of all) {
    if (p.retired !== null) continue;
    const level = p.contract?.teamId === l.userTeam ? l.career.academy : l.career.clubs?.[p.contract?.teamId??""]?.academy ?? 0;
    const placement=loanLine(l,p);
    const report = { ...p, ...(p.onLoan?{onLoan:false}:{}), domestic: placement?[placement]:p.contract ? [] : domestic(p, l.season, l.seed,1,1,networkOf(l)) };
    const x = progress(
      report,
      l.season,
      l.seed,
      norms,
      l.rules,
      level +
        (placement&&p.contract?.teamId!==l.userTeam?(networkOf(l)?.rivals?.find(r=>r.id===p.id&&r.year===l.season)?.investment??0):placement
          ? (Number(!!l.affiliate?.staff?.Coach)+(l.affiliate?.upgrades?.Coaching ?? 0)) * 0.5 +
            (l.affiliate?.upgrades?.Facilities ?? 0) * Math.min(1, placement.games / 8) +
            (p.profile.injuries.length ? (l.affiliate?.upgrades?.Medical ?? 0) * 0.4 : 0)
          : 0) +
        motivationEffects(p).practice+(personality(p) === 'Professional' ? 0.4 : 0) +
        (p.contract?.teamId === l.userTeam
          ? ((l.career.departments?.Coaching ?? 0) + staffing(l, 'Coaching')) * 0.4
          : p.contract
            ? rivalBonus(l, p.contract.teamId, 'Coaching') * 0.4
            : 0),
      prior,
      placement?.games,
    );
    if (placement) {
      const duty = l.affiliate?.moves.find((m) => m.season === l.season && m.id === p.id)?.duty ?? 'Auto';
      const goal = coaching(duty, placement.games, placement.runs, placement.wickets);
      if (goal.met && goal.skill) {
        const k = goal.skill as keyof typeof x.profile.skills;
        x.profile.skills = { ...x.profile.skills, [k]: Math.min(99, x.profile.skills[k] + 2) };
      }
      if (goal.met && duty === 'Captain') x.profile.confidence = Math.min(3, x.profile.confidence + 1);
    }
    const usage = (p.seasons.find((s) => s.season === l.season)?.m ?? 0) + (placement?.games ?? 0);
    const evidence = (x.change.to - x.change.from) * Math.min(1, usage / 10);
    const revision = Math.round(
      Math.max(
        -3,
        Math.min(
          3,
          evidence * 0.45 +
            (p.age >= 31 ? -1 : usage < 3 ? -0.8 : 0) +
            (roll(l.seed + p.id + l.season + 'ceiling') - 0.5) * 1.5,
        ),
      ),
    );
    players[p.id] = {
      ...report,
      ...(p.training
        ? {
            training: {
              ...p.training,
              fitness: Math.min(8, p.training.fitness + Number(p.training.focus === 'Fitness')),
              fielding: Math.min(8, p.training.fielding + Number(p.training.focus === 'Fielding')),
            },
          }
        : {}),
      potential: l.rules.ipl
        ? Math.max(Math.ceil(Math.max(x.bat, x.bowl)), Math.min(96, p.potential + revision))
        : p.potential,
      ...(report.domestic.length ? { circuitHistory: { ...p.circuitHistory, [l.season]: report.domestic } } : {}),
      profile: x.profile,
      bat: x.bat,
      bowl: x.bowl,
      progress: [...p.progress, x.change],
    };
  }
  return { ...l, players:internationalSeason({...l,players}), developed: l.season };
}
function retires(old: DPlayer, p: DPlayer, l: League, season: number): boolean {
  const band = [...l.rules.retirement.byAge].reverse().find((b) => p.age >= b.minAge);
  if (!band) return false;
  const played = old.seasons.find((x) => x.season === season - 1)?.m ?? 0;
  const wear = p.profile.injuries.filter((i) => i.kind === 'long').length;
  const exit =
    l.rules.ipl && band.chance < 1
      ? Math.min(0.16, wear * 0.04) +
        (p.nationalEnd && played >= 8 ? -0.05 : 0) +
        (played >= 12 && p.form > 0 ? -0.04 : 0)
      : 0;
  const chance =
    exit +
    (band.chance<1?motivationEffects(p).exit:0)+band.chance +
    (played < 4 ? l.rules.retirement.unusedBonus : 0) -
    (overall(p) >= 82 ? band.chance * 0.4 : 0);
  return roll(`${l.seed}|${season}|retire|${p.id}`) < chance;
}

export const retentionEnd = (l: League) =>
  Math.min(l.season + l.rules.contracts.megaRetained - 1, nextMegaAfter(l.rules, l.season) - 1);

export interface PurseLine { playerId: string; cost: number }
export interface PurseEffect {
  mega: boolean; cap: number; kept: PurseLine[]; leaving: PurseLine[]; debit: number; after: number;
  squadCount: number; overseas: number; openPlaces: number; reserve: number; problems: string[];
}
/** Defaults are assigned in retention order, even when a player agrees to a different amount. */
export function retentionSlab(r: DynastyRules, index: number, cappedIndex: number | null): number {
  if (!r.ipl) return r.retention.costsLakh[index] ?? 0;
  if (cappedIndex === null) return r.format ? Math.round(400*r.purse.capLakh2028/13000) : 400;
  return (r.format ? r.retention.costsLakh : slabs)[cappedIndex] ?? 0;
}

/** The exact money position a set of choices leads to. The same function decides what is charged. */
export function purseEffect(l: League, teamId: TeamId, d: League['decisions']): PurseEffect {
  const r = l.rules, mega = isMegaSeason(r, l.season), squad = squadOf(l, teamId);
  const problems: string[] = [];
  const by = (a: DPlayer, b: DPlayer) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1);
  let kept: PurseLine[], leaving: PurseLine[];
  if (mega) {
    const chosen = new Set(d.retain);
    const keep = squad.filter((p) => chosen.has(p.id)).sort(by);
    if (keep.length !== chosen.size) problems.push('You can only retain players from your own squad.');
    if (keep.length > retentionLimit(r,l.season)) problems.push(`You can retain ${retentionLimit(r,l.season)} players at most.`);
    let international = 0;
    kept = keep.map((p, i) => {
      const slab = retentionSlab(r, i, capped(p) ? international++ : null);
      const agreed = teamId === l.userTeam ? l.career.agreements?.[p.id] : undefined;
      return { playerId: p.id, cost: agreed ?? slab };
    });
    if (expandedRetentions(r,l.season) && international > cappedLimit(r,l.season))
      problems.push('Only eight capped players can be kept. The two extra places are for uncapped players.');
    if (r.ipl && !expandedRetentions(r,l.season) && (international > 5 || keep.length - international > 2)) problems.push('At most five capped and two uncapped players across retentions and RTMs.');
    leaving = squad.filter((p) => !chosen.has(p.id)).sort(by).map((p) => ({ playerId: p.id, cost: p.contract!.salary }));
  } else {
    const gone = new Set(d.release);
    if (![...gone].every((id) => squad.some((p) => p.id === id))) problems.push('You can only release players from your own squad.');
    kept = squad.filter((p) => !gone.has(p.id)).sort(by).map((p) => ({ playerId: p.id, cost: p.contract!.salary }));
    leaving = squad.filter((p) => gone.has(p.id)).sort(by).map((p) => ({ playerId: p.id, cost: p.contract!.salary }));
  }
  const cap = capFor(r, l.season);
  const debit = kept.reduce((s, x) => s + x.cost, 0);
  const overseas = kept.filter((x) => l.players[x.playerId]!.overseas).length;
  const reserve = Math.max(0, r.squad.min - kept.length) * r.squad.minFillCostLakh;
  const after = cap - debit;
  if (overseas > r.squad.maxOverseas) problems.push(`${overseas} overseas players. The limit is ${r.squad.maxOverseas}.`);
  if (after < reserve) problems.push(`This leaves ${formatCr(after)}, but you need ${formatCr(reserve)} to reach ${r.squad.min} players.`);
  return { mega, cap, kept, leaving, debit, after, squadCount: kept.length, overseas, openPlaces: r.squad.max - kept.length, reserve, problems };
}
export const setDecisions = (l: League, decisions: League['decisions']): League => {
  if (l.phase !== 'offseason') throw new RuleError('Squad choices are made in the offseason.');
  return next(l, { decisions });
};

/** What an owner would do, with a short reason for each call. Also powers "Suggest" for the user. */
export function suggestDecisions(l: League, teamId: TeamId): { decisions: League['decisions']; reasons: Record<string, string> } {
  const r = l.rules, squad = squadOf(l, teamId), reasons: Record<string, string> = {};
  if (isMegaSeason(r, l.season)) {
    const ranked = squad.map((p) => ({ p, ...keepScore(p, 0, l, teamId, roleDepth(p, squad)) })).sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1));
    // The first place costs most, so the choice is how many to keep: take the count with the best total value over cost.
    let os = 0, caps = 0, uncaps = 0;
    const pick = ranked.filter(({ p }) => {
      if (p.overseas && os >= r.lineup.maxOverseas) return false;
      if (r.ipl && (capped(p) ? caps++ >= cappedLimit(r,l.season) : !expandedRetentions(r,l.season) && uncaps++ >= 2)) return false;
      if (p.overseas) os++;
      return true;
    }).slice(0, retentionLimit(r,l.season));
    const thrift = r.styles[l.teams[teamId]!.style].thrift;
    let best = 0, bestNet = 0, net = 0, spent = 0;
    pick.forEach((x, i) => {
      const slab = retentionSlab(r, i, capped(x.p) ? pick.slice(0,i).filter(y => capped(y.p)).length : null);
      const cost = (teamId === l.userTeam ? l.career.agreements?.[x.p.id] : undefined) ?? slab;
      spent += cost; net += x.score - cost * thrift;
      if (net > bestNet && capFor(r, l.season) - spent >= r.squad.min * r.squad.minFillCostLakh) { best = i + 1; bestNet = net; }
    });
    if (r.retention.rightToMatch) {
      const strategy = l.teams[teamId]!.style;
      const hold = strategy === 'value' ? 2 : strategy === 'stars' ? 1 : 0;
      best = Math.min(best, Math.max(0, retentionLimit(r,l.season) - hold));
    }
    for (const x of pick.slice(0, best)) reasons[x.p.id] = x.why;
    return { decisions: { retain: pick.slice(0, best).map((x) => x.p.id), release: [] }, reasons };
  }
  const ranked = squad.map((p) => ({ p, ...keepScore(p, p.contract!.salary, l, teamId, roleDepth(p, squad)) })).sort((a, b) => a.score - b.score || (a.p.id < b.p.id ? -1 : 1));
  const release: string[] = [];
  for (const { p, score, why } of ranked) {
    if (squad.length - release.length <= 15) break;
    if (p.contract!.via === 'transfer' && p.contract!.since === l.season) continue;
    const salary = p.contract!.salary, deep = roleDepth(p, squad) > IDEAL[p.role];
    if (score < -0.35 * salary - 15 || (deep && overall(p) < 64)) { release.push(p.id); reasons[p.id] = `${why}, on ${formatCr(salary)}`; }
  }
  return { decisions: { retain: [], release }, reasons };
}

/** Applies everyone's choices once, sets purses, and opens the auction pool. */
export function lockDecisions(l: League): League {
  if (l.phase !== 'offseason') throw new RuleError('Squad choices are already locked.');
  const r = l.rules, mega = isMegaSeason(r, l.season);
  const mine = purseEffect(l, l.userTeam, l.decisions);
  if (mine.problems.length) throw new RuleError(mine.problems.join(' '));
  const players = { ...l.players }, teams = { ...l.teams }, transactions = [...l.transactions], notes: League['notes'] = [];
  const released: ExpansionDraft['pool'] = [];
  for (const id of teamIds(l)) {
    const ai = id === l.userTeam ? null : suggestDecisions(l, id);
    const e = ai ? purseEffect(l, id, ai.decisions) : mine;
    if (e.problems.length) throw new RuleError(`${id}: ${e.problems.join(' ')}`);
    for (const { playerId, cost } of e.kept) {
      const p = players[playerId]!;
      if (!mega) continue;
      const contract: Contract = { teamId: id, salary: cost, since: p.contract!.since, until: retentionEnd(l), via: 'retained' };
      players[playerId] = { ...p, contract };
      transactions.push({ season: l.season, type: 'retained', playerId, teamId: id, amount: contract.salary });
    }
    for (const { playerId, cost } of e.leaving) {
      players[playerId] = { ...players[playerId]!, contract: null };
      released.push({ playerId, from: id });
      transactions.push({ season: l.season, type: 'released', playerId, teamId: id, amount: cost });
    }
    teams[id] = { ...teams[id]!, purse: e.after };
    if (ai) {
      const named = (mega ? e.kept : e.leaving).slice(0, 3).map((x) => `${players[x.playerId]!.name} (${ai.reasons[x.playerId]})`);
      notes.push({ teamId: id, text: mega ? (named.length ? `Kept ${e.kept.length}: ${named.join('; ')}.` : 'Kept nobody and goes in with a full purse.') : named.length ? `Released ${e.leaving.length}: ${named.join('; ')}.` : 'Kept the whole squad.' });
    }
  }
  const joining = joiningIn(r, l.teams, l.season);
  const n = next(l, { players, teams, transactions, notes, phase: 'auction', decisions: { retain: [], release: [] } });
  if (!joining) return openPool(n);
  if(r.format)n.rules={...r,format:{...r.format,clubs:[...r.format.clubs,...joining]}};
  for (const id of joining) teams[id] = { id, style: r.teamStyles[id] ?? 'value', purse: capFor(r, l.season), lineup: null, subs: null };
  // A snake draft: whoever picks last in one round picks first in the next.
  const first = seededOrder(joining, `${l.seed}|${l.season}|draft`);
  const order = Array.from({ length: r.expansion.picks }, (_, i) => (i % 2 ? [...first].reverse() : first)).flat();
  return { ...n, phase: 'draft', draft: { teams: first, order, pool: released, picks: [] } };
}

export function openPool(l: League): League {
  const n = { ...l, players: { ...l.players } };
  const { order, setNames } = poolOrder(n);
  n.auction = planFor(n, isMegaSeason(l.rules, l.season) ? 'mega' : 'mini', order, setNames);
  return n;
}

// ---- expansion draft ----

/** The new franchises that would join in this season, or null. Waves join in order, one per mega auction, and never without their draft. */
export function joiningIn(r: DynastyRules, teams: League['teams'], season: number): TeamId[] | null {
  if (!isMegaSeason(r, season)) return null;
  const wave = r.expansion.waves.find((w) => !w.teams.every((id) => id in teams));
  return wave && season >= wave.season ? wave.teams : null;
}

/** Makes the next pick. Owners take whoever is worth most to them over the price of that pick, within the draft's limits. */
export function draftNext(l: League): League {
  const d = l.draft, r = l.rules, x = r.expansion;
  if (l.phase !== 'draft' || !d) throw new RuleError('There is no expansion draft to run.');
  const teamId = d.order[d.picks.length];
  if (!teamId) throw new RuleError('The draft is finished.');
  const squad = squadOf(l, teamId), mine = d.picks.filter((p) => p.teamId === teamId);
  const n = mine.filter((p) => p.playerId).length;
  const cost = x.costsLakh[n]!;
  const lost = (from: TeamId) => d.picks.filter((p) => p.playerId && p.from === from).length;
  const taken = new Set(d.picks.map((p) => p.playerId));
  const overseas = squad.filter((p) => p.overseas).length;
  const best = d.pool.filter(({ playerId, from }) => !taken.has(playerId) && lost(from) < x.maxFromOneTeam && !(l.players[playerId]!.overseas && overseas >= x.maxOverseas))
    .map(({ playerId, from }) => {
      const p = l.players[playerId]!;
      const { score, why } = keepScore(p, 0, l, teamId, roleDepth(p, [...squad, p]));
      // Build a core, not a collection: a second player in a role counts for less, a third for much less.
      return { p, from, why, score: score * [1, 0.85, 0.6, 0.4][Math.min(3, squad.filter((q) => q.role === p.role).length)]! };
    }).sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1))[0];
  // Once a team has its minimum, it keeps its money rather than overpay.
  const take = best && (n < x.minPicks || best.score >= cost);
  const pick: DraftPick = take ? { teamId, playerId: best.p.id, from: best.from, cost, why: best.why } : { teamId, playerId: null, from: null, cost: 0, why: best ? 'Passed, to save the money for the auction' : 'Nobody left to pick' };
  const out = next(l, { draft: { ...d, picks: [...d.picks, pick] } });
  if (!take) return out;
  const contract: Contract = { teamId, salary: cost, since: l.season, until: retentionEnd(l), via: 'draft' };
  return {
    ...out, players: { ...l.players, [best.p.id]: { ...best.p, unsigned: 0, contract } },
    teams: { ...l.teams, [teamId]: { ...l.teams[teamId]!, purse: l.teams[teamId]!.purse - cost } },
    transactions: [...l.transactions, { season: l.season, type: 'drafted', playerId: best.p.id, teamId, amount: cost, note: `From ${best.from}` }],
  };
}
export const draftDone = (l: League) => !!l.draft && l.draft.picks.length >= l.draft.order.length;

/** Closes the draft and puts everyone still unsigned into the auction. */
export function finishDraft(l: League): League {
  if (l.phase !== 'draft' || !l.draft) throw new RuleError('There is no expansion draft to run.');
  let n = l;
  while (!draftDone(n)) n = draftNext(n);
  const named = n.draft!.teams.map((teamId) => {
    const got = n.draft!.picks.filter((p) => p.teamId === teamId && p.playerId);
    return { teamId, text: `Drafted ${got.length}: ${got.slice(0, 3).map((p) => `${n.players[p.playerId!]!.name} from ${p.from}`).join('; ')}.` };
  });
  return openPool(next(n, { phase: 'auction', draft: null, notes: [...named, ...n.notes] }));
}

const basePriceFor = (ovr: number) => (ovr >= 84 ? 200 : ovr >= 80 ? 150 : ovr >= 76 ? 100 : ovr >= 72 ? 75 : ovr >= 68 ? 50 : ovr >= 64 ? 40 : 30);

/**
 * Everyone active and unsigned, in sets: marquee names first, then role sets, with newcomers in their own sets.
 * Like the real 2027 list, good players are mixed through the sets: better ones tend to come earlier, but late sets are worth waiting for.
 */
function poolOrder(l: League): { order: LotEntry[]; setNames: Record<string, string> } {
  const pool = active(l).filter(p => !p.contract && p.origin !== 'prospect');
  for (const p of pool) {
    const chance = l.rules.ipl && l.rules.format?.kind!=="history" && p.overseas && p.joined < l.season ? roll(l.seed+'|availability|'+l.season+p.id) : 1;
    const form=circuitForm(p.domestic??[]);
    const competing=p.overseas&&p.unsigned>=2 ? .10 : 0;
    const withdrawal=.035+competing+(p.age>=35?.06:0)-Math.max(0,form)*.02;
    const availableAfter =
      chance < withdrawal
        ? l.season + '-12-31'
        : chance <
            withdrawal +
              0.115 +
              ((p.international?.at(-1)?.games ?? 0) >= 10 ? 0.08 : 0) +
              Math.min(0.12, (p.domestic ?? []).filter((d) => d.games >= 5).length * 0.03)
          ? l.season + '-04-10'
          : null;
    const reserve =
      overall(p) +
      (p.international?.at(-1)?.season === l.season - 1 ? 2 : 0) +
      (l.rules.ipl ? Math.round(2 * form) - Math.min(5, p.unsigned * 2) : 0);
    l.players[p.id] = { ...p, basePrice: p.joined === l.season ? (worldSource(p.id)||p.id.startsWith("tour-") ? p.basePrice : 30) : basePriceFor(reserve), availableAfter };
  }
  if (l.rules.ipl) return auctionSets(pool.map(p => l.players[p.id]!).filter(p => !p.availableAfter?.endsWith('12-31')));
  return callOrder(pool.map((q) => l.players[q.id]!).map((p) => ({ playerId: p.id, role: p.role, rating: overall(p), basePrice: p.basePrice, overseas: p.overseas })));
}
export function inviteToAuction(l:League,id:string):League {
  if (!l.rules.ipl || l.rules.format || l.phase!=='offseason') throw new RuleError('Invite players before locking retentions or releases.');
  if (l.transactions.filter(t=>t.season===l.season && t.note===INVITE_NOTE).length>=INVITATIONS)
    throw new RuleError('All scouting invitations have been used.');
  const known=Object.values(l.players);
  const row=eligibleRegister(l.season,known).find(p=>p.id===id);
  if (!row) throw new RuleError('Player unavailable.');
  const p=worldIntake(l.season,known,l.seed,[{...row,entry:l.season}])[0]!;
  return next(l,{players:{...l.players,[id]:p},shortlist:[...new Set([...(l.shortlist??[]),id])],
    transactions:[...l.transactions,{season:l.season,teamId:null,playerId:id,amount:null,type:'newcomer',note:INVITE_NOTE}]});
}

export function toggleShortlist(l: League, id: string): League {
  if (!Object.hasOwn(l.players,id) && !/^(world-|youth-|real-)/.test(id)) throw new RuleError('Unknown player.');
  const ids = l.shortlist ?? [];
  return next(l, { shortlist: ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id] });
}

export const setWatch = (l: League, watch: string[]): League => next(l, { watch });
