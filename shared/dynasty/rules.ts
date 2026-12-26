import { z } from 'zod';
import { LAST_INTAKE } from './newcomers.ts';
import rulesJson from '../../data/dynasty-rules.v1.json' with { type: 'json' };
import { EXPANSION_IDS, TEAM_IDS } from '../data.ts';
import type { Role } from '../types.ts';

const lakh = z.number().int().nonnegative();
const frac = z.number().min(0).max(1);
const phase = z.object({
  id: z.string(), name: z.string(), fromOver: z.number().int(), toOver: z.number().int(),
  wicket: frac, dot: frac, one: frac, two: frac, three: frac, four: frac, six: frac, wide: frac,
});
const style = z.object({
  label: z.string(), blurb: z.string(), peakAge: z.number(), youth: z.number(), form: z.number(),
  spend: z.number().positive(), maxShare: z.number().min(0.05).max(1), thrift: z.number().positive(),
});
const lean = z.object({ spots: z.number().int(), purse: z.number(), release: z.number(), reach: z.number() });
/** How AI owners spread an auction out. Every number is a soft target: a rare fit or the last option for a role overrides it. */
export const pacingSchema = z.object({
  /** Places and share of the opening purse to keep for later sets, for teams that start with enough open places. */
  holdSpots: z.number().int().min(0), holdFromOpenSpots: z.number().int().min(1), holdPurse: frac,
  /** How far through the auction (0 to 1, by sets and remaining quality) reserves start and finish being released. */
  releaseFrom: frac, releaseTo: frac,
  /** Names on a shortlist per open place. Above 1 because some targets will be lost to rivals. */
  shortlistPerSpot: z.number().min(1),
  /** How much longer the shortlist is by the end, as a share of its starting length. */
  widenLate: z.number().min(0),
  /** The rating of this many-th best active player counts as replacement level. Nobody below it is worth a place on merit. */
  replacementRank: z.number().int().min(50),
  /** How far each team's own timing can drift from its style, seeded per auction. */
  spread: frac,
  byStyle: z.object({ 'win-now': lean, youth: lean, value: lean, stars: lean }),
});
/** What owners will pay. One curve from rating to price for the whole room; teams differ around it but never ignore it. */
export const pricingSchema = z.object({
  /** The price the curve flattens towards for the very best, before a team's own adjustments. */
  topLakh: lakh,
  /** Past this an owner thinks hard: only this share of any extra enthusiasm becomes money. Keeps bidding wars rare and finite. */
  softCapLakh: lakh, softCapSlope: frac,
  /** Ordinary limit before IPL star premiums and exceptional bidding wars. */
  ceilingLakh: lakh,
  /** Rating points over which prices climb. Smaller is steeper. */
  steepness: z.number().positive(),
  /** The rating worth half of topLakh is worked out from the room's money and the pool, with a lower floor in later IPL seasons. */
  midFrom: z.number(), midTo: z.number(),
  /** Share of the room's spare money the curve is set to use up. */
  spendTarget: z.number().positive(),
  /** At or above this rating, no bid from anyone is treated as a mistake and owners look again. */
  qualityRating: z.number(),
  /** Extra share of its purse a team may put into one star, on top of its style's normal limit. */
  starShare: frac,
  /** Seeded spread: how bold each team is this auction, and how teams differ on one player. */
  teamSwing: frac, playerSwing: frac,
  /**
   * A bidding war: in this share of auctions, two owners who can afford it fight over one of the very best players
   * (the best rating in the pool, and at least warFromRating) and he goes for between warFromLakh and warToLakh. Purse and squad rules still apply.
   */
  warChance: frac, warFromRating: z.number(), warFromLakh: lakh, warToLakh: lakh,
  /** Premium for the last player of his quality in a role. */
  lastOfKind: z.number().min(1),
  /** How many owners keep money and an overseas place back for each star still to come, and what share of his price. */
  waitingTeams: z.number().int().min(0), waitingShare: frac,
  /** Share of that saving an owner keeps back while bidding on another star, and the share of its purse it may spend on a star it saved for. */
  starOnStar: frac, savedShare: frac,
  /** Share of a star's going rate any owner with a place, the money and a use for him will bid, so no star goes cheap to a lone bidder. */
  supportShare: frac,
  /** Unsold players rated at least this come back once, best first, up to recallMax, and go for less. */
  recallFrom: z.number(), recallMax: z.number().int().min(0),
  /** In the accelerated round, any team with a need, a place and the money bids for players rated this or more, up to recallLift over base price. */
  recallBuyFrom: z.number(), recallLift: z.number().min(0),
  /** A player in a covered role is still worth a place if he beats the weakest player on the bench in that role by this much. */
  depthUpgrade: z.number().min(0),
});
const venue = z.object({ name: z.string(), runs: z.number(), spin: z.number(), pace: z.number() });
const term = z.object({ cheapBelowLakh: lakh, cheapSeasons: z.number().int().min(1), seasons: z.number().int().min(1) });

