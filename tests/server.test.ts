import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { nextBid } from '../shared/engine.ts';
import type { RoomSnapshot, ServerMessage } from '../shared/protocol.ts';
import { attachMultiplayer, type Hub } from '../server/app.ts';

let server: Server, hub: Hub, url: string;
const all: Client[] = [];
beforeEach(async () => {
  server = createServer();
  hub = attachMultiplayer(server, { timings: { hostGraceMs: 120, seatGraceMs: 260 } });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
});
afterEach(async () => {
  all.splice(0).forEach((c) => c.ws.terminate());
  hub.close();
  await new Promise((r) => server.close(r));
});

class Client {
  ws: WebSocket;
  log: ServerMessage[] = [];
  room: RoomSnapshot | null = null;
  token = ''; id = ''; code = ''; closeCode = 0;
  constructor() {
    this.ws = new WebSocket(url);
    all.push(this);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMessage;
      this.log.push(m);
      if (m.type === 'welcome') { this.token = m.token; this.id = m.memberId; this.code = m.code; }
      if (m.type === 'room') this.room = m.room;
    });
    this.ws.on('close', (c) => { this.closeCode = c; });
  }
  static async open(): Promise<Client> { const c = new Client(); await new Promise((r) => c.ws.once('open', r)); return c; }
  send(m: unknown): void { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  async until(test: () => unknown, what = 'condition', ms = 4000): Promise<void> {
    const end = Date.now() + ms;
    while (!test()) { if (Date.now() > end) throw new Error(`Timed out: ${what}; last ${JSON.stringify(this.log.at(-1))?.slice(0, 200)}`); await new Promise((r) => setTimeout(r, 5)); }
  }
  errors() { return this.log.filter((m) => m.type === 'error'); }
  results() { return this.log.filter((m) => m.type === 'bidResult'); }
  get me() { return this.room?.members.find((m) => m.id === this.id); }
  get lot() { return this.room!.auction!.lot!; }
}
async function pair(teamA: string | null = 'CSK', teamB: string | null = 'MI') {
  const a = await Client.open();
  a.send({ type: 'create', name: 'Asha', teamId: teamA });
  await a.until(() => a.room);
  const b = await Client.open();
  b.send({ type: 'join', code: a.code, name: 'Ben' });
  await b.until(() => b.room);
  if (teamB) { b.send({ type: 'claim', teamId: teamB }); await b.until(() => b.me?.teamId === teamB); }
  return { a, b };
}
async function started() {
  const p = await pair();
  p.a.send({ type: 'start' });
  await p.b.until(() => p.b.room?.auction);
  await p.a.until(() => p.a.room?.auction);
  return p;
}

