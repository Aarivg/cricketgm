/**
 * The auction rules as pure functions: (state, input, now) -> new state.
 * Solo games and multiplayer rooms both run on this file. It never reads a clock or does I/O.
 */
import { DATASET, RULES, TEAM_IDS, player, team } from './data.ts'; // only for the standalone game's default setup
import { formatCr, isMoney, nextBidAmount } from './money.ts';
import type {
  AuctionState, BidOutcome, Lot, LotEntry, LotResult, PaceId, RejectCode, SquadLimits, TeamId, TeamState,
} from './types.ts';

export interface PaceTiming {
  openMs: number; extendWindowMs: number; extendToMs: number; settleMs: number; aiMinMs: number; aiMaxMs: number;
}
export const timing = (s: Pick<AuctionState, 'pace' | 'lot'>): PaceTiming =>
  s.lot?.fast ? RULES.fastForward : RULES.paces[s.pace];

const MAX_PROCESSED = 400;

/** Everything an auction needs to know about the world. Dynasty builds its own; the standalone game uses the dataset. */
export interface AuctionSetup {
  datasetId: string;
  limits: SquadLimits;
  order: LotEntry[];
  teams: { id: TeamId; purse: number; squadCount: number; overseasCount: number }[];
  /** Who may come back in the accelerated round if unsold, best first. `limits.maxRecall` caps how many do. */
  recall?: string[];
  rights?: AuctionState['rights'];
}
/** Set id of players called back after going unsold. */
export const RECALL_SET = 'RECALL';

export function standaloneSetup(): AuctionSetup {
  return {
    datasetId: DATASET.id,
    limits: { maxSquad: RULES.maxSquad, maxOverseas: RULES.maxOverseas, minSquad: 0, minFillCost: 0 },
    order: DATASET.sets.flatMap((s) => s.playerIds.map((playerId) => {
      const p = player(playerId);
      return { playerId, setId: s.id, basePrice: p.basePrice!, overseas: p.overseas };
    })),
    teams: TEAM_IDS.map((id) => {
      const t = team(id);
      return { id, purse: t.purse, squadCount: t.retained.length, overseasCount: t.retained.filter((r) => player(r.playerId).overseas).length };
    }),
  };
}

export function createAuction(
  opts: { seed: string; pace: PaceId; breaks: boolean; now: number }, setup: AuctionSetup = standaloneSetup(),
): AuctionState {
  const teams: Record<TeamId, TeamState> = {};
  for (const t of setup.teams) teams[t.id] = { ...t, bought: [] };
  const base: AuctionState = {
    version: 1, datasetId: setup.datasetId, rulesVersion: RULES.version, seed: opts.seed,
    pace: opts.pace, breaks: opts.breaks, phase: 'live', pausedRemaining: null,
    limits: setup.limits, order: setup.order,
    lot: null, teams, history: [], processed: {},
    ...(setup.rights ? { rights: setup.rights } : {}),
    ...(setup.recall ? { recall: setup.recall } : {}),
  };
  return setup.order.length ? { ...base, lot: openLot(base, 0, opts.now) } : { ...base, phase: 'complete' };
}

function openLot(s: AuctionState, index: number, now: number): Lot {
  const entry = s.order[index]!;
  return {
    ...entry, id: `L${index + 1}`, index, status: 'open',
    openedAt: now, deadline: now + RULES.paces[s.pace].openMs, bids: [], passes: [], extensions: 0, fast: false,
  };
}

const bump = (s: AuctionState, patch: Partial<AuctionState>): AuctionState => ({ ...s, ...patch, version: s.version + 1 });

export const leadingBid = (lot: Lot) => lot.bids[lot.bids.length - 1] ?? null;
export function nextBid(lot: Lot): number {
  return nextBidAmount(leadingBid(lot)?.amount ?? null, lot.basePrice, RULES.bidIncrements);
}

const no = (code: RejectCode, message: string): Extract<BidOutcome, { ok: false }> => ({ ok: false, code, message });

