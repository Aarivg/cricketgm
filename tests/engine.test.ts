import { describe, expect, it } from 'vitest';
import { RULES, TEAM_IDS, player, team } from '../shared/data.ts';
import { advance, nextBid, pass, pause, resumeFromBreak, settle, toPublic, unpause, updatePaceForHumans } from '../shared/engine.ts';
import { croreDigits, formatCr, incrementFor, nextBidAmount } from '../shared/money.ts';
import { T0, base, bid, fresh, patchTeam, playOut, withLot } from './helpers.ts';

describe('integer money', () => {
  it('formats lakhs as crore without floats', () => {
    expect(formatCr(1425)).toBe('₹14.25 Cr');
    expect(formatCr(5)).toBe('₹0.05 Cr');
    expect(croreDigits(13000)).toBe('130.00');
    expect(() => formatCr(10.5)).toThrow();
  });
  it('reads increments from the configured table, including band edges', () => {
    const table = [{ below: 100, step: 5 }, { below: 200, step: 10 }, { below: null, step: 25 }];
    expect([95, 100, 199, 200, 5000].map((v) => incrementFor(v, table))).toEqual([5, 10, 10, 25, 25]);
    expect(nextBidAmount(null, 30, table)).toBe(30);
    expect(nextBidAmount(95, 30, table)).toBe(100);
  });
  it('keeps each remaining purse separate from the total purse', () => {
    const s = fresh();
    for (const id of TEAM_IDS) expect(s.teams[id]!.purse).toBe(team(id).purse);
    expect(RULES.totalPurse).toBe(13000);
  });
  it('never makes or loses a lakh over a full auction, and purses stay whole and non-negative', () => {
    const end = playOut('money', (s) => {
      for (const t of Object.values(s.teams)) {
        expect(Number.isSafeInteger(t.purse) && t.purse >= 0).toBe(true);
        expect(t.squadCount).toBeLessThanOrEqual(RULES.maxSquad);
        expect(t.overseasCount).toBeLessThanOrEqual(RULES.maxOverseas);
      }
    });
    for (const id of TEAM_IDS) {
      const t = end.teams[id]!;
      expect(t.purse + t.bought.reduce((n, b) => n + b.price, 0)).toBe(team(id).purse);
      expect(t.squadCount).toBe(team(id).retained.length + t.bought.length);
    }
    expect(end.history.map((h) => h.playerId)).toEqual(end.order.slice(0, end.history.length).map((o) => o.playerId));
    const soldIds = Object.values(end.teams).flatMap((t) => t.bought.map((b) => b.playerId));
    expect(new Set(soldIds).size).toBe(soldIds.length);
  });
});

