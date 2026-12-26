import {enroll} from './academy.ts'
import {clubsFor} from './affiliate.ts'
/** Reading saves back in: shape check, schema upgrades, then a check that the league itself is lawful. */
import { newCareer } from './career.ts';
import { profileFor } from './profile.ts';
import { z } from 'zod';
import { canMatch, RECALL_SET } from '../engine.ts';
import type { AuctionState, LotEntry } from '../types.ts';
import { capped } from './market.ts';
import {franchiseId} from './rules.ts';
import { TEAM_IDS } from '../data.ts';
import { overall, lineupProblems, subsProblems } from './lineup.ts';
import { RECALL_NAME, SCHEMA, recallList, matchRights, retentionSlab, teamIds } from './league.ts';
import { DEFAULT_RULES, capFor, expandedRetentions, retentionLimit, rulesProblems, rulesSchema } from './rules.ts';
import type { League } from './types.ts';

export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;
/** MIGRATIONS[n] upgrades a schema-n save to n+1. Add one whenever SCHEMA goes up; never delete old ones. */
export const MIGRATIONS: Record<number, Migration> = {
  // 1 to 2: AI owners gained pacing rules. Older saves take the defaults from their next lot on.
  1: (old) => ({ ...old, rules: { ...(old.rules as object), pacing: structuredClone(DEFAULT_RULES.pacing) } }),
  // 2 to 3: pricing rules, unsold players coming back in an accelerated round (including in an auction already planned),
  // and expansion teams. A dynasty already past 2028 gets its first new teams at its next mega auction.
  2: (old) => {
    const was = old.rules as League['rules'], now = structuredClone(DEFAULT_RULES);
    const rules: League['rules'] = {
      ...was, pricing: now.pricing, expansion: now.expansion, finalSeason: now.finalSeason,
      // No more invented players: later classes are real, and since there are only so many, nobody leaves for lack of a contract.
      newcomers: now.newcomers, retirement: { ...was.retirement, leaveChance: 0 },
      venues: { ...now.venues, ...was.venues }, teamStyles: { ...now.teamStyles, ...was.teamStyles },
    };
    const a = old.auction as League['auction'];
    old = { ...old, draft: null };
    if (!a) return { ...old, rules };
    const setup = { ...a.setup, limits: { ...a.setup.limits, maxRecall: rules.pricing.recallMax }, recall: recallList(old.players as League['players'], a.setup.order, rules) };
    return { ...old, rules, auction: { ...a, setup, setNames: { ...a.setNames, [RECALL_SET]: RECALL_NAME } } };
  },
  // 3 to 4: a new market. Owners price players on a tighter band, the accelerated round sells to any team with a need,
  // a rare bidding war can pass ₹24 Cr, and the middle of the market moves. A planned auction may call back more players.
  3: (old) => {
    const now = structuredClone(DEFAULT_RULES);
    const rules = { ...(old.rules as League['rules']), pricing: now.pricing };
    const a = old.auction as League['auction'];
    if (!a) return { ...old, rules };
    return { ...old, rules, auction: { ...a, setup: { ...a.setup, limits: { ...a.setup.limits, maxRecall: now.pricing.recallMax } } } };
  },
  // 4 to 5: the Impact Player rule and injuries. Nobody starts hurt, and substitutes are picked automatically until set.
  4: (old) => {
    const now = structuredClone(DEFAULT_RULES), was = old.rules as League['rules'];
    const rules = { ...was, lineup: { ...was.lineup, subs: now.lineup.subs }, injuries: now.injuries };
    const players = Object.fromEntries(Object.entries(old.players as Record<string, object>).map(([id, p]) => [id, { ...p, injury: null }]));
    const teams = Object.fromEntries(Object.entries(old.teams as Record<string, object>).map(([id, t]) => [id, { ...t, subs: null }]));
    return { ...old, rules, players, teams };
  },
  // 5 to 6: ratings move on performance. Development now happens when a season closes, with a reason for each change.
  // A save between seasons has not had last season's move yet; it is applied when the next offseason begins.
  5: (old) => {
    const rules = { ...(old.rules as League['rules']), development: structuredClone(DEFAULT_RULES.development) };
    const players = Object.fromEntries(Object.entries(old.players as Record<string, { injury?: { matches: number; until?: string } | null }>).map(([id, p]) => {
      // Injuries now count matches missed rather than run to a date.
      const injury = p.injury ? { ...p.injury, left: p.injury.matches, until: undefined } : null;
      if (injury) delete injury.until;
      return [id, { ...p, injury, progress: [] }];
    }));
    const developed = (old.season as number) - 1;
    return { ...old, rules, players, developed };
  },
  6: (old) => {
    const l = old as unknown as League;
    const players = Object.fromEntries(Object.entries(l.players).map(([id, p]) => {
      const profile = profileFor(p, l.seed);
      if (p.injury) {
        const { what, since, matches, kind } = p.injury;
        profile.injuries.push({ what, since, matches, kind });
        profile.recovery = kind === 'long' ? 3 : 1;
      }
      return [id, { ...p, profile }];
    }));
    const rules = { ...l.rules, retention: { ...l.rules.retention, rightToMatch: true } };
    return { ...old, rules, players, career: newCareer() };
  },
  7: old => {
    const l = old as unknown as League;
    const rules = { ...l.rules, ipl: false, finalSeason: l.rules.finalSeason === 2035 ? DEFAULT_RULES.finalSeason : l.rules.finalSeason,
      lineup: { ...l.rules.lineup, maxOverseas: l.season >= 2028 ? 5 : 4 } };
    return { ...old, rules };
  },
  // Older trades always involved the manager's franchise.
  8: old => {
    const l = old as unknown as League;
    return { ...old, trades: l.trades?.map(t => ({ ...t, club: t.club ?? l.userTeam })) };
  },
};