/** Why this team can't make the next bid on the open lot, or null if it can. Clock is not considered. */
export function teamBlock(s: AuctionState, teamId: TeamId, amount?: number): Extract<BidOutcome, { ok: false }> | null {
  const t = s.teams[teamId];
  if (!t) return no('UNKNOWN_TEAM', 'That franchise is not in this auction.');
  const lot = s.lot;
  if (!lot) return no('NOT_LIVE', 'No player is up for auction right now.');
  const { maxSquad, maxOverseas } = s.limits;
  if (t.squadCount >= maxSquad) return no('SQUAD_FULL', `Your squad is full at ${maxSquad} players.`);
  if (lot.overseas && t.overseasCount >= maxOverseas) {
    return no('OVERSEAS_FULL', `You already have ${maxOverseas} overseas players, the maximum.`);
  }
  const need = amount ?? nextBid(lot);
  if (need > t.purse) return no('OVER_PURSE', `${formatCr(need)} is more than your remaining ${formatCr(t.purse)}.`);
  const reserve = reserveAfterBuying(s.limits, t.squadCount);
  if (t.purse - need < reserve) {
    return no('RESERVE', `That would leave ${formatCr(t.purse - need)}. You need ${formatCr(reserve)} to fill the minimum squad of ${s.limits.minSquad}.`);
  }
  return null;
}

/** Money a team must still hold after adding one more player, to afford the rest of a minimum squad. */
export const reserveAfterBuying = (l: SquadLimits, squadCount: number) => Math.max(0, l.minSquad - squadCount - 1) * l.minFillCost;

export interface BidInput { teamId: TeamId; lotId: string; amount: number; requestId: string }

/** Validates and applies one bid. Rejections leave the auction untouched apart from remembering the request. */
export function placeBid(s: AuctionState, b: BidInput, now: number): { state: AuctionState; outcome: BidOutcome; duplicate: boolean } {
  const key = `${b.teamId}:${b.requestId}`;
  const seen = s.processed[key];
  if (seen) return { state: s, outcome: seen, duplicate: true };
  const outcome = checkBid(s, b, now);
  const processed = remember(s.processed, key, outcome);
  if (!outcome.ok) return { state: { ...s, processed }, outcome, duplicate: false };

  const t = timing(s);
  const lot = s.lot!;
  // Anti-sniping: a valid bid near the end pushes the close back. It never shortens the clock.
  const extend = lot.deadline - now < t.extendWindowMs;
  const next: Lot = {
    ...lot,
    bids: [...lot.bids, { teamId: b.teamId, amount: b.amount, at: now }],
    passes: lot.passes.filter((id) => id !== b.teamId),
    deadline: extend ? Math.max(lot.deadline, now + t.extendToMs) : lot.deadline,
    extensions: lot.extensions + (extend ? 1 : 0),
  };
  return { state: bump(s, { lot: next, processed }), outcome, duplicate: false };
}

function checkBid(s: AuctionState, b: BidInput, now: number): BidOutcome {
  const lot = s.lot;
  if (lot && b.lotId !== lot.id) return no('OLD_LOT', 'That bid was for an earlier player. Bidding has moved on.');
  if (s.rtm || s.phase !== 'live' || !lot) return no('NOT_LIVE', 'The auction is not taking bids right now.');
  if (s.pausedRemaining !== null) return no('PAUSED', 'The auction is paused.');
  if (lot.status !== 'open' || now >= lot.deadline) return no('LOT_CLOSED', 'Too late: bidding on this player has closed.');
  if (!isMoney(b.amount)) return no('BAD_AMOUNT', 'Bids must be a whole number of lakhs.');
  const lead = leadingBid(lot);
  if (lead?.teamId === b.teamId) return no('ALREADY_LEADING', 'You already have the highest bid.');
  const want = nextBid(lot);
  if (b.amount < want) {
    return no('BELOW_INCREMENT', lead
      ? `${formatCr(b.amount)} is too low. The next valid bid is ${formatCr(want)}.`
      : `Bidding starts at ${formatCr(want)}.`);
  }
  if (b.amount > want) return no('NOT_NEXT_BID', `Bids go up one step at a time. The next valid bid is ${formatCr(want)}.`);
  return teamBlock(s, b.teamId, b.amount) ?? { ok: true, amount: b.amount };
}