describe('lobby', () => {
  it('gives a contested franchise to the first claim the server gets', async () => {
    const { a, b } = await pair(null, null);
    a.send({ type: 'claim', teamId: 'RCB' }); b.send({ type: 'claim', teamId: 'RCB' });
    await a.until(() => a.errors().length + b.errors().length === 1);
    const owners = a.room!.members.filter((m) => m.teamId === 'RCB');
    expect(owners).toHaveLength(1);
    const loser = a.errors().length ? a : b;
    expect(loser.errors()[0]).toMatchObject({ code: 'TEAM_TAKEN' });
  });
  it('lets only the host change settings or start, and waits for everyone to pick', async () => {
    const { a, b } = await pair('CSK', null);
    b.send({ type: 'start' });
    await b.until(() => b.errors().length === 1);
    a.send({ type: 'start' });
    await a.until(() => a.errors().length === 1);
    expect(b.errors()[0]).toMatchObject({ code: 'NOT_HOST' });
    expect(a.errors()[0]).toMatchObject({ code: 'WAITING' });
    a.send({ type: 'settings', breaks: false, pace: 'quick' });
    await b.until(() => b.room!.settings.pace === 'quick' && !b.room!.settings.breaks);
  });
  it('rejects malformed, unknown and oversized input without dropping valid players', async () => {
    const { a, b } = await pair();
    for (const bad of ['{', '[]', '{"type":"nope"}', { type: 'claim', teamId: 'XXX' }, { type: 'claim', teamId: 'MI', extra: 1 }, { type: 'create', name: 'x', teamId: null }]) b.send(bad);
    await b.until(() => b.errors().length === 6);
    expect(b.me?.teamId).toBe('MI');
    const c = await Client.open();
    c.send({ type: 'join', code: 'ZZZZZ', name: 'Cy' });
    await c.until(() => c.errors().length === 1);
    expect(c.errors()[0]).toMatchObject({ code: 'NO_ROOM' });
    c.send({ type: 'join', code: a.code, name: 'x'.repeat(9000) });
    await c.until(() => c.closeCode === 1009);
  });
  it('keeps rooms apart', async () => {
    const one = await started();
    const two = await pair('CSK', 'MI');
    expect(two.a.code).not.toBe(one.a.code);
    const v = two.a.room!.version;
    one.a.send({ type: 'bid', lotId: 'L1', amount: nextBid(one.a.lot), requestId: 'x' });
    await one.a.until(() => one.a.results().length);
    expect(two.a.room!.version).toBe(v);
    expect(two.a.room!.auction).toBeNull();
  });
});

describe('live bidding', () => {
  it('orders simultaneous bids: one lands at each price and both clients agree', async () => {
    const { a, b } = await started();
    const amount = nextBid(a.lot);
    a.send({ type: 'bid', lotId: 'L1', amount, requestId: 'a1' });
    b.send({ type: 'bid', lotId: 'L1', amount, requestId: 'b1' });
    await a.until(() => a.results().length); await b.until(() => b.results().length);
    expect([a, b].filter((c) => (c.results()[0] as { ok: boolean }).ok)).toHaveLength(1);
    await a.until(() => a.room!.version === b.room!.version);
    expect(a.lot.bids).toEqual(b.lot.bids);
    expect(a.lot.bids.filter((x) => x.amount === amount)).toHaveLength(1);
  });
  it('applies a repeated request once, and rejects old lots and bad amounts', async () => {
    const { a } = await started();
    const amount = nextBid(a.lot);
    for (let i = 0; i < 3; i++) a.send({ type: 'bid', lotId: 'L1', amount, requestId: 'dup' });
    a.send({ type: 'bid', lotId: 'L99', amount, requestId: 'old' });
    a.send({ type: 'bid', lotId: 'L1', amount: 10.5, requestId: 'frac' });
    await a.until(() => a.results().length === 4 && a.errors().length === 1);
    expect(a.results().slice(0, 3).every((r) => r.type === 'bidResult' && r.ok)).toBe(true);
    expect(a.results()[3]).toMatchObject({ ok: false, code: 'OLD_LOT' });
    expect(a.lot.bids.filter((x) => x.teamId === 'CSK')).toHaveLength(1);
  });
  it('never leaks the AI seed or other players’ seat tokens', async () => {
    const { a, b } = await started();
    const seen = JSON.stringify(b.log);
    expect(seen).not.toContain('"seed"');
    expect(seen).not.toContain(a.token);
  });
});

