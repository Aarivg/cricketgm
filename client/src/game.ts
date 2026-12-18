import type { PublicAuction } from '../../shared/engine.ts';
import type { TeamId } from '../../shared/types.ts';

export interface Notice { id: number; text: string; tone: 'bad' | 'good' }

/** What the auction and results screens need. Solo games and rooms both provide it. */
export interface GameView {
  mode: 'solo' | 'room';
  auction: PublicAuction;
  me: TeamId | null;
  /** Display names for franchises run by people. */
  owners: Record<TeamId, string>;
  away: TeamId[];
  isHost: boolean;
  hostName: string;
  /** Add to Date.now() to get the clock the auction runs on. */
  clockOffset: number;
  notice: Notice | null;
  bidPending: boolean;
  online: boolean;
  resultDigest: string | null;
  /** Extras a dynasty auction adds. */
  dynasty?: { watch: ReadonlySet<string>; toggleWatch(id: string): void; /** `end` sits you out of everything left. `auto` has the AI bid for your franchise too. */
    skip(to: 'target' | 'set' | 'end' | 'auto'): void; targetsLeft: number; reason: string | null };
  bid(amount: number): void;
  pass(): void;
  resume(): void;
  togglePause?(): void;
  leave(): void;
  playAgain(): void;
}
