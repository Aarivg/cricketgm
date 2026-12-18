import type { ClientMessage, RoomSnapshot, ServerMessage } from '../../shared/protocol.ts';
import type { PaceId, TeamId } from '../../shared/types.ts';
import type { GameView, Notice } from './game.ts';
import { randomId, store } from './util.ts';

const seatKey = (code: string) => `paddleup.seat.${code}`;
interface Seat { token: string; name: string; teamId: TeamId | null }
export const thisTabSeat = (code: string) => readSeat('session', code);
export const lastSeat = (code: string) => readSeat('local', code);
function readSeat(area: 'local' | 'session', code: string): Seat | null {
  try { return JSON.parse(store.get(area, seatKey(code)) ?? 'null') as Seat | null; } catch { return null; }
}
export function forgetSeat(code: string): void { store.set('session', seatKey(code), null); store.set('local', seatKey(code), null); }

export type RoomStatus = 'connecting' | 'open' | 'reconnecting' | 'ended';
export interface RoomView {
  status: RoomStatus;
  /** Why the session ended, when it did. */
  ended: { code: string; message: string } | null;
  room: RoomSnapshot | null;
  memberId: string | null;
  notice: Notice | null;
  clockOffset: number;
  bidPending: boolean;
}
type Entry = Extract<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>;

const FATAL = new Set(['NO_ROOM', 'SEAT_GONE', 'ROOM_FULL', 'ALREADY_STARTED', 'BUSY', 'BAD_MESSAGE']);

/** One browser tab's connection to a room. Reconnects by itself and always redraws from full snapshots. */
export class RoomClient {
  view: RoomView = { status: 'connecting', ended: null, room: null, memberId: null, notice: null, clockOffset: 0, bidPending: false };
  private ws: WebSocket | null = null;
  private entry: Entry;
  private name: string;
  private listeners = new Set<() => void>();
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private pending: Extract<ClientMessage, { type: 'bid' }> | null = null;
  private fresh = true;
  private closed = false;
  private onCode: (code: string) => void;

  constructor(entry: Entry, name: string, onCode: (code: string) => void) {
    this.entry = entry;
    this.name = name;
    this.onCode = onCode;
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getView = () => this.view;

  private set(patch: Partial<RoomView>): void { this.view = { ...this.view, ...patch }; this.listeners.forEach((f) => f()); }

  private connect(): void {
    if (this.closed) return;
    const url = import.meta.env.VITE_WS_URL ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;
    this.fresh = true;
    ws.onopen = () => ws.send(JSON.stringify(this.entry));
    ws.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage);
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closed) return;
      if (e.code === 4001) return this.end('OTHER_TAB', 'This seat is now open in another tab.');
      if (e.code === 4002) return this.end('ROOM_CLOSED', 'The server closed this room.');
      this.set({ status: this.view.room ? 'reconnecting' : 'connecting' });
      this.retry = setTimeout(() => this.connect(), Math.min(5000, 300 * 2 ** this.tries++));
    };
  }
  private wake = () => {
    if (document.visibilityState !== 'visible' || this.closed) return;
    if (this.ws?.readyState === WebSocket.OPEN) this.send({ type: 'sync' });
    else if (this.ws?.readyState === WebSocket.CLOSED) { clearTimeout(this.retry); this.tries = 0; this.connect(); }
  };

  private receive(m: ServerMessage): void {
    switch (m.type) {
      case 'welcome':
        this.tries = 0;
        this.entry = { type: 'rejoin', code: m.code, token: m.token };
        this.set({ status: 'open', memberId: m.memberId });
        this.saveSeat(m.code, m.token, null);
        this.onCode(m.code);
        // Same request id, so the server applies it at most once even if the first copy arrived.
        if (this.pending) this.send(this.pending);
        return;
      case 'room': {
        const old = this.view.room;
        if (!this.fresh && old && m.room.version < old.version) return; // stale
        this.fresh = false;
        this.set({ room: m.room, clockOffset: m.room.serverTime - Date.now() });
        const me = m.room.members.find((x) => x.id === this.view.memberId);
        if (me && this.entry.type === 'rejoin') { this.name = me.name; this.saveSeat(m.room.code, this.entry.token, me.teamId); }
        return;
      }
      case 'bidResult':
        if (this.pending?.requestId !== m.requestId) return;
        this.pending = null;
        this.set({ bidPending: false, notice: m.ok ? null : { id: Date.now(), text: m.message, tone: 'bad' } });
        return;
      case 'error':
        if (!this.view.room && FATAL.has(m.code)) return this.end(m.code, m.message);
        if (this.entry.type === 'rejoin' && ['NO_ROOM', 'SEAT_GONE'].includes(m.code)) return this.end(m.code, m.message);
        this.pending = null;
        this.set({ bidPending: false, notice: { id: Date.now(), text: m.message, tone: 'bad' } });
    }
  }
  private saveSeat(code: string, token: string, teamId: TeamId | null): void {
    const seat = JSON.stringify({ token, name: this.name, teamId } satisfies Seat);
    store.set('session', seatKey(code), seat);
    store.set('local', seatKey(code), seat);
  }
  private end(code: string, message: string): void {
    if (this.entry.type === 'rejoin' && code !== 'OTHER_TAB') forgetSeat(this.entry.code);
    this.dispose();
    this.set({ status: 'ended', ended: { code, message } });
  }

  send(m: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      this.set({ notice: { id: Date.now(), text: 'You are offline. Reconnecting now.', tone: 'bad' } });
      return false;
    }
    this.ws.send(JSON.stringify(m));
    return true;
  }
  dispose(): void {
    this.closed = true;
    clearTimeout(this.retry);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    this.ws?.close();
  }

  claim = (teamId: TeamId | null) => this.send({ type: 'claim', teamId });
  settings = (breaks: boolean, pace: PaceId) => this.send({ type: 'settings', breaks, pace });
  startAuction = () => this.send({ type: 'start' });
  leave(): void {
    if (this.entry.type === 'rejoin') forgetSeat(this.entry.code);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'leave' }));
    this.dispose();
  }

  /** Shapes the current snapshot for the shared auction and results screens. */
  gameView(onLeave: () => void): GameView | null {
    const { room, memberId, notice, clockOffset, bidPending, status } = this.view;
    if (!room?.auction) return null;
    const me = room.members.find((m) => m.id === memberId);
    const host = room.members.find((m) => m.isHost);
    const seated = room.members.filter((m) => m.teamId);
    return {
      mode: 'room', auction: room.auction, me: me?.teamId ?? null, isHost: !!me?.isHost, hostName: host?.name ?? 'the host',
      owners: Object.fromEntries(seated.map((m) => [m.teamId!, m.id === memberId ? 'You' : m.name])),
      away: seated.filter((m) => !m.connected).map((m) => m.teamId!),
      clockOffset, notice, bidPending, online: status === 'open', resultDigest: room.resultDigest,
      bid: (amount) => {
        const lot = this.view.room?.auction?.lot;
        if (!lot || this.pending) return;
        const msg = { type: 'bid' as const, lotId: lot.id, amount, requestId: randomId() };
        if (this.send(msg)) { this.pending = msg; this.set({ bidPending: true }); }
      },
      pass: () => { const lot = this.view.room?.auction?.lot; if (lot) this.send({ type: 'pass', lotId: lot.id }); },
      resume: () => this.send({ type: 'resume' }),
      leave: () => { this.leave(); onLeave(); },
      playAgain: () => this.send({ type: 'again' }),
    };
  }
}