const int = z.number().int(), money = int.nonnegative(), num = z.number();
const teamId = franchiseId;
const role = z.enum(['BAT', 'WK', 'AR', 'PACE', 'SPIN']);
const stand = z.object({ pair: z.tuple([z.string(),z.string()]), runs: money, teamId }).optional();
const clubStats = z.object({ firstWpa:num.optional(),wpa:z.number().optional(),clutchWpa:z.number().optional(), salary: money.optional(), catches: money.optional(),
  splits: z.record(z.string(),z.tuple([money,money,money,money,money])).optional(), season: int, teamId, m: int, inn: int, runs: int, balls: int, outs: int, hs: int, fours: int, sixes: int, bowlBalls: int, conceded: int, wkts: int, bestW: int, bestR: int });
const stats = clubStats.extend({ stints: z.array(clubStats).optional() });
const gradeChange = z.object({ from:num, to:num, development:num, coaching:num });
const skills = z.object({ powerplay: num.nonnegative(), death: num.nonnegative(), spin: num.nonnegative(), pace: num.nonnegative() });
const rights = z.object({
  cards: z.record(teamId, money),
  options: z.record(z.string(), z.object({ teamId, limit: money, capped: z.boolean().optional(), quota: money.optional() })),
}).optional();
const player = z.object({
 promise:z.object({games:int.min(1).max(18),year:int,club:teamId,release:z.boolean(),broken:z.boolean().optional()}).optional(),
 spell:z.enum(['Auto','Powerplay','Middle','Death']).optional(),
 duels:z.record(z.string(),z.tuple([int,int,int])).optional(),
 load:z.object({date:z.string(),stress:num.min(0).max(100)}).optional(),
 positions:z.array(int.min(0)).length(3).optional(),
 training:z.object({focus:z.enum(['Balanced','Batting','Bowling','Fitness','Fielding','Weakness']),fitness:int.min(0).max(8),fielding:int.min(0).max(8)}).optional(),
 partner:teamId.optional(),
  onLoan:z.boolean().optional(),
  mood: z.object({ team:teamId,year:int,games:int,played:int,opportunity:int,role:int,pay:int,results:int,score:int.min(0).max(100),request:z.boolean() }).optional(),
  nationalEnd: int.optional(),
  international: z.array(z.object({season:int, games:money, runs:money, wickets:money, hundreds:money,
    matches:z.array(z.object({date:z.string(),opponent:z.string(),event:z.string(),runs:money,wickets:money,score:money.optional(),against:money.optional(),winner:z.string().optional(),stage:z.string().optional()})).optional(),captain:z.boolean(), debut:z.boolean(), cup:z.string(), cupRuns:money, cupWickets:money})).optional(),
  circuitHistory:z.record(z.string(),z.array(z.object({event:z.string(),games:int,runs:money,wickets:int,rate:money,economy:num}))).optional(),
  domestic: z.array(z.object({ event: z.string(), games: int.positive(), runs: money, wickets: money, rate: money, economy: num })).optional(),
  profile: z.object({
    talent: z.object({ bat: num.min(0).max(95), bowl: num.min(0).max(95) }),
    skills, practice: skills, clutch: z.boolean(), confidence: int.min(-10).max(10), streak: int, recovery: int.min(0).max(3),
    injuries: z.array(z.object({ what: z.string(), kind: z.enum(['short', 'long']), matches: int.positive(), since: z.iso.date() })),
  }),
  id: z.string(), name: z.string(), role, overseas: z.boolean(), country: z.string().nullable(), sourcedRole: z.string().nullable(),
  origin: z.enum(['retained-2027', 'pool-2027', 'late-2027', 'newcomer', 'prospect']), ratingBasis: z.enum(['game-estimate', 'role-based', 'prospect']), joined: int,
  age: int, bat: num, bowl: num, bowlStyle: z.enum(['pace', 'spin']).nullable(), potential: num, form: num, basePrice: money, availableAfter: z.string().nullable(),
  contract: z.object({ teamId, salary: money, since: int, until: int, via: z.enum(['opening', 'auction', 'retained', 'signing', 'free-agent', 'draft', 'transfer', 'renewal']) }).nullable(),
  retired: int.nullable(), unsigned: int,
  injury: z.object({ what: z.string(), kind: z.enum(['short', 'long']), matches: int.min(1), left: int.min(1), since: z.iso.date() }).nullable(),
  ratings: z.array(z.tuple([int, num])), progress: z.array(z.object({ season: int, from: num, to: num, why: z.string(), bat:gradeChange.optional(), bowl:gradeChange.optional() })), seasons: z.array(stats),
});
const innings = z.object({ stand,
  teamId, runs: int, wkts: int.max(10), balls: int, extras: int, phases: z.array(z.object({ runs: int, wkts: int, balls: int })),
  bat: z.array(z.object({ id: z.string(), r: int, b: int, f: int, s: int, how: z.string().nullable(), by: z.string().nullable() })),
  bowl: z.array(z.object({ id: z.string(), b: int, r: int, w: int })),
});
const row = z.object({ teamId, rank: int, played: int, wins: int, losses: int, points: int, runsFor: int, ballsFor: int, runsAgainst: int, ballsAgainst: int, nrr: num });
const lot = z.object({ recallRating: num.optional(), playerId: z.string(), setId: z.string(), basePrice: money, overseas: z.boolean() });
const limits = z.object({ maxSquad: int, maxOverseas: int, minSquad: int, minFillCost: money, maxRecall: int.optional() });
const leader = z.object({ playerId: z.string(), teamId, value: int }).nullable();
const record = z.object({ value: int, text: z.string(), playerId: z.string().nullable(), teamId, season: int }).optional();