function remember(map: Record<string, BidOutcome>, key: string, value: BidOutcome): Record<string, BidOutcome> {
  const entries = Object.entries(map);
  const kept = entries.length >= MAX_PROCESSED ? Object.fromEntries(entries.slice(entries.length - MAX_PROCESSED + 1)) : { ...map };
  kept[key] = value;
  return kept;
}

/** A team sits out the current lot. Bidding again undoes it. */
export function pass(s: AuctionState, teamId: TeamId, lotId: string): AuctionState {
  const lot = s.lot;
  if (s.phase !== 'live' || !lot || lot.id !== lotId || lot.status !== 'open' || !s.teams[teamId]) return s;
  if (lot.passes.includes(teamId) || leadingBid(lot)?.teamId === teamId) return s;
  return bump(s, { lot: { ...lot, passes: [...lot.passes, teamId] } });
}

/** Speeds up the open lot when none of `humans` can or wants to bid, and restores normal pace if that changes. */
export function updatePaceForHumans(s: AuctionState, humans: readonly TeamId[], now: number): AuctionState {
  const lot = s.lot;
  if (s.phase !== 'live' || !lot || lot.status !== 'open' || s.pausedRemaining !== null) return s;
  const lead = leadingBid(lot)?.teamId;
  const fast = humans.every((id) => id !== lead && (lot.passes.includes(id) || teamBlock(s, id) !== null));
  if (fast === lot.fast) return s;
  const deadline = fast
    ? Math.min(lot.deadline, now + RULES.fastForward.openMs)
    : Math.max(lot.deadline, now + RULES.paces[s.pace].extendToMs);
  return bump(s, { lot: { ...lot, fast, deadline } });
}

/** Cuts the opening clock on a lot with no bids and no takers. Done once per lot; a bid extends the clock as usual. */
export function quieten(s: AuctionState, now: number): AuctionState {
  const lot = s.lot;
  if (s.phase !== 'live' || !lot || lot.status !== 'open' || lot.bids.length || lot.fast || lot.quiet || s.pausedRemaining !== null) return s;
  return bump(s, { lot: { ...lot, quiet: true, deadline: Math.min(lot.deadline, now + RULES.paces[s.pace].quietMs) } });
}

/** Closes the lot once its deadline has passed. Calling it early or twice changes nothing. */
export function canMatch(s: AuctionState, playerId: string) {
  const right = s.rights?.options[playerId];
  if (!right || !s.rights!.cards[right.teamId]) return false;
  return right.quota === undefined || s.history.filter(h => h.matched && h.teamId === right.teamId &&
    s.rights!.options[h.playerId]?.capped === right.capped).length < right.quota;
}

type Ceiling = (s: AuctionState, id: TeamId) => number;
function raiseFinal(s: AuctionState, now: number, amount: number) {
  const lot = s.lot!, bid = leadingBid(lot)!;
  if (amount <= bid.amount || !isMoney(amount) || teamBlock(s,bid.teamId,amount)) return s;
  return bump(s,{lot:{ ...lot, bids:[...lot.bids,{...bid,at:now,amount}] }});
}
function aiRaise(s: AuctionState, now: number, ceiling?: Ceiling) {
  const win = leadingBid(s.lot!)!;
  const amount = Math.min(ceiling?.(s,win.teamId) ?? win.amount, Math.ceil(win.amount*1.18));
  return raiseFinal(s,now,Math.floor(amount));
}

