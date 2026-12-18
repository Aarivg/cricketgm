import { createAuction, pause, toPublic, upgradeAuctionState } from '../../shared/engine.ts';
import { AuctionRunner } from '../../shared/runner.ts';
import { DATASET, RULES, TEAMS } from '../../shared/data.ts';
import type { AuctionState, PaceId, TeamId } from '../../shared/types.ts';
import type { GameView, Notice } from './game.ts';
import { randomId, store } from './util.ts';

const KEY = 'paddleup.solo';
interface Save { me: TeamId; state: AuctionState }

export function savedSolo(): Save | null {
  try {
    const s = JSON.parse(store.get('local', KEY) ?? 'null') as Save | null;
    if (!s || !TEAMS.has(s.me) || s.state.datasetId !== DATASET.id || s.state.rulesVersion !== RULES.version) return null;
    return s.state.phase === 'complete' ? null : { me: s.me, state: upgradeAuctionState(s.state) };
  } catch { return null; }
}
export const clearSolo = () => store.set('local', KEY, null);

/** A solo auction running in this browser, on the same runner the server uses for rooms. */
export class SoloGame {
  private runner: AuctionRunner;
  private listeners = new Set<() => void>();
  private notice: Notice | null = null;
  private exit: (again: boolean) => void;
  readonly me: TeamId;
  view: GameView;

  constructor(me: TeamId, from: { state: AuctionState } | { pace: PaceId; breaks: boolean }, exit: (again: boolean) => void) {
    this.me = me;
    this.exit = exit;
    const now = Date.now();
    const state = 'state' in from ? from.state : createAuction({ seed: randomId(), now, ...from });
    this.runner = new AuctionRunner(state, {
      now: () => Date.now(),
      humans: () => [me],
      onChange: (s) => {
        // Saved with the clock stopped, so a reload comes back paused with the same time left.
        store.set('local', KEY, s.phase === 'complete' ? null : JSON.stringify({ me, state: pause(s, Date.now()) } satisfies Save));
        this.publish();
      },
    });
    this.view = this.build();
  }
  start(): void { this.runner.start(); }
  stop(): void { this.runner.stop(); }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getView = () => this.view;

  private publish(): void { this.view = this.build(); this.listeners.forEach((f) => f()); }
  private build(): GameView {
    const s = this.runner.state;
    return {
      mode: 'solo', auction: toPublic(s), me: this.me, owners: { [this.me]: 'You' }, away: [], isHost: true, hostName: 'You',
      clockOffset: 0, notice: this.notice, bidPending: false, online: true, resultDigest: null,
      bid: (amount) => {
        const lot = this.runner.state.lot;
        if (!lot) return;
        const o = this.runner.bid({ teamId: this.me, lotId: lot.id, amount, requestId: randomId() });
        this.notice = o.ok ? null : { id: Date.now(), text: o.message, tone: 'bad' };
        this.publish();
      },
      pass: () => { const lot = this.runner.state.lot; if (lot) this.runner.pass(this.me, lot.id); },
      resume: () => this.runner.resume(),
      togglePause: () => (this.runner.state.pausedRemaining === null ? this.runner.pause() : this.runner.unpause()),
      leave: () => { this.stop(); clearSolo(); this.exit(false); },
      playAgain: () => { this.stop(); clearSolo(); this.exit(true); },
    };
  }
}