const tradeOffer = z.object({
  share:int.min(-50).max(50).optional(),bonus:money.max(300).optional(),clause:z.enum(['playoffs','title','appearances']).optional(),
  partner: teamId, cash: int, give: z.array(z.string()).max(2), get: z.array(z.string()).max(2),
});
const placements=z.array(z.object({team:teamId,club:z.string(),index:int.min(0).max(7),id:z.string(),name:z.string(),year:int,bat:num,bowl:num,start:num.min(0).max(1).optional(),end:num.min(0).max(1).optional(),investment:int.min(0).max(3)})).optional()
const leagueSchema = z.object({
 negotiationLog:z.array(z.object({name:z.string(),date:z.string(),detail:z.string(),year:int})).optional(),
 placements,circuitDay:z.object({year:int,day:int.min(0).max(390)}).optional(),
 jerseys:z.record(z.string(),z.record(z.string(),z.object({number:int.min(1).max(99),retired:int.optional()}))).optional(),
 skipper:z.object({id:z.string(),style:z.enum(['Adaptive','Attack','Contain'])}).optional(),
 overs:z.record(z.string(),z.tuple([z.string(),z.string()])).optional(),
 business:z.record(z.string(),z.object({capacity:int.min(1).max(100000),year:int,bonus:money,fee:money})).optional(),
 gmDeal:z.object({team:teamId,year:int,until:int,salary:money,mandate:z.string()}).optional(),
 national:z.object({country:z.string(),ids:z.array(z.string()).max(15),captain:z.string(),year:int}).optional(),
 office:z.object({manual:z.array(z.string()),done:z.array(z.string()).optional(),read:z.array(z.string()).optional(),year:int.optional(),log:z.array(z.string()).optional()}).optional(),
 rights:z.record(z.string(),z.object({year:int,bid:money,ask:money,round:int,rival:teamId.optional(),offers:z.array(z.object({team:teamId,amount:money})).optional(),closed:z.boolean().optional(),years:int.min(1).max(2).optional()})).optional(),
 ticket:int.min(200).max(3000).optional(),
 affiliate:z.object({academy:z.array(z.object({id:z.string(),year:int,start:num.min(0).max(1),level:int.min(1).max(95).optional(),queued:z.boolean().optional()})).max(5).optional(),autoPass:z.boolean().optional(),rivals:placements,staff:z.record(z.string(),z.string()).optional(),rehab:z.record(z.string(),int).optional(),reserve:money.optional(),deals:z.record(z.string(),z.object({pay:money,from:int,until:int})).optional(),upgrades:z.record(z.string(),int.min(0).max(3)).optional(),index:int.min(0).max(7),club:z.string(),owner:teamId,joined:int,moves:z.array(z.object({minimum:int.min(0).max(20).optional(),penalty:money.optional(),guaranteed:z.boolean().optional(),duty:z.enum(['Auto','Open','Finish','Death','Captain']).optional(),season:int,id:z.string(),name:z.string(),start:num.min(0).max(1),end:num.min(0).max(1).optional(),bat:num,bowl:num,kind:z.enum(['loan','promotion']),source:z.string().optional()}))}).optional(),
  hirings:z.array(z.object({season:int,team:teamId,name:z.string(),role:z.string(),pay:money,until:int})).optional(),
  previews:z.array(z.object({season:int,rows:z.array(z.object({team:teamId,wins:num,low:int,high:int,top:num,title:num,meanRank:num})),
    picks:z.array(z.object({team:teamId,id:z.string(),ovr:int,pot:int,starter:z.boolean()}))})).optional(),
  career: z.object({
    playoffEscrow:money.optional(),
    staffDeals:z.record(z.string(),z.object({until:int,pay:money})).optional(),
    staff:z.record(z.string(),z.string()).optional(),
    departments:z.record(z.string(),int.min(0).max(3)).optional(),
    clubs:z.record(teamId,z.object({budget:money,academy:int.min(0).max(3),fans:int.min(0).max(100)})).optional(),
    academy: int.min(0).max(3), budget: money, spent: money, fans: int.min(0).max(100),
    scouts: z.array(z.string()), tradeBlock: z.array(z.string()).optional(), agreements: z.record(z.string(), money).optional(), offers: z.record(z.string(), money), toss: z.enum(['auto', 'bat', 'field']),
  }),
  app: z.literal('paddle-up-dynasty'), schema: z.literal(SCHEMA), id: z.string().min(1).max(80), name: z.string().min(1).max(40), revision: int,
  seed: z.string().min(1), dataId: z.string(), rules: rulesSchema, userTeam: teamId, season: int.min(2008),
  phase: z.enum(['auction', 'season', 'playoffs', 'recap', 'offseason', 'draft']),
  players: z.record(z.string(), player),
  teams: z.record(z.string(), z.object({ id: teamId, coach: z.string().optional(), style: z.enum(['win-now', 'youth', 'value', 'stars']), purse: money, lineup: z.array(z.string()).nullable(), subs: z.array(z.string()).nullable() })),
  fixtures: z.array(z.object({
    id: z.string(), stage: z.string(), round: int, date: z.iso.date(), home: teamId, away: teamId,
    result: z.object({ rain:z.object({overs:int.min(5).max(20),par:int.min(0)}).optional(),odds:z.array(num.min(0).max(100)).optional(), innings: z.tuple([innings, innings]), winner: z.union([teamId,z.literal("NR")]), margin: z.string(), superOver: z.object({ runs: z.tuple([int, int]), note: z.string() }).nullable(), best: z.string(), recap: z.string().optional(), conditions: z.string(),
      impact: z.array(z.object({ teamId, in: z.string(), out: z.string(), innings: z.union([z.literal(1), z.literal(2)]) })).optional(),
      injuries: z.array(z.object({ id: z.string(), teamId, what: z.string(), kind: z.enum(['short', 'long']), matches: int })).optional(),
    }).nullable(),
  })),
  bidLimits:z.record(z.string(),money).optional(),
  auctionReports: z.array(z.object({
    season:int,
    grades:z.array(z.object({team:teamId,grade:z.enum(['A','B','C','D','F','—']),spent:money,budget:money,buys:int,needs:int,value:z.number().int()})),
    bargains:z.array(z.object({id:z.string(),team:teamId,ovr:int,price:money,estimate:money})).max(10),
    unsold:z.array(z.object({id:z.string(),ovr:int,base:money,eligible:int,recalled:z.boolean(),
      reason:z.enum(['full','quota','funds','competition','depth','late','passed'])})),
  })).optional(),
  auction: z.object({
    id: z.string(), kind: z.enum(['mini', 'mega']), season: int, seed: z.string(), setNames: z.record(z.string(), z.string()),
    setup: z.object({ rights, datasetId: z.string(), limits, order: z.array(lot), teams: z.array(z.object({ id: teamId, purse: money, squadCount: int, overseasCount: int })), recall: z.array(z.string()).optional() }),
  }).nullable(),
  draft: z.object({
    teams: z.array(teamId), order: z.array(teamId), pool: z.array(z.object({ playerId: z.string(), from: teamId })),
    picks: z.array(z.object({ teamId, playerId: z.string().nullable(), from: teamId.nullable(), cost: money, why: z.string() })),
  }).nullable(),
  agedFor: int, developed: int, decisions: z.object({ retain: z.array(z.string()), release: z.array(z.string()) }),
  gmNotes: z.array(z.object({ season: int, text: z.string().max(2000) })).max(200).optional(),
  protectedPlayers: z.array(z.string()).optional(),
  savedTrades: z.array(tradeOffer.extend({ season: int })).max(100).optional(),
  notes: z.array(z.object({ teamId, text: z.string() })), watch: z.array(z.string()), shortlist: z.array(z.string()).optional(),
  history: z.array(z.object({
    ledger:z.array(z.array(z.string())).optional(),
    circuits:z.array(z.object({champion:z.string(),players:z.array(z.tuple([z.string(),z.string(),z.string()])),games:z.array(z.tuple([z.string(),z.string(),z.string(),z.string(),z.string(),z.array(z.tuple([money,money,money,money,money,money]))]))})).optional(),
    payroll: z.record(z.string(),z.tuple([teamId,money])).optional(),
    matches: z.array(z.object({card:z.tuple([innings,innings]).optional(),odds:z.array(num.min(0).max(100)).optional(),first:teamId.optional(),id:z.string(), date:z.iso.date(), stage:z.string(), home:teamId, away:teamId,
      winner:z.union([teamId,z.literal("NR")]), margin:z.string(), best:z.string(), close:z.boolean(), superOver:z.boolean(), score:z.string()})).optional(),
    stand, games: z.array(z.tuple([teamId,teamId,z.union([teamId,z.literal("NR")])])).optional(),
    season: int, champion: teamId, runnerUp: teamId, table: z.array(row).min(8).max(20),
    playoffs: z.array(z.object({ id: z.string(), home: teamId, away: teamId, winner: teamId, score: z.string() })),
    board: z.object({ profit: int, fans: int, bonus: money }).optional(),
    topBat: leader, topBowl: leader, user: z.object({ team:teamId.optional(), rank: int, note: z.string() }),
  })),
  trades: z.array(tradeOffer.extend({
    club: teamId, season: int, date: z.iso.date(), reason: z.string().optional(), earned: z.record(z.string(),money),
  })).optional(),
  inquiries: z.array(tradeOffer.extend({
    id: z.string(), round: int.positive(), deadline: int.positive(), limit: int, reason: z.string(),
    status: z.enum(['pending','accepted','declined','expired','withdrawn']),
  })).optional(),
  transactions: z.array(z.object({ exchange:z.object({id:z.string(),from:teamId,fee:money}).optional(),
    season: int, type: z.enum(['opening', 'bought', 'retained', 'released', 'expired', 'retired', 'signed', 'newcomer', 'prospect', 'left', 'drafted', 'transferred', 'renewed']),
    playerId: z.string(), teamId: teamId.nullable(), amount: int.nullable(), note: z.string().optional(),
  })),
  records: z.object({ teamTotal: record, lowTotal: record, innings: record, bowling: record, seasonRuns: record, seasonWickets: record }),
});