/** Every rule a dynasty runs on. A copy is stored in each save, so later edits to the file never change a running game. */
export const franchiseId=z.string().trim().min(1).max(25).refine(x=>!(x in Object.prototype)&&!/[\u0000-\u001f:<>|]/.test(x))
export const rulesSchema = z.object({
  rain:z.boolean().optional(),
  poolStart:z.number().int().min(2027).optional(),
  fixedRules:z.boolean().optional(),
  bonusPoint:z.boolean().optional(),
  earlyDeadline:z.boolean().optional(),
  ballot:z.object({year:lakh,team:franchiseId,choice:z.boolean()}).optional(),
  amendments:z.array(z.object({
    season:lakh,kind:z.enum(['impact','powerplay','squad','purse','deadline','bonus','tiebreak']),before:lakh,after:lakh,
    vote:z.object({total:lakh,yes:lakh,mine:z.boolean()}).optional()
  })).optional(),
  tiers:z.object({upper:z.array(franchiseId),rounds:z.number().int().min(1).max(3)}).optional(),
  policy:z.object({spots:z.union([z.literal(4),z.literal(6),z.literal(8)]),overseas:z.number().int().min(4).max(8)}).optional(),
  format:z.object({kind:z.enum(['history','custom']),start:z.number().int().min(2008).max(2027),clubs:z.array(franchiseId).min(8).max(20),upper:z.array(franchiseId),spots:z.union([z.literal(4),z.literal(6),z.literal(8)]),rounds:z.number().int().min(1).max(4),color:z.string().regex(/^#[0-9a-f]{6}$/i)}).optional(),
  ipl: z.boolean().default(false), version: z.string(), note: z.string(),
  squad: z.object({ max: z.number().int().min(15).max(30), maxOverseas: z.number().int().min(4).max(12), min: z.number().int().min(15).max(25), minFillCostLakh: lakh }),
  lineup: z.object({ size: z.literal(11), maxOverseas: z.number().int().min(0).max(11), minKeepers: z.number().int().min(1), minBowlingOptions: z.number().int().min(5), subs: z.number().int().min(0).max(5) }),
  /** Chance a player who plays a match is hurt in it (more for pace bowlers), the share that are long, and how many matches each kind lasts. */
  injuries: z.object({ perMatch: frac, paceFactor: z.number().min(1), longShare: frac, short: z.tuple([z.number().int().min(1), z.number().int().min(1)]), long: z.tuple([z.number().int().min(1), z.number().int().min(1)]) }),
  purse: z.object({ capLakh2028: lakh.min(5000), growthPerSeasonLakh: lakh }),
  auctionCycle: z.object({ firstMegaSeason: z.number().int().min(2009), megaEverySeasons: z.number().int().min(1) }),
  retention: z.object({
    maxPlayers: z.number().int().min(0).max(15), costsLakh: z.array(lakh),
    rightToMatch: z.boolean(),
  }),
  /** New franchises. Each wave joins at the first mega auction on or after its season, through a draft of unretained players. */
  expansion: z.object({
    waves: z.array(z.object({ season: z.number().int().min(2028), teams: z.array(z.string()).min(1) })),
    picks: z.number().int().min(0).max(15), minPicks: z.number().int().min(0), maxFromOneTeam: z.number().int().min(1), maxOverseas: z.number().int().min(0), costsLakh: z.array(lakh),
  }),
  /** The last season. The list of real newcomers lasts until then. */
  finalSeason: z.number().int().min(2009).max(LAST_INTAKE),
  contracts: z.object({ megaRetained: z.number().int().min(1), mega: term, mini: term }),
  season: z.object({
    start: z.string().regex(/^\d\d-\d\d$/), roundDays: z.number().int().min(1), matchesPerDay: z.array(z.number().int()).min(1),
    playoffGapDays: z.number().int().min(1), weekDays: z.number().int().min(1), pointsForWin: z.number().int().min(1),
    maxOvers: z.number().int().min(5).max(20), maxOversPerBowler: z.number().int().min(1),
    tieBreakers: z.array(z.enum(['points', 'wins', 'netRunRate', 'headToHead', 'teamId'])).min(1),
    playoffs: z.array(z.object({ id: z.string(), name: z.string(), home: z.string(), away: z.string() })).min(1),
  }),
  development: z.object({
    curve: z.array(z.object({ maxAge: z.number(), drift: z.number() })).min(1), fullPlayingTimeMatches: z.number().positive(),
    spread: z.number(), minRating: z.number().int(), maxRating: z.number().int().max(99), formCarry: frac,
    /** How much of a season's performance above or below a player's rating carries into the rating, and how many balls make a fair sample. */
    perfWeight: z.number().min(0), perfShrinkBalls: z.number().positive(),
    /** By rating: how far performance moves him (the best move slowly), the most he can move in a season, and how wide his season-long swing is. */
    sensitivity: z.array(z.object({ from: z.number(), k: z.number().min(0) })).min(1),
    maxStepBy: z.array(z.object({ from: z.number(), step: z.number().positive() })).min(1),
    seasonForm: z.array(z.object({ from: z.number(), sd: z.number().min(0) })).min(1),
  }),
  retirement: z.object({
    byAge: z.array(z.object({ minAge: z.number(), chance: frac })), unusedBonus: frac,
    unsignedSeasonsToLeave: z.number().int().min(1), leaveChance: frac, unsignedMinAge: z.number().int(),
  }),
  /** Real players who were not on the 2027 list, joining each year until data/real-newcomers.v1.json runs out. Nobody is invented. */
  /** Real newcomers each season, and how many more come from the Indian additions on top. */
  newcomers: z.object({ perSeason: z.number().int().min(0), indianPerSeason: z.number().int().min(0).default(8) }),
  styles: z.object({ 'win-now': style, youth: style, value: style, stars: style }),
  pacing: pacingSchema,
  pricing: pricingSchema,
  teamStyles: z.record(z.string(), z.enum(['win-now', 'youth', 'value', 'stars'])),
  venues: z.record(z.string(), venue),
  match: z.object({
    homeSkill: z.number(), pitchSwing: z.number(), formWeight: z.number(), maxForm: z.number(),
    phases: z.array(phase).length(3), superOverMaxRounds: z.number().int().min(1),
  }),
}).superRefine((r, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (r.squad.min > r.squad.max) bad('The minimum squad cannot be larger than the maximum.');
  if (r.retention.costsLakh.length < r.retention.maxPlayers) bad('Every retention place needs a cost.');
  if (r.expansion.costsLakh.length < r.expansion.picks) bad('Every expansion pick needs a cost.');
  const joining = r.expansion.waves.flatMap((w) => w.teams);
  if (r.format) {const {clubs,upper,spots}=r.format;if(new Set(clubs).size!==clubs.length||new Set(upper).size!==upper.length||upper.some(t=>!clubs.includes(t))||(upper.length||clubs.length)<spots||r.finalSeason<r.format.start)bad("Invalid division or playoff field.");}
  if (new Set(joining).size !== joining.length || joining.some((id) => r.format ? !['EXP 1','EXP 2'].includes(id) : !EXPANSION_IDS.includes(id) || !r.venues[id])) bad('The expansion teams are not set up correctly.');
  if ((TEAM_IDS.length + joining.length) % 2) bad('The league needs an even number of teams.');
  const all = r.retention.costsLakh.slice(0, r.retention.maxPlayers).reduce((a, b) => a + b, 0);
  const fill = Math.max(0, r.squad.min - r.retention.maxPlayers) * r.squad.minFillCostLakh;
  if (all + fill > r.purse.capLakh2028) bad('Keeping the maximum number of players would leave too little to fill a squad.');
});
export type DynastyRules = z.infer<typeof rulesSchema>;

export const DEFAULT_RULES: DynastyRules = rulesSchema.parse(rulesJson);

export function rulesProblems(raw: unknown): string[] {
  const r = rulesSchema.safeParse(raw);
  return r.success ? [] : r.error.issues.map((i) => i.message);
}
// Custom and historical formats keep their own roster rules.
export const expandedRetentions = (r: DynastyRules, season: number) =>
  r.ipl && !r.format && season > 2028;
export const retentionLimit = (r: DynastyRules, season: number) =>
  expandedRetentions(r,season) ? 8 : r.retention.maxPlayers;
export const cappedLimit = (r: DynastyRules, season: number) =>
  expandedRetentions(r,season) ? 8 : 5;

export const isMegaSeason = (r: DynastyRules, season: number) =>
  season >= r.auctionCycle.firstMegaSeason && (season - r.auctionCycle.firstMegaSeason) % r.auctionCycle.megaEverySeasons === 0;
export function nextMegaAfter(r: DynastyRules, season: number): number {
  let y = season + 1;
  while (!isMegaSeason(r, y)) y++;
  return y;
}
export const capFor = (r: DynastyRules, season: number) => r.purse.capLakh2028 + (season - (r.format?.start??2028)) * r.purse.growthPerSeasonLakh
  + 250 * (r.amendments?.filter(c=>c.kind==='purse' && c.season<=season && (!c.vote || c.vote.yes>c.vote.total/2)).length ?? 0);
export const isBowler = (role: Role) => role === 'AR' || role === 'PACE' || role === 'SPIN';
