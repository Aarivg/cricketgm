/** Loads the supplied 2027 data and the separate game-only estimates, and turns them into opening players. */
import { z } from 'zod';
import raw from '../../data/ipl-2027-auction-data.json' with { type: 'json' };
import estimates from '../../data/dynasty-estimates-2027.v1.json' with { type: 'json' };
import type { LotEntry, Role, TeamId } from '../types.ts';
import { roll } from '../rng.ts';
import { profileFor } from './profile.ts';
import type { DPlayer } from './types.ts';

const money = z.number().int().nonnegative();
const sourcedRole = z.enum(['batter', 'bowler', 'all-rounder', 'wicketkeeper']);
const schema = z.object({
  metadata: z.object({ schemaVersion: z.string(), season: z.literal(2027), snapshot: z.string(), verifiedOn: z.string(), eligibleAuctionPlayerCount: z.number(), retainedPlayerCount: z.number() }),
  teams: z.array(z.object({
    id: z.string(), name: z.string(), totalPurseLakh: money, remainingPurseLakh: money, retentionDeductionLakh: money, otherPurseDebitLakh: money,
    retainedPlayers: z.array(z.object({ id: z.string(), name: z.string(), overseas: z.boolean(), salaryLakh: money, role: sourcedRole })),
  })).length(10),
  auctionPlayers: z.array(z.object({
    id: z.string(), name: z.string(), country: z.string(), overseas: z.boolean(), role: sourcedRole, basePriceLakh: money,
    listedOrder: z.number().nullable(), setNumber: z.number().nullable(), setCode: z.string().nullable(), capStatus: z.string().nullable(),
    availableAfterDate: z.string().optional(), acceleratedOnly: z.boolean().optional(),
  })),
});
export type SourceData = z.infer<typeof schema>;

export function sourceProblems(input: unknown): string[] {
  const p = schema.safeParse(input);
  if (!p.success) return p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  const d = p.data, out: string[] = [];
  const kept = d.teams.flatMap((t) => t.retainedPlayers);
  if (kept.length !== d.metadata.retainedPlayerCount) out.push(`Expected ${d.metadata.retainedPlayerCount} retained players, found ${kept.length}`);
  if (d.auctionPlayers.length !== d.metadata.eligibleAuctionPlayerCount) out.push(`Expected ${d.metadata.eligibleAuctionPlayerCount} auction players, found ${d.auctionPlayers.length}`);
  const ids = [...kept, ...d.auctionPlayers].map((x) => x.id);
  if (new Set(ids).size !== ids.length) out.push('Player ids are not unique');
  for (const t of d.teams) {
    const spent = t.retainedPlayers.reduce((s, x) => s + x.salaryLakh, 0);
    if (spent + t.remainingPurseLakh + t.retentionDeductionLakh + t.otherPurseDebitLakh !== t.totalPurseLakh) out.push(`${t.id}: purse does not add up`);
  }
  return out;
}
const problems = sourceProblems(raw);
if (problems.length) throw new Error(`Invalid 2027 data:\n- ${problems.join('\n- ')}`);

export const SOURCE: SourceData = raw as unknown as SourceData;
export const SOURCE_ID = `ipl-2027-auction-data@${SOURCE.metadata.schemaVersion}`;

type Estimate = { name: string; born: number; bat: number; bowl: number; style: 'pace' | 'spin' | null };
const ESTIMATES = estimates.players as Record<string, Estimate>;

/** 0 up to (not including) 1, fixed per player so the starting rating is the same in every dynasty. */
const fixed = (id: string, what: string) => roll(`opening|${id}|${what}`);

function gameRole(role: z.infer<typeof sourcedRole>, style: 'pace' | 'spin' | null): Role {
  if (role === 'batter') return 'BAT';
  if (role === 'wicketkeeper') return 'WK';
  if (role === 'all-rounder') return 'AR';
  return style === 'spin' ? 'SPIN' : 'PACE';
}

type SourcePlayer = { id: string; name: string; overseas: boolean; role: z.infer<typeof sourcedRole>; country?: string; basePriceLakh?: number; setCode?: string | null; availableAfterDate?: string };