/** Everything unlawful about a league, in plain words. Used on import, on load and throughout the tests. */
export function leagueProblems(l: League): string[] {
  const out: string[] = [];
  const r = l.rules;
  out.push(...rulesProblems(r));
  if (r.lineup.maxOverseas !== (r.policy?.overseas ?? (l.season >= 2029 ? 6 : l.season >= 2028 ? 5 : 4)))
    out.push('The overseas XI limit does not match the season.');
  if(r.format){
    const ids=Object.keys(l.teams);
    if(ids.length>20||ids.length!==r.format.clubs.length||!ids.every(t=>r.format!.clubs.includes(t))||l.season<r.format.start)out.push('Invalid league membership.');
  }else{
  if(l.season<2027)out.push('Unknown start year.');
  if (!TEAM_IDS.every((id) => id in l.teams)) out.push('The ten original franchises are not all present.');
  // Expansion waves join whole and in order.
  const joined = teamIds(l).slice(TEAM_IDS.length).sort().join();
  if (Object.keys(l.teams).length !== teamIds(l).length || ![0, ...r.expansion.waves.map((_, i) => i + 1)].some((n) => r.expansion.waves.slice(0, n).flatMap((w) => w.teams).sort().join() === joined)) out.push('The expansion franchises are not the ones this league expects.');
  }
  if (!Object.hasOwn(l.teams,l.userTeam)) out.push('Your franchise is not in the league.');
  for (const [id, p] of Object.entries(l.players)) {
    if (p.id !== id) out.push(`Player ${id} is stored under the wrong id.`);
    if (p.retired !== null && p.contract) out.push(`${p.name} is retired but still has a contract.`);
    if (p.bat > r.development.maxRating || p.bowl > r.development.maxRating) out.push(`${p.name} has a rating above the cap.`);
  }
  const known = (id: string) => id in l.players;
  for (const id of teamIds(l)) {
    const squad = Object.values(l.players).filter((p) => p.contract?.teamId === id);
    const t = l.teams[id];
    if (!t) continue;
    if (squad.length > r.squad.max) out.push(`${id} has ${squad.length} players.`);
    if (squad.filter((p) => p.overseas).length > r.squad.maxOverseas) out.push(`${id} has too many overseas players.`);
    const paid = squad.reduce((s, p) => s + p.contract!.salary, 0);
    if (l.phase !== 'offseason' && paid + t.purse > (!r.format && l.season === 2027 ? 13000 : capFor(r, l.season))) out.push(`${id} has more salary and purse than the cap allows.`);
    if (l.phase === 'season' || l.phase === 'playoffs') {
      if (squad.length < r.squad.min) out.push(`${id} is below the minimum squad.`);
      if (t.lineup) out.push(...lineupProblems(t.lineup, squad, r, null).map((x) => `${id} lineup: ${x}`));
      if (t.subs) out.push(...subsProblems(t.subs, t.lineup ?? [], squad, r).map((x) => `${id} substitutes: ${x}`));
    }
  }
  if ((l.phase === 'auction') !== (l.auction !== null)) out.push('The auction does not match the stage of the season.');
  if ((l.phase === 'draft') !== (l.draft !== null)) out.push('The expansion draft does not match the stage of the season.');
  if (l.draft) {
    const got = l.draft.picks.filter((p) => p.playerId);
    if (l.draft.picks.some((p, i) => p.teamId !== l.draft!.order[i])) out.push('The expansion draft is out of order.');
    if (new Set(got.map((p) => p.playerId)).size !== got.length || got.some((p) => l.players[p.playerId!]?.contract?.teamId !== p.teamId)) out.push('The expansion draft picks do not match the squads.');
  }
  if (l.auction) {
    const ids = l.auction.setup.order.map((o) => o.playerId);
    if (new Set(ids).size !== ids.length) out.push('A player is in the auction pool twice.');
    for (const id of ids) {
      const p = l.players[id];
      if (!p) out.push(`The auction pool has an unknown player (${id}).`);
      else if (p.contract) out.push(`${p.name} is in the auction pool but already has a team.`);
      else if (p.retired !== null) out.push(`${p.name} is in the auction pool but has retired.`);
    }
    const rights = l.auction.setup.rights;
    if (rights) {
      if (!r.retention.rightToMatch || l.auction.kind !== 'mega') out.push('Match cards require a mega auction.');
      for (const t of l.auction.setup.teams) {
        const available = rights.cards[t.id] ?? 0;
        if (available > Math.max(0, retentionLimit(r,l.season) - t.squadCount)) out.push(`${t.id} has too many match cards.`);
      }
      const former = new Map(l.transactions.filter(t => t.season === l.season && t.type === 'released').map(t => [t.playerId, t.teamId]));
      for (const [id, option] of Object.entries(rights.options)) {
        if (!ids.includes(id) || former.get(id) !== option.teamId || !rights.cards[option.teamId]) out.push('Invalid Right to Match option.');
      }
    }
    for (const t of l.auction.setup.teams) if (t.purse !== l.teams[t.id]?.purse) out.push(`${t.id}'s auction purse does not match its books.`);
  }
  const fx = l.fixtures.map((f) => f.id);
  if (new Set(fx).size !== fx.length) out.push('A fixture appears twice.');
  for (const f of l.fixtures) if (f.result) for (const i of f.result.innings) {
    if (i.bat.reduce((s, b) => s + b.r, 0) + i.extras !== i.runs || i.bowl.reduce((s, b) => s + b.r, 0) !== i.runs) out.push(`Scorecard ${f.id} does not add up.`);
    if (![...i.bat, ...i.bowl].every((x) => known(x.id))) out.push(`Scorecard ${f.id} has an unknown player.`);
  }
  if (![...l.career.scouts, ...(l.career.tradeBlock ?? []), ...Object.keys(l.career.offers)].every(known)) out.push('Unknown player in career decisions.');
  if(l.previews?.some(p=>p.picks.some(x=>!known(x.id)))) out.push('Unknown player in season predictions.');
  const a=l.affiliate;
  if(a&&(!clubsFor(a.index).includes(a.club)||!Object.hasOwn(l.teams,a.owner)||a.joined<2027||a.joined>l.season||a.moves.some(m=>!known(m.id)||m.season<a.joined||m.season>l.season||(m.end??1)<m.start)))out.push('Invalid affiliate record.');
  for (const p of Object.values(l.players))
    if (
      p.onLoan &&
      !(a?.rivals??l.placements)?.some(
        (r) => r.id === p.id && r.year === l.season && r.team === p.contract?.teamId && r.end === undefined,
      ) &&
      (!a ||
        p.contract?.teamId !== a.owner ||
        !a.moves.some((m) => m.season === l.season && m.id === p.id && m.kind === 'loan' && m.end === undefined))
    )
      out.push('Invalid affiliate loan.');
  const traded = new Set<string>();
  for (const deal of l.trades ?? []) {
    const ids = [...deal.give, ...deal.get];
    if (!Object.hasOwn(l.teams,deal.partner) || !Object.hasOwn(l.teams,deal.club) ||
        deal.partner === deal.club || deal.partner === (l.history.find(h=>h.season===deal.season)?.user.team??l.userTeam) || !ids.length ||
        deal.season > l.season || Object.keys(deal.earned).length !== ids.length ||
        new Set(ids).size !== ids.length || !ids.every(id => Object.hasOwn(l.players,id) &&
          Object.hasOwn(deal.earned,id) && !traded.has(deal.season + ':' + id))) {
      out.push('Invalid regular-season trade.');
    }
    for (const id of ids) traded.add(deal.season + ':' + id);
  }
  const offers = new Set<string>();
  for (const q of l.inquiries ?? []) {
    const ids = [...q.give,...q.get];
    if (!Object.hasOwn(l.teams,q.partner) || q.partner === l.userTeam || offers.has(q.id) ||
        !ids.length || !ids.every(id => Object.hasOwn(l.players,id)) || new Set(ids).size !== ids.length ||
        q.limit > q.cash || q.deadline <= q.round || (q.status === 'pending' && (l.phase !== 'season' ||
          q.give.some(id => l.players[id]?.contract?.teamId !== l.userTeam) ||
          q.get.some(id => l.players[id]?.contract?.teamId !== q.partner)))) out.push('Invalid trade inquiry.');
    offers.add(q.id);
  }
  if (!l.transactions.every((t) => known(t.playerId))) out.push('The transaction list has an unknown player.');
  if (l.agedFor !== l.season) out.push('Player ages do not match the season.');
  return out;
}

