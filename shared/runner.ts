/**
 * Drives one auction in real time: closes lots, advances, and plays the AI teams.
 * The browser runs one for solo games; the server runs one per room.
 */
import { chooseAiMove, type LimitFn } from './ai.ts';
import { quickOwners } from './quick.ts';
import {
  advance, answerMatch, pass, pause, placeBid, quieten, resumeFromBreak, settle, unpause, updatePaceForHumans, type BidInput,
} from './engine.ts';
import type { AuctionState, BidOutcome, TeamId } from './types.ts';

export interface RunnerHooks {
  now(): number;
  /** Teams no AI may bid for. */
  humans(): TeamId[];
  /** Human teams that are present, i.e. worth waiting for. Defaults to all humans. */
  present?(): TeamId[];
  onChange(state: AuctionState): void;
  /** What an AI team would pay. Defaults to the single auction's owners. */
  limitOf?: LimitFn;
  /** May this lot be hurried along if no AI team wants it? Leave out to always give every lot its full clock. */
  mayHurry?(state: AuctionState): boolean;
}

/**
 * Runs the auction with no waiting, through the same bid, settle and advance rules as live play.
 * Stops before a lot that `stop` accepts. The clock in the result restarts from `now`.
 */
export function playInstantly(
  s: AuctionState, aiTeams: readonly TeamId[], stop: (s: AuctionState) => boolean, now: number, limitOf: LimitFn = quickOwners(),
): AuctionState {
  if (s.rtm) return s;
  let t = now;
  s = unpause(s, t);
  const first = s.lot?.id, processed = s.processed;
  while (s.phase !== 'complete') {
    if (s.phase === 'break') { s = resumeFromBreak(s, t); continue; }
    const lot = s.lot!;
    if (lot.id !== first && lot.status === 'open' && !lot.bids.length && stop(s)) break;
    const move = lot.status === 'open' ? chooseAiMove(s, aiTeams, limitOf) : null;
    // Nothing can repeat a request mid-skip, so the request log is set aside and put back untouched.
    if (move) { s = placeBid({ ...s, processed: {} }, move, Math.min(t, lot.deadline - 1)).state; continue; }
    t = Math.max(t, lot.deadline);
    s = lot.status === 'open' ? settle(s, t, [], limitOf) : advance(s, t);
  }
  // Hand the waiting lot a full, fresh clock.
  if (s.lot?.status === 'open') s = { ...s, lot: { ...s.lot, openedAt: now, deadline: now + (s.lot.deadline - s.lot.openedAt) } };
  return { ...s, processed, version: s.version + 1 };
}

export class AuctionRunner {
  state: AuctionState;
  private hooks: RunnerHooks;
  private limitOf: LimitFn;
  private clock: ReturnType<typeof setTimeout> | undefined;
  private aiTimer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(state: AuctionState, hooks: RunnerHooks) {
    this.state = state;
    this.hooks = hooks;
    this.limitOf = hooks.limitOf ?? quickOwners(() => hooks.humans());
  }

  start(): void { this.commit(this.state, true); }
  stop(): void { this.stopped = true; this.clear(); }

  bid(input: BidInput): BidOutcome {
    const r = placeBid(this.state, input, this.hooks.now());
    this.commit(r.state);
    return r.outcome;
  }
  pass(teamId: TeamId, lotId: string): void { this.commit(pass(this.state, teamId, lotId)); }
  match(answer: boolean | number): void { this.commit(answerMatch(this.state,this.hooks.now(),answer,this.limitOf)); }
  resume(): void { this.commit(resumeFromBreak(this.state, this.hooks.now())); }
  pause(): void { this.commit(pause(this.state, this.hooks.now())); }
  unpause(): void { this.commit(unpause(this.state, this.hooks.now())); }
  /** Plays on instantly with AI teams only, until `stop` says so or the auction ends. */
  skip(aiTeams: readonly TeamId[], stop: (s: AuctionState) => boolean): void {
    this.commit(playInstantly(this.state, aiTeams, stop, this.hooks.now(), this.limitOf));
  }
  /** Call when the set of human or present teams changes. */
  refresh(): void { this.commit(this.state, true); }

  private clear(): void { clearTimeout(this.clock); clearTimeout(this.aiTimer); }

  private commit(next: AuctionState, force = false): void {
    if (this.stopped) return;
    const present = (this.hooks.present ?? this.hooks.humans)();
    let paced = updatePaceForHumans(next, present, this.hooks.now());
    if (paced.lot?.status === 'open' && !paced.lot.bids.length && !paced.lot.quiet && this.hooks.mayHurry?.(paced) && !this.nextAi(paced)) paced = quieten(paced, this.hooks.now());
    const changed = paced.version !== this.state.version;
    this.state = paced;
    if (!changed && !force) return;
    this.clear();
    this.schedule();
    this.hooks.onChange(this.state);
  }

  private nextAi(s: AuctionState) {
    const humans = new Set(this.hooks.humans());
    return chooseAiMove(s, Object.keys(s.teams).filter((id) => !humans.has(id)), this.limitOf);
  }

  private schedule(): void {
    const s = this.state;
    if (s.rtm || s.phase !== 'live' || !s.lot || s.pausedRemaining !== null) return;
    const open = s.lot.status === 'open';
    const wait = Math.max(0, s.lot.deadline - this.hooks.now());
    this.clock = setTimeout(() => {
      const now = Math.max(this.hooks.now(), s.lot!.deadline); // timers may fire a hair early
      this.commit(open ? settle(this.state, now, this.hooks.humans(), this.limitOf) : advance(this.state, now));
    }, wait);
    if (!open) return;
    const move = this.nextAi(s);
    if (!move) return;
    // An interested AI always gets its bid in before the hammer.
    const delay = Math.min(move.delayMs, Math.max(0, wait - 150));
    this.aiTimer = setTimeout(() => { this.bid(move); }, delay);
  }
}
