import { randomBytes, randomUUID } from 'node:crypto';
import { RULES, TEAMS } from '../shared/data.ts';
import { createAuction, toPublic } from '../shared/engine.ts';
import { AuctionRunner } from '../shared/runner.ts';
import { resultDigest } from '../shared/scoring.ts';
import type { ClientMessage, RoomSnapshot, ServerMessage } from '../shared/protocol.ts';
import type { PaceId, TeamId } from '../shared/types.ts';

export interface Connection { send(m: ServerMessage): void; close(code: number, reason: string): void }

interface Member {
  id: string; token: string; name: string; teamId: TeamId | null;
  conn: Connection | null; graceTimer?: ReturnType<typeof setTimeout>;
}
export interface RoomTimings { seatGraceMs: number; hostGraceMs: number }
export class RoomError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

const MAX_MEMBERS = 10;

/** One room. All state lives on the instance, so rooms cannot see or affect each other. */
export class Room {
  readonly code: string;
  private members: Member[] = []; // join order decides who becomes host next
  private hostId = '';
  /** The host's grace ran out while nobody else was here: the first person back takes over. */
  private hostVacant = false;
  private settings: { breaks: boolean; pace: PaceId } = { breaks: true, pace: 'standard' };
  private runner: AuctionRunner | null = null;
  private version = 1;
  private digest: string | null = null;
  private timings: RoomTimings;
  emptySince: number | null = Date.now();

  constructor(code: string, timings: RoomTimings = RULES.room) { this.code = code; this.timings = timings; }

  // ---- membership ----

  join(name: string, conn: Connection, teamId: TeamId | null = null): Member {
    if (this.members.length >= MAX_MEMBERS) throw new RoomError('ROOM_FULL', 'This room already has 10 people.');
    if (this.runner) throw new RoomError('ALREADY_STARTED', 'This auction has already started, so new players can’t join.');
    const taken = new Set(this.members.map((m) => m.name.toLowerCase()));
    let unique = name;
    for (let i = 2; taken.has(unique.toLowerCase()); i++) unique = `${name.slice(0, 15)} ${i}`;
    const m: Member = { id: randomUUID(), token: randomBytes(24).toString('base64url'), name: unique, teamId: null, conn };
    this.members.push(m);
    if (!this.hostId) this.hostId = m.id;
    if (teamId && TEAMS.has(teamId) && !this.members.some((o) => o.teamId === teamId)) m.teamId = teamId;
    this.emptySince = null;
    conn.send({ type: 'welcome', code: this.code, token: m.token, memberId: m.id });
    this.broadcast();
    return m;
  }

  /** Same token, same seat. A newer tab replaces the older one. */
  rejoin(token: string, conn: Connection): Member {
    const m = this.members.find((x) => x.token === token);
    if (!m) throw new RoomError('SEAT_GONE', 'Your seat in this room has been released.');
    clearTimeout(m.graceTimer);
    if (m.conn && m.conn !== conn) m.conn.close(4001, 'Opened in another tab');
    m.conn = conn;
    this.emptySince = null;
    conn.send({ type: 'welcome', code: this.code, token: m.token, memberId: m.id });
    this.presenceChanged();
    this.broadcast();
    return m;
  }

  disconnected(m: Member, conn: Connection): void {
    if (m.conn !== conn) return; // already replaced by a newer tab
    m.conn = null;
    if (!this.members.some((x) => x.conn)) this.emptySince = Date.now();
    this.armGrace(m);
    this.presenceChanged();
    this.broadcast();
  }

  private armGrace(m: Member): void {
    clearTimeout(m.graceTimer);
    if (m.id === this.hostId) {
      m.graceTimer = setTimeout(() => {
        if (m.conn) return;
        this.passHostFrom(m);
        this.broadcast();
        this.armSeatRelease(m, Math.max(0, this.timings.seatGraceMs - this.timings.hostGraceMs));
      }, this.timings.hostGraceMs);
    } else this.armSeatRelease(m, this.timings.seatGraceMs);
  }
  /** In the lobby an absent player's franchise is freed. Once bidding starts the seat is kept for them. */
  private armSeatRelease(m: Member, ms: number): void {
    m.graceTimer = setTimeout(() => { if (!m.conn && !this.runner) this.remove(m); }, ms);
  }

  leave(m: Member): void { this.remove(m); }

  private remove(m: Member): void {
    clearTimeout(m.graceTimer);
    if (!this.members.includes(m)) return;
    if (m.id === this.hostId) this.passHostFrom(m);
    this.members = this.members.filter((x) => x !== m);
    m.conn = null;
    if (!this.members.length) { this.hostId = ''; this.hostVacant = false; }
    if (!this.members.some((x) => x.conn)) this.emptySince ??= Date.now();
    this.presenceChanged(); // a leaver's franchise is now AI-run
    this.broadcast();
  }