// Older saves paid the agreed salary but charged the higher of salary and
// slab. Retention transactions are in the original slab order, even after trades.
function retentionCorrection(l: League) {
  const deals = l.career.agreements;
  if (!deals || !Object.keys(deals).length || l.phase === 'offseason') return;
  const kept = l.transactions.filter(t => t.season === l.season && t.teamId === l.userTeam && t.type === 'retained');
  let cappedCount = 0, refund = 0, budget = capFor(l.rules,l.season);
  for (const [i,t] of kept.entries()) {
    const p = l.players[t.playerId];
    if (!p || t.amount === null) return;
    const slab = retentionSlab(l.rules,i,capped(p) ? cappedCount++ : null);
    if (t.amount !== (deals[p.id] ?? slab)) return;
    budget -= t.amount;
    refund += Math.max(0,slab - t.amount);
  }
  if (refund > 0) return { budget, refund };
}

function restoreRetentionPurse(l: League) {
  const correction = retentionCorrection(l);
  if (!correction) return;
  const {budget, refund} = correction;
  const club = l.teams[l.userTeam]!;
  const opening = l.auction?.setup.teams.find(t => t.id === l.userTeam);
  const grade = l.auctionReports?.find(a => a.season === l.season)?.grades.find(g => g.team === l.userTeam);
  const previous = opening?.purse ?? grade?.budget ?? (l.phase === 'draft' ? club.purse : undefined);
  if (previous !== budget - refund) return;
  const payroll = Object.values(l.players).reduce((sum,p) =>
    sum + (p.contract?.teamId === l.userTeam ? p.contract.salary : 0), 0);
  if (club.purse + payroll + refund > capFor(l.rules,l.season)) return;
  club.purse += refund;
  if (opening) opening.purse = budget;
  if (grade) grade.budget = budget;
}