function openingPlayer(p: SourcePlayer, origin: DPlayer['origin'], seed: string): DPlayer {
  const e = ESTIMATES[p.id];
  // The official set codes say pace (FA) or spin (SP). Elsewhere the style is a game estimate.
  const bySet = p.setCode?.includes('SP') ? 'spin' : p.setCode?.includes('FA') ? 'pace' : null;
  const bowls = p.role === 'bowler' || p.role === 'all-rounder';
  const style = bySet ?? e?.style ?? (bowls ? (fixed(p.id, 'style') < 0.6 ? 'pace' : 'spin') : null);
  let age: number, bat: number, bowl: number;
  if (e) { age = 2027 - e.born; bat = e.bat; bowl = e.bowl; }
  else {
    // Role-based start: reserve price sets the level, a fixed per-player roll adds a few points either way.
    const lift = Math.min(16, Math.max(0, ((p.basePriceLakh ?? 30) - 30) * 0.22));
    const main = Math.round(54 + lift + 9 * fixed(p.id, 'level'));
    age = 19 + Math.floor(fixed(p.id, 'age') * 10);
    const side = Math.round(8 + 20 * fixed(p.id, 'side'));
    if (p.role === 'bowler') { bowl = main; bat = side; }
    else if (p.role === 'all-rounder') { const tilt = Math.round(8 * fixed(p.id, 'tilt')) - 4; bat = main - 1 + tilt; bowl = main - 1 - tilt; }
    else { bat = main; bowl = 0; }
  }
  const best = Math.max(bat, bowl);
  const role = gameRole(p.role, style);
  return {
    profile: profileFor({ id: p.id, age, bat, bowl }, seed),
    id: p.id, name: p.name, international: [], role, overseas: p.overseas, country: p.country ?? (p.overseas ? null : 'India'), sourcedRole: p.role,
    origin, ratingBasis: e ? 'game-estimate' : 'role-based', joined: 2027,
    age, bat, bowl, bowlStyle: style, potential: Math.min(95, Math.max(best, best + Math.round((27 - age) * (0.8 + 1.8 * fixed(p.id, 'potential')) * (1 - Math.max(0, best - 60) / 45)))), form: 0,
    basePrice: p.basePriceLakh ?? 30, availableAfter: p.availableAfterDate ?? null,
    contract: null, retired: null, unsigned: 0, injury: null, ratings: [], progress: [], seasons: [],
  };
}

export function openingPlayers(seed = '2027'): DPlayer[] {
  return [
    ...SOURCE.teams.flatMap((t) => t.retainedPlayers.map((p): DPlayer => ({
      ...openingPlayer(p, 'retained-2027', seed),
      contract: { teamId: t.id, salary: p.salaryLakh, since: 2027, until: 2027, via: 'opening' },
    }))),
    ...SOURCE.auctionPlayers.map((p) => openingPlayer(p, p.listedOrder === null ? 'late-2027' : 'pool-2027', seed)),
  ];
}

const SET_NAMES: Record<string, string> = { BA: 'Batters', AL: 'All-rounders', WK: 'Wicketkeepers', FA: 'Fast bowlers', SP: 'Spinners' };
function setLabel(code: string): string {
  const m = /^(U?)([A-Z]{2})(\d+)$/.exec(code);
  if (!m) return code;
  const name = SET_NAMES[m[2]!] ?? m[2]!;
  return `${m[1] ? `Uncapped ${name.toLowerCase()}` : name} ${m[3]}`;
}

/** League set order. Late entries without a set go in their own set; accelerated-only players go last. */
export function openingOrder(): { order: LotEntry[]; setNames: Record<string, string> } {
  const key = (p: SourceData['auctionPlayers'][number]) => [p.acceleratedOnly ? 1001 : p.setNumber ?? 1000, p.listedOrder ?? 9999] as const;
  const list = SOURCE.auctionPlayers.map((p, i) => ({ p, i, k: key(p) })).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i);
  const setNames: Record<string, string> = {};
  const order = list.map(({ p }) => {
    const setId = p.acceleratedOnly ? 'ACC' : p.setCode ?? 'LATE';
    setNames[setId] = setId === 'ACC' ? 'Accelerated round' : setId === 'LATE' ? 'Late entries' : setLabel(setId);
    return { playerId: p.id, setId, basePrice: p.basePriceLakh, overseas: p.overseas };
  });
  return { order, setNames };
}
export const openingPurse = (id: TeamId) => SOURCE.teams.find((t) => t.id === id)!.remainingPurseLakh;