describe('bid rules', () => {
  it('opens at base price and then needs the next increment', () => {
    const s0 = fresh();
    const p = base(s0);
    expect(bid(s0, 'CSK', p - 10).outcome).toMatchObject({ ok: false, code: 'BELOW_INCREMENT' });
    const s1 = bid(s0, 'CSK', p).state;
    expect(bid(s1, 'MI', p).outcome).toMatchObject({ ok: false, code: 'BELOW_INCREMENT' });
    expect(bid(s1, 'MI', nextBid(s1.lot!) + 500).outcome).toMatchObject({ ok: false, code: 'NOT_NEXT_BID' });
    expect(bid(s1, 'MI', nextBid(s1.lot!)).outcome.ok).toBe(true);
  });
  it('rejects fractional amounts and a team outbidding itself', () => {
    const s0 = fresh();
    expect(bid(s0, 'CSK', base(s0) + 0.5).outcome).toMatchObject({ code: 'BAD_AMOUNT' });
    const s1 = bid(s0, 'CSK', base(s0)).state;
    expect(bid(s1, 'CSK', nextBid(s1.lot!)).outcome).toMatchObject({ code: 'ALREADY_LEADING' });
  });
  it('rejects a bid over the purse but allows one for exactly the purse', () => {
    const s = fresh();
    expect(bid(patchTeam(s, 'GT', { purse: base(s) - 1 }), 'GT', base(s)).outcome).toMatchObject({ code: 'OVER_PURSE' });
    const exact = bid(patchTeam(s, 'GT', { purse: base(s) }), 'GT', base(s)).state;
    expect(settle(exact, exact.lot!.deadline).teams.GT!.purse).toBe(0);
  });
  it('enforces the 25-player squad limit', () => {
    const s = patchTeam(fresh(), 'RR', { squadCount: 25 });
    expect(bid(s, 'RR', base(s)).outcome).toMatchObject({ code: 'SQUAD_FULL' });
    const last = patchTeam(fresh(), 'RR', { squadCount: 24 });
    expect(bid(last, 'RR', base(last)).outcome.ok).toBe(true);
  });
  it('enforces eight overseas players, and only for overseas lots', () => {
    const away = withLot(patchTeam(fresh(), 'DC', { overseasCount: 8 }), (p) => p.overseas);
    expect(bid(away, 'DC', base(away)).outcome).toMatchObject({ code: 'OVERSEAS_FULL' });
    const home = withLot(patchTeam(fresh(), 'DC', { overseasCount: 8 }), (p) => !p.overseas);
    expect(bid(home, 'DC', base(home)).outcome.ok).toBe(true);
    const seven = withLot(patchTeam(fresh(), 'DC', { overseasCount: 7 }), (p) => p.overseas);
    const won = bid(seven, 'DC', base(seven)).state;
    expect(settle(won, won.lot!.deadline).teams.DC!.overseasCount).toBe(8);
  });
  it('gives every rejection a readable reason', () => {
    const s = patchTeam(fresh(), 'RR', { purse: 10 });
    const o = bid(s, 'RR', base(s)).outcome;
    expect(o.ok ? '' : o.message).toMatch(/more than your remaining ₹0\.10 Cr/);
  });
});

describe('order and duplicates', () => {
  it('takes simultaneous bids in order: first wins, second is told the new price', () => {
    const s = fresh();
    const a = bid(s, 'CSK', base(s), T0 + 500);
    const b = bid(a.state, 'MI', base(s), T0 + 500);
    expect(a.outcome.ok).toBe(true);
    expect(b.outcome).toMatchObject({ ok: false, code: 'BELOW_INCREMENT' });
    expect(b.state.lot!.bids).toHaveLength(1);
  });
  it('applies a repeated request once and repeats the original answer', () => {
    const s = fresh();
    const first = bid(s, 'CSK', base(s), T0 + 1, 'same');
    const again = bid(first.state, 'CSK', base(s), T0 + 2, 'same');
    expect(again.duplicate).toBe(true);
    expect(again.outcome).toEqual(first.outcome);
    expect(again.state).toBe(first.state);
    // Another team using the same id is a different request.
    expect(bid(first.state, 'MI', nextBid(first.state.lot!), T0 + 3, 'same').duplicate).toBe(false);
  });
  it('rejects a bid meant for an earlier lot', () => {
    let s = fresh();
    const old = s.lot!.id;
    s = settle(s, s.lot!.deadline);
    s = advance(s, s.lot!.deadline);
    expect(bid(s, 'CSK', base(s), s.lot!.openedAt + 10, 'late', old).outcome).toMatchObject({ code: 'OLD_LOT' });
  });
});