export type OpenResult = { ok: true; league: League; upgraded: boolean } | { ok: false; reason: 'newer' | 'damaged'; message: string };

/** Never throws and never alters the input, so a save that can't be opened is always still there to export. */
export function openSave(raw: unknown, migrations: Record<number, Migration> = MIGRATIONS, target = SCHEMA): OpenResult {
  const bad = (message: string): OpenResult => ({ ok: false, reason: 'damaged', message });
  if (!raw || typeof raw !== 'object' || (raw as { app?: unknown }).app !== 'paddle-up-dynasty') return bad('This is not an IPL Dynasty save.');
  let data = structuredClone(raw) as Record<string, unknown>;
  const from = data.schema;
  if (typeof from !== 'number' || !Number.isInteger(from)) return bad('This save has no version number.');
  if (from > target) return { ok: false, reason: 'newer', message: `This save was made by a newer version of the game (save version ${from}, this game reads up to ${target}). Update the game to open it.` };
  for (let v = from; v < target; v++) {
    const step = migrations[v];
    if (!step) return bad(`This game no longer knows how to upgrade save version ${v}.`);
    try { data = { ...step(data), schema: v + 1 }; } catch { return bad(`Upgrading this save from version ${v} failed.`); }
  }
  const parsed = leagueSchema.safeParse(data);
  if (!parsed.success) { const i = parsed.error.issues[0]!; return bad(`The save is damaged at ${i.path.join('.') || 'the top level'}: ${i.message}`); }
  const league = parsed.data as League;
  // Old affiliate bids are obsolete. IPL auction rights live separately under auction.setup.
  if (league.rights) league.rights = undefined;
  if(league.season>=2029){
    league.rules.lineup.maxOverseas=league.rules.policy?.overseas??6;
    league.rules.squad.maxOverseas=10;
    if(league.auction) league.auction.setup.limits.maxOverseas=10;
  }
  // The ten-slot rules allowed two extra uncapped RTMs. Reprice only unused rights.
  const legacy = league.auction?.setup;
  if (legacy?.rights && expandedRetentions(league.rules,league.season)) {
    for (const team of legacy.teams) {
      if (legacy.rights.cards[team.id] !== 10-team.squadCount) continue;
      const count = Math.max(0,8-team.squadCount);
      legacy.rights.cards[team.id] = count;
      if (!count) for (const [id,option] of Object.entries(legacy.rights.options))
        if (option.teamId===team.id) delete legacy.rights.options[id];
    }
  }
  const problems = leagueProblems(league);
  if (!problems.length && league.affiliate && !league.affiliate.academy) league.affiliate = enroll(league).affiliate;
  if (problems.length) return bad(`The save breaks the game's rules: ${problems.slice(0, 3).join(' ')}`);
  // Restore previously excluded RTM options without losing user bid limits.
  // openLiveAuction subtracts any cards already spent from this opening allocation.
  const setup = league.auction?.setup;
  if (setup?.rights && expandedRetentions(league.rules,league.season)) {
    const rights = matchRights(league,setup);
    for (const [id,option] of Object.entries(rights.options)) {
      option.limit = setup.rights.options[id]?.limit ?? option.limit;
    }
    setup.rights = rights;
  }
  restoreRetentionPurse(league);
  // Upgrade older auction plans without disturbing nomination priority.
  const pricing = league.rules.pricing;
  if (pricing.recallMax === 40 && pricing.recallFrom === 70) {
    pricing.recallMax = DEFAULT_RULES.pricing.recallMax;
    pricing.recallFrom = DEFAULT_RULES.pricing.recallFrom;
    if (league.auction) {
      const { setup, setNames } = league.auction;
      setup.limits.maxRecall = pricing.recallMax;
      setup.recall = [...new Set([...(setup.recall ?? []), ...recallList(league.players, setup.order, league.rules)])];
      for (const o of setup.order) o.recallRating = overall(league.players[o.playerId]!);
      setNames[RECALL_SET] = RECALL_NAME;
    }
  }
  return { ok: true, league, upgraded: from !== target };
}