export function answerMatch(s: AuctionState, now: number, answer: boolean | number, ceiling?: Ceiling) {
  if (!s.rtm || !s.lot || !s.rights) return s;
  const option = s.rights.options[s.lot.playerId]!;
  const ready = { ...s, pausedRemaining:null, rtm:undefined };
  if (s.rtm === 'raise') {
    const raised = typeof answer === 'number' ? raiseFinal(ready,now,answer) : ready;
    return completeSale(raised,now,leadingBid(raised.lot!)!.amount <= option.limit);
  }
  if (!answer) return completeSale(ready,now,false);
  if (s.rtm === 'offer') return bump(aiRaise(ready,now,ceiling),{rtm:'confirm'});
  if (teamBlock(ready,option.teamId,leadingBid(s.lot)!.amount)) return s;
  return completeSale(ready,now,true);
}

export function settle(s: AuctionState, now: number, humans: readonly TeamId[] = [], ceiling?: Ceiling): AuctionState {
  if (s.rtm) return s;
  const lot = s.lot;
  if (s.phase !== 'live' || !lot || lot.status !== 'open' || s.pausedRemaining !== null || now < lot.deadline) return s;
  const win = leadingBid(lot), option = s.rights?.options[lot.playerId];
  if (!option || !win || win.teamId === option.teamId || !canMatch(s,lot.playerId) || teamBlock(s,option.teamId,win.amount)) return completeSale(s,now,false);
  if (humans.includes(option.teamId)) return bump(s,{rtm:'offer'});
  if (option.limit < win.amount) return completeSale(s,now,false);
  if (humans.includes(win.teamId)) return bump(s,{rtm:'raise'});
  const raised = aiRaise(s,now,ceiling);
  return completeSale(raised,now,leadingBid(raised.lot!)!.amount <= option.limit);
}

function completeSale(s: AuctionState, now: number, matched: boolean) {
  const lot = s.lot!;
  let win = leadingBid(lot);
  const option = s.rights?.options[lot.playerId];
  const cards = option ? s.rights!.cards[option.teamId] ?? 0 : 0;
  if (matched && option && win && s.rights) {
    win = { ...win, teamId: option.teamId, at: now };
    s = { ...s, rights: { ...s.rights, cards: { ...s.rights.cards, [option.teamId]: cards - 1 } } };
  }
  const bids = matched && win ? [...lot.bids, win] : lot.bids;
  const result: LotResult = {
    ...(matched ? { matched: true } : {}),
    lotIndex: lot.index, playerId: lot.playerId, setId: lot.setId, status: win ? 'sold' : 'unsold',
    teamId: win?.teamId ?? null, price: win?.amount ?? null, bidCount: bids.length,
  };
  let teams = s.teams;
  if (win) {
    const t = teams[win.teamId]!;
    teams = {
      ...teams,
      [t.id]: {
        ...t, purse: t.purse - win.amount, bought: [...t.bought, { playerId: lot.playerId, price: win.amount }],
        squadCount: t.squadCount + 1, overseasCount: t.overseasCount + (lot.overseas ? 1 : 0),
      },
    };
  }
  return bump(s, {
    teams, history: [...s.history, result],
    lot: { ...lot, bids, status: result.status, deadline: now + (lot.quiet && !win ? RULES.fastForward : timing(s)).settleMs },
  });
}