describe('clock', () => {
  it('rejects a bid at or after the deadline', () => {
    const s = fresh();
    expect(bid(s, 'CSK', base(s), s.lot!.deadline).outcome).toMatchObject({ code: 'LOT_CLOSED' });
    expect(bid(s, 'CSK', base(s), s.lot!.deadline - 1).outcome.ok).toBe(true);
    const done = settle(s, s.lot!.deadline);
    expect(bid(done, 'CSK', base(s), s.lot!.deadline + 1).outcome).toMatchObject({ code: 'LOT_CLOSED' });
  });
  it('extends for a late valid bid, leaves an early one alone, and ignores rejected ones', () => {
    const s = fresh();
    const end = s.lot!.deadline;
    const t = RULES.paces.standard;
    expect(bid(s, 'CSK', base(s), T0 + 10).state.lot!.deadline).toBe(end);
    const late = bid(s, 'CSK', base(s), end - 200).state;
    expect(late.lot!.deadline).toBe(end - 200 + t.extendToMs);
    expect(late.lot!.extensions).toBe(1);
    expect(bid(s, 'CSK', base(s) - 5, end - 200).state.lot!.deadline).toBe(end);
  });
  it('does not settle early', () => {
    const s = fresh();
    expect(settle(s, s.lot!.deadline - 1)).toBe(s);
  });
  it('pauses with the time left intact and takes no bids meanwhile', () => {
    const s = fresh();
    const p = pause(s, T0 + 4000);
    expect(bid(p, 'CSK', base(s), T0 + 4100).outcome).toMatchObject({ code: 'PAUSED' });
    expect(settle(p, T0 + 999_999)).toBe(p);
    expect(unpause(p, T0 + 60_000).lot!.deadline).toBe(T0 + 60_000 + (s.lot!.deadline - T0 - 4000));
  });
  it('fast-forwards only when no human is still in', () => {
    const s = fresh();
    expect(updatePaceForHumans(s, ['CSK', 'MI'], T0)).toBe(s);
    const one = pass(s, 'CSK', s.lot!.id);
    expect(updatePaceForHumans(one, ['CSK', 'MI'], T0).lot!.fast).toBe(false);
    const both = pass(one, 'MI', s.lot!.id);
    expect(updatePaceForHumans(both, ['CSK', 'MI'], T0).lot!.fast).toBe(true);
    const lead = bid(s, 'CSK', base(s)).state;
    expect(updatePaceForHumans(pass(lead, 'MI', s.lot!.id), ['CSK', 'MI'], T0).lot!.fast).toBe(false);
  });
});

describe('sold and unsold', () => {
  it('awards the player once to the highest bidder and debits once', () => {
    let s = fresh();
    s = bid(s, 'CSK', base(s)).state;
    const price = nextBid(s.lot!);
    s = bid(s, 'MI', price).state;
    const done = settle(s, s.lot!.deadline);
    const twice = settle(done, done.lot!.deadline + 5000);
    expect(twice).toBe(done);
    expect(done.history).toEqual([expect.objectContaining({ status: 'sold', teamId: 'MI', price, bidCount: 2 })]);
    expect(done.teams.MI!.purse).toBe(team('MI').purse - price);
    expect(done.teams.MI!.bought).toEqual([{ playerId: s.lot!.playerId, price }]);
    expect(done.teams.CSK).toEqual(s.teams.CSK);
  });
  it('marks a lot with no bids unsold and changes no team', () => {
    const s = fresh();
    const done = settle(s, s.lot!.deadline);
    expect(done.history[0]).toMatchObject({ status: 'unsold', teamId: null, price: null });
    expect(done.teams).toEqual(s.teams);
  });
  it('stops for a break between sets only when breaks are on', () => {
    for (const breaks of [true, false]) {
      let s = fresh({ breaks });
      const first = s.lot!.setId;
      while (s.phase === 'live' && s.lot!.setId === first) { s = settle(s, s.lot!.deadline); s = advance(s, s.lot!.deadline); }
      expect(s.phase).toBe(breaks ? 'break' : 'live');
      if (breaks) {
        expect(bid(s, 'CSK', 200).outcome).toMatchObject({ code: 'NOT_LIVE' });
        s = resumeFromBreak(s, T0 + 1e6);
        expect(s.phase).toBe('live');
      }
      expect(s.lot!.setId).not.toBe(first);
      expect(player(s.lot!.playerId)).toBeTruthy();
    }
  });
  it('never sends the AI seed to clients', () => {
    expect(JSON.stringify(toPublic(fresh({ seed: 'SECRET' })))).not.toContain('SECRET');
  });
});