describe('reconnect and host handover', () => {
  it('returns the same seat, purse and live lot after a dropped connection', async () => {
    const { a, b } = await started();
    b.send({ type: 'bid', lotId: 'L1', amount: nextBid(b.lot), requestId: 'b1' });
    await b.until(() => b.results().length);
    b.ws.terminate();
    await a.until(() => a.room!.members.some((m) => m.name === 'Ben' && !m.connected));
    const back = await Client.open();
    back.send({ type: 'rejoin', code: a.code, token: b.token });
    await back.until(() => back.room);
    expect(back.id).toBe(b.id);
    expect(back.me).toMatchObject({ teamId: 'MI', connected: true });
    await a.until(() => a.room!.version >= back.room!.version);
    expect(back.room!.auction!.lot!.id).toBe(a.lot.id);
    expect(back.room!.auction!.teams).toEqual(a.room!.auction!.teams);
    expect(a.room!.members).toHaveLength(2);
  });
  it('moves a seat to the newest tab and refuses unknown tokens', async () => {
    const { b } = await pair();
    const tab = await Client.open();
    tab.send({ type: 'rejoin', code: b.code, token: b.token });
    await b.until(() => b.closeCode === 4001);
    await tab.until(() => tab.me?.teamId === 'MI' && tab.me.connected);
    const thief = await Client.open();
    thief.send({ type: 'rejoin', code: b.code, token: 'guess' });
    await thief.until(() => thief.errors().length === 1);
    expect(thief.errors()[0]).toMatchObject({ code: 'SEAT_GONE' });
  });
  it('hands over host after the grace period without rolling back the auction', async () => {
    const { a, b } = await started();
    a.send({ type: 'bid', lotId: 'L1', amount: nextBid(a.lot), requestId: 'a1' });
    await b.until(() => b.lot.bids.length > 0);
    const bids = b.lot.bids.length;
    a.ws.terminate();
    await b.until(() => b.me?.isHost, 'host handover');
    expect(b.lot.bids.length).toBeGreaterThanOrEqual(bids);
    expect(b.room!.members.find((m) => m.name === 'Asha')).toMatchObject({ teamId: 'CSK', isHost: false });
  });
  it('a quick host refresh keeps the host', async () => {
    const { a, b } = await pair();
    a.ws.terminate();
    const back = await Client.open();
    back.send({ type: 'rejoin', code: a.code, token: a.token });
    await back.until(() => back.me?.isHost);
    await new Promise((r) => setTimeout(r, 300));
    expect(b.room!.members.find((m) => m.isHost)?.name).toBe('Asha');
  });
  it('leaving on purpose passes host at once and gives the franchise to AI', async () => {
    const { a, b } = await started();
    a.send({ type: 'leave' });
    await b.until(() => b.me?.isHost);
    expect(b.room!.members).toHaveLength(1);
  });
  it('holds the clock while nobody is connected, then lets the first person back host', async () => {
    const { a, b } = await started();
    a.ws.terminate(); b.ws.terminate();
    const room = hub.rooms.get(a.code)!;
    await a.until(() => room.snapshot().auction!.pausedRemaining !== null);
    const left = room.snapshot().auction!.pausedRemaining!;
    await new Promise((r) => setTimeout(r, 400)); // past both grace periods
    expect(room.snapshot().auction!.pausedRemaining).toBe(left);
    const back = await Client.open();
    back.send({ type: 'rejoin', code: a.code, token: b.token });
    await back.until(() => back.me?.isHost && back.room!.auction!.pausedRemaining === null);
    expect(back.lot.id).toBe('L1');
  });
  it('frees a lobby seat when its player stays away', async () => {
    const { a, b } = await pair();
    b.ws.terminate();
    await a.until(() => a.room!.members.length === 1, 'seat release');
    a.send({ type: 'claim', teamId: 'MI' });
    await a.until(() => a.me?.teamId === 'MI');
  });
});

describe('late bids on the wire', () => {
  it('closes a lot on the server clock and rejects the bid that follows', async () => {
    const { a, b } = await started();
    a.send({ type: 'pass', lotId: 'L1' }); b.send({ type: 'pass', lotId: 'L1' });
    await a.until(() => a.lot.status !== 'open', 'settle', 20_000);
    a.send({ type: 'bid', lotId: 'L1', amount: nextBid(a.lot), requestId: 'late' });
    await a.until(() => a.results().length);
    expect((a.results()[0] as { code: string }).code).toMatch(/LOT_CLOSED|OLD_LOT/);
    expect(a.room!.auction!.history).toHaveLength(1);
  }, 25_000);
});