/** When the list runs out, the best unsold players are called once more. Returns the auction unchanged if there are none. */
function callBack(s: AuctionState): AuctionState {
  if (!s.recall?.length) return s;
  const unsold = new Set(s.history.filter((h) => h.status === 'unsold').map((h) => h.playerId));
  const facts = new Map(s.order.map((o) => [o.playerId, o]));
  // Only players some team could still sign: a place, an overseas place if needed, and the base price.
  const open = Object.values(s.teams).filter((t) => t.squadCount < s.limits.maxSquad);
  const signable = (o: LotEntry) => open.some((t) => (!o.overseas || t.overseasCount < s.limits.maxOverseas) && t.purse - reserveAfterBuying(s.limits, t.squadCount) >= o.basePrice);
  // Each player called back is matched to a team that could sign him: a place, an overseas place if needed, and his base price
  // on top of the money it must keep for a legal squad. Nobody is called for a place someone else has already been matched to.
  const room = open.map((t) => ({ id: t.id, places: s.limits.maxSquad - t.squadCount, overseas: s.limits.maxOverseas - t.overseasCount, money: t.purse, squad: t.squadCount }));
  const again: string[] = [];
  for (const id of s.recall) {
    const o = facts.get(id);
    if (again.length >= (s.limits.maxRecall ?? s.recall.length)) break;
    if (!o || !unsold.has(id) || !signable(o)) continue;
    const team = room.filter((t) => t.places > 0 && (!o.overseas || t.overseas > 0) && t.money - reserveAfterBuying(s.limits, t.squad) >= o.basePrice)
      .sort((a, b) => b.money - a.money || (a.id < b.id ? -1 : 1))[0];
    if (!team) continue;
    again.push(id); team.places--; team.squad++; team.money -= o.basePrice; if (o.overseas) team.overseas--;
  }
  return { ...s, recall: [], order: [...s.order, ...again.map((id) => ({ ...facts.get(id)!, setId: RECALL_SET }))] };
}

/** After the sold/unsold moment: next lot, a set break, or the end. */
export function advance(s: AuctionState, now: number): AuctionState {
  const lot = s.lot;
  if (s.phase !== 'live' || !lot || lot.status === 'open' || s.pausedRemaining !== null || now < lot.deadline) return s;
  if (!s.order[lot.index + 1]) s = callBack(s);
  const next = s.order[lot.index + 1];
  const allFull = Object.values(s.teams).every((t) => t.squadCount >= s.limits.maxSquad);
  if (!next || allFull) return bump(s, { phase: 'complete', lot: null });
  if (s.breaks && next.setId !== lot.setId) return bump(s, { phase: 'break' });
  return bump(s, { lot: openLot(s, lot.index + 1, now) });
}

export function resumeFromBreak(s: AuctionState, now: number): AuctionState {
  if (s.phase !== 'break' || !s.lot) return s;
  return bump(s, { phase: 'live', lot: openLot(s, s.lot.index + 1, now) });
}

/** Stops the clock, keeping the time left. */
export function pause(s: AuctionState, now: number): AuctionState {
  if (s.phase !== 'live' || !s.lot || s.pausedRemaining !== null) return s;
  return bump(s, { pausedRemaining: Math.max(0, s.lot.deadline - now) });
}
export function unpause(s: AuctionState, now: number): AuctionState {
  if (s.pausedRemaining === null || !s.lot) return s;
  return bump(s, { pausedRemaining: null, lot: { ...s.lot, deadline: now + s.pausedRemaining } });
}

/** What clients may see: no AI seed (it would reveal every AI limit) and no request log. */
export type PublicAuction = Omit<AuctionState, 'seed' | 'processed'>;
export function toPublic(s: AuctionState): PublicAuction {
  const { seed: _seed, processed: _processed, ...rest } = s;
  return rest;
}

/** Adds the fields that games saved before lots carried their own facts are missing. Standalone data only. */
export function upgradeAuctionState(s: AuctionState): AuctionState {
  if (s.limits) return s;
  const setup = standaloneSetup();
  const facts = new Map(setup.order.map((o) => [o.playerId, o]));
  return { ...s, limits: setup.limits, order: setup.order, lot: s.lot && { ...s.lot, ...facts.get(s.lot.playerId)! } };
}

export function rosterOf(t: TeamState): { playerId: string; price: number; retained: boolean }[] {
  return [
    ...team(t.id).retained.map((r) => ({ playerId: r.playerId, price: r.salary, retained: true })),
    ...t.bought.map((b) => ({ ...b, retained: false })),
  ];
}