  private passHostFrom(m: Member): void {
    const next = this.members.find((x) => x !== m && x.conn);
    if (next) this.hostId = next.id;
    this.hostVacant = !next;
  }

  private presenceChanged(): void {
    const here = this.members.find((m) => m.conn);
    if (this.hostVacant && here) { this.hostId = here.id; this.hostVacant = false; }
    const r = this.runner;
    if (!r) return;
    if (!this.members.some((m) => m.conn)) r.pause(); // nobody watching: hold the clock
    else { r.unpause(); r.refresh(); }
  }

  // ---- commands ----

  handle(m: Member, msg: ClientMessage): void {
    switch (msg.type) {
      case 'claim': return this.claim(m, msg.teamId);
      case 'settings':
        this.needHost(m); this.needLobby();
        this.settings = { breaks: msg.breaks, pace: msg.pace };
        return this.broadcast();
      case 'start': return this.start(m);
      case 'bid': {
        const r = this.needRunner();
        if (!m.teamId) throw new RoomError('NO_TEAM', 'You are watching without a franchise.');
        const o = r.bid({ teamId: m.teamId, lotId: msg.lotId, amount: msg.amount, requestId: msg.requestId });
        m.conn?.send({ type: 'bidResult', requestId: msg.requestId, ok: o.ok, code: o.ok ? 'OK' : o.code, message: o.ok ? '' : o.message });
        return;
      }
      case 'pass': if (m.teamId) this.needRunner().pass(m.teamId, msg.lotId); return;
      case 'resume': this.needHost(m); return this.needRunner().resume();
      case 'again':
        this.needHost(m);
        if (this.runner?.state.phase !== 'complete') throw new RoomError('NOT_FINISHED', 'Finish this auction first.');
        this.runner.stop(); this.runner = null; this.digest = null;
        for (const x of this.members.filter((y) => !y.conn)) this.remove(x);
        return this.broadcast();
      case 'sync': m.conn?.send({ type: 'room', room: this.snapshot() }); return;
      default: throw new RoomError('NOT_ALLOWED', 'You are already in a room.');
    }
  }

  /** Messages are handled one at a time, so the first claim to arrive wins. */
  private claim(m: Member, teamId: TeamId | null): void {
    this.needLobby();
    if (teamId !== null) {
      if (!TEAMS.has(teamId)) throw new RoomError('UNKNOWN_TEAM', 'That franchise does not exist.');
      const owner = this.members.find((x) => x.teamId === teamId);
      if (owner && owner !== m) throw new RoomError('TEAM_TAKEN', `${owner.name} already has ${teamId}. Pick another franchise.`);
    }
    m.teamId = teamId;
    this.broadcast();
  }

  private start(m: Member): void {
    this.needHost(m); this.needLobby();
    if (!m.teamId) throw new RoomError('NO_TEAM', 'Pick your franchise before starting.');
    const waiting = this.members.filter((x) => x.conn && !x.teamId).map((x) => x.name);
    if (waiting.length) throw new RoomError('WAITING', `Still choosing a franchise: ${waiting.join(', ')}.`);
    const state = createAuction({ seed: randomUUID(), now: Date.now(), ...this.settings });
    this.runner = new AuctionRunner(state, {
      now: () => Date.now(),
      humans: () => this.members.flatMap((x) => (x.teamId ? [x.teamId] : [])),
      present: () => this.members.flatMap((x) => (x.teamId && x.conn ? [x.teamId] : [])),
      onChange: (s) => {
        if (s.phase === 'complete' && !this.digest) this.digest = resultDigest(s);
        this.broadcast();
      },
    });
    this.runner.start();
  }

  private needHost(m: Member): void { if (m.id !== this.hostId) throw new RoomError('NOT_HOST', 'Only the host can do that.'); }
  private needLobby(): void { if (this.runner) throw new RoomError('ALREADY_STARTED', 'The auction has already started.'); }
  private needRunner(): AuctionRunner {
    if (!this.runner) throw new RoomError('NOT_STARTED', 'The auction has not started yet.');
    return this.runner;
  }

  // ---- output ----

  snapshot(): RoomSnapshot {
    const a = this.runner?.state ?? null;
    return {
      code: this.code, version: this.version, serverTime: Date.now(),
      phase: !a ? 'lobby' : a.phase === 'complete' ? 'results' : 'auction',
      members: this.members.map((m) => ({ id: m.id, name: m.name, teamId: m.teamId, connected: !!m.conn, isHost: m.id === this.hostId })),
      settings: this.settings, auction: a && toPublic(a), resultDigest: this.digest,
    };
  }
  private broadcast(): void {
    this.version++;
    const room = this.snapshot();
    for (const m of this.members) m.conn?.send({ type: 'room', room });
  }
  dispose(): void {
    this.runner?.stop();
    for (const m of this.members) { clearTimeout(m.graceTimer); m.conn?.close(4002, 'Room closed'); }
  }
}