const liveSchema = z.object({
  rtm: z.enum(['offer','raise','confirm']).optional(),
  rights,
  version: int, datasetId: z.string(), rulesVersion: z.string(), seed: z.string(), pace: z.enum(['relaxed', 'standard', 'quick']), breaks: z.boolean(),
  phase: z.enum(['live', 'break', 'complete']), pausedRemaining: num.nullable(), limits, order: z.array(lot),
  lot: lot.extend({
    id: z.string(), index: int, status: z.enum(['open', 'sold', 'unsold']), openedAt: num, deadline: num,
    bids: z.array(z.object({ teamId, amount: money, at: num })), passes: z.array(teamId), extensions: int, fast: z.boolean(), quiet: z.boolean().optional(),
  }).nullable(),
  teams: z.record(z.string(), z.object({ id: teamId, purse: money, bought: z.array(z.object({ playerId: z.string(), price: money })), squadCount: int, overseasCount: int })),
  history: z.array(z.object({ matched: z.boolean().optional(), lotIndex: int, playerId: z.string(), setId: z.string(), status: z.enum(['sold', 'unsold']), teamId: teamId.nullable(), price: money.nullable(), bidCount: int })),
  processed: z.record(z.string(), z.any()), recall: z.array(z.string()).optional(),
});

/** A live auction is only resumed into the league and season it came from, and only if its money adds up. */
export function openLiveAuction(l: League, raw: unknown): AuctionState | null {
  const p = liveSchema.safeParse(raw);
  if (!p.success || !l.auction) return null;
  const s = p.data as AuctionState;
  const { setup } = l.auction;
  const same = (a: LotEntry[], b: LotEntry[]) => a.length === b.length && a.every((x, i) => x.playerId === b[i]!.playerId && x.basePrice === b[i]!.basePrice);
  if (s.datasetId !== setup.datasetId || s.seed !== l.auction.seed || !same(s.order.slice(0, setup.order.length), setup.order)) return null;
  if (!!setup.rights !== !!s.rights) return null;
  if (setup.rights && s.rights) {
    const cards = { ...setup.rights.cards };
    for (const sale of s.history.filter(h => h.matched)) {
      const right = setup.rights.options[sale.playerId];
      // Already completed matches in a legacy auction stay sold, with no more cards granted.
      if (sale.teamId && !cards[sale.teamId] && expandedRetentions(l.rules,l.season) &&
        l.transactions.some(t=>t.season===l.season && t.type==='released' && t.playerId===sale.playerId && t.teamId===sale.teamId)) {
        const kept=setup.teams.find(t=>t.id===sale.teamId)?.squadCount ?? 10;
        if (kept+s.history.filter(h=>h.matched && h.teamId===sale.teamId).length<=10) continue;
      }
      if (!right || right.teamId !== sale.teamId || !sale.price || (right.teamId !== l.userTeam && sale.price > right.limit) || !cards[right.teamId]) return null;
      if (right.quota !== undefined && s.history.filter(h => h.matched && h.teamId === right.teamId && setup.rights!.options[h.playerId]?.capped === right.capped).length > right.quota) return null;
      cards[right.teamId]!--;
    }
    s.rights = { ...setup.rights, cards };
    if (s.rtm && s.lot && expandedRetentions(l.rules,l.season)) {
      const owner = l.transactions.find(t=>t.season===l.season && t.type==='released' && t.playerId===s.lot!.playerId)?.teamId;
      if (owner && !cards[owner]) s.rtm=undefined;
    }
  }
  if (s.rtm) {
    const bid = s.lot?.bids.at(-1), option = s.lot && s.rights?.options[s.lot.playerId];
    if (!s.lot || s.lot.status !== 'open' || !option || !bid || !canMatch(s,s.lot.playerId) || s.phase !== 'live' || bid.teamId === option.teamId ||
      (s.rtm === 'raise' ? bid.teamId : option.teamId) !== l.userTeam || !s.rights?.cards[option.teamId]) return null;
  }
  s.limits.maxOverseas=setup.limits.maxOverseas;
  const again = s.order.slice(setup.order.length).map((o) => o.playerId);
  const unsold = new Set(s.history.filter((h) => h.status === 'unsold').map((h) => h.playerId));
  // Preserve already-started legacy rounds, including their completed purchases.
  const legacy = s.limits.maxRecall === 40 && again.length && !s.order[0]?.recallRating;
  const limit = legacy ? 40 : setup.limits.maxRecall ?? 0;
  if (again.length > limit || new Set(again).size !== again.length || !again.every(id => unsold.has(id) && setup.recall?.includes(id))) return null;
  if (again.length) s.recall = [];
  else if (s.phase !== 'complete') {
    s.recall = setup.recall;
    s.limits = setup.limits;
    s.order = setup.order;
  }
  for (const t of setup.teams) {
    const now = s.teams[t.id];
    const won = s.history.filter((h) => h.teamId === t.id);
    const paid = won.reduce((n,h) => n + h.price!, 0);
    if (now && t.id === l.userTeam && now.purse + paid < t.purse) {
      const fix = retentionCorrection(l);
      if (fix && t.purse === fix.budget && now.purse + paid === fix.budget - fix.refund) now.purse += fix.refund;
    }
    if (!now || now.purse + paid !== t.purse || now.squadCount !== t.squadCount + won.length || now.bought.length !== won.length) return null;
  }
  return s;
}
export interface ExportFile { app: 'paddle-up-dynasty-export'; exportedAt: string; league: League; live: AuctionState | null }
export const makeExport = (league: League, live: AuctionState | null, at: string): string =>
  JSON.stringify({ app: 'paddle-up-dynasty-export', exportedAt: at, league, live } satisfies ExportFile);
export function readExport(text: string): { ok: true; league: League; live: AuctionState | null } | { ok: false; message: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, message: 'That file is not valid JSON.' }; }
  const file = raw as Partial<ExportFile> | null;
  if (file?.app !== 'paddle-up-dynasty-export') return { ok: false, message: 'That file is not an IPL Dynasty export.' };
  const opened = openSave(file.league);
  if (!opened.ok) return { ok: false, message: opened.message };
  const live = file.live ? openLiveAuction(opened.league, file.live) : null;
  if (file.live && !live) return { ok: false, message: 'The live auction inside this file does not match its league.' };
  return { ok: true, league: opened.league, live };
}
