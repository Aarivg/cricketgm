export type TeamId = string;
export type Role = 'BAT' | 'WK' | 'AR' | 'PACE' | 'SPIN';
export const ROLES: Role[] = ['BAT', 'WK', 'AR', 'PACE', 'SPIN'];
export const ROLE_LABEL: Record<Role, string> = {
  BAT: 'Batter', WK: 'Wicketkeeper', AR: 'All-rounder', PACE: 'Pace bowler', SPIN: 'Spin bowler',
};
export const ROLE_PLURAL: Record<Role, string> = {
  BAT: 'Batters', WK: 'Wicketkeepers', AR: 'All-rounders', PACE: 'Pace bowlers', SPIN: 'Spin bowlers',
};
export type PaceId = 'relaxed' | 'standard' | 'quick';

export interface Player {
  id: string;
  name: string;
  role: Role;
  country: string;
  overseas: boolean;
  capped: boolean;
  /** 1-99 simulator rating. Drives AI valuations and scoring. */
  rating: number;
  style: string;
  /** Lakhs. Only auction-pool players have one. */
  basePrice: number | null;
}

export interface TeamData {
  id: TeamId;
  name: string;
  color: string;
  /** Text colour with enough contrast on `color`. */
  ink: string;
  /** Lakhs left after retentions. Stored on its own: never derived from the total purse. */
  purse: number;
  retained: { playerId: string; salary: number }[];
  /** How its AI owner likes to buy, in two words. */
  style: string;
}

export interface AuctionSet { id: string; name: string; playerIds: string[] }

export interface Dataset {
  id: string;
  season: string;
  official: boolean;
  label: string;
  source: string;
  sourceUrl: string | null;
  asOf: string;
  notice: string;
  teams: TeamData[];
  players: Player[];
  sets: AuctionSet[];
}

export interface Bid { teamId: TeamId; amount: number; at: number }
export interface MatchRights {
  cards: Record<TeamId, number>;
  options: Record<string, { teamId: TeamId; limit: number; capped?: boolean; quota?: number }>;
}
export interface LotResult {
  matched?: boolean;
  lotIndex: number; playerId: string; setId: string;
  status: 'sold' | 'unsold'; teamId: TeamId | null; price: number | null; bidCount: number;
}
/** One entry in the running order. Carries the facts the rules need, so the engine never looks players up. */
export interface LotEntry { recallRating?: number; playerId: string; setId: string; basePrice: number; overseas: boolean }
export interface SquadLimits {
  maxSquad: number; maxOverseas: number;
  /** Smallest legal squad. A bid must leave `minFillCost` for every place still needed to reach it. 0 turns this off. */
  minSquad: number; minFillCost: number;
  /** Most players called back in the accelerated round. */
  maxRecall?: number;
}
export interface Lot extends LotEntry {
  id: string; index: number;
  status: 'open' | 'sold' | 'unsold';
  openedAt: number;
  /** Epoch ms. Open lot: bidding closes. Settled lot: next lot opens. */
  deadline: number;
  bids: Bid[];
  passes: TeamId[];
  extensions: number;
  /** True once nobody human is still interested: the lot plays out at fast-forward pace. */
  fast: boolean;
  /** Nobody in the room wants this player at the base price, so the opening clock was cut short. A bid restores it. */
  quiet?: boolean;
}
export interface TeamState {
  id: TeamId; purse: number;
  bought: { playerId: string; price: number }[];
  squadCount: number; overseasCount: number;
}
export interface AuctionState {
  rtm?: 'offer' | 'raise' | 'confirm';
  version: number;
  datasetId: string;
  rulesVersion: string;
  seed: string;
  pace: PaceId;
  breaks: boolean;
  phase: 'live' | 'break' | 'complete';
  /** When set, the clock is stopped with this many ms left on the current deadline. */
  pausedRemaining: number | null;
  limits: SquadLimits;
  order: LotEntry[];
  lot: Lot | null;
  teams: Record<TeamId, TeamState>;
  history: LotResult[];
  /** Players who get a second call at the end if they went unsold, best first. Empty once they have been called back. */
  recall?: string[];
  rights?: MatchRights;
  /** requestId -> outcome, so a repeated request is answered but never re-applied. */
  processed: Record<string, BidOutcome>;
}

export type RejectCode =
  | 'LOT_CLOSED' | 'OLD_LOT' | 'NOT_LIVE' | 'PAUSED' | 'BAD_AMOUNT' | 'BELOW_INCREMENT' | 'NOT_NEXT_BID'
  | 'OVER_PURSE' | 'RESERVE' | 'SQUAD_FULL' | 'OVERSEAS_FULL' | 'ALREADY_LEADING' | 'UNKNOWN_TEAM';
export type BidOutcome = { ok: true; amount: number } | { ok: false; code: RejectCode; message: string };
