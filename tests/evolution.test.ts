import { expect, it } from 'vitest';
import {
  beginOffseason,
  createLeague,
  finishAuction,
  inviteToAuction,
  setDecisions,
  suggestDecisions,
  playMatch,
  prepareOpening,
} from '../shared/dynasty/league.ts';
import { capFor, DEFAULT_RULES } from '../shared/dynasty/rules.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { changeDetails, evolveRules } from '../shared/dynasty/evolution.ts';
import { register, eligibleRegister, registrations } from '../shared/dynasty/register.ts';
import { domesticPool, WORLD_PLAYERS, careerPool, worldSource } from '../shared/dynasty/worldPlayers.ts';
import { featuredTours } from '../shared/dynasty/affiliate.ts';
import { openingPlayers } from '../shared/dynasty/source.ts';
import { INDIAN_ADDITIONS, NEWCOMERS, YOUTH } from '../shared/dynasty/newcomers.ts';
import { lockAndDraft, playSeason, runAuction, toAuction } from './dynasty-helpers.ts';

const rules = { ...DEFAULT_RULES, ipl: true };
const start = (seed: string) => createLeague({ seed, rules, id: 'career', name: 'IPL', userTeam: 'DC' });
it('keeps canonical players distinct and draws a reproducible global auction', () => {
  const existing = [
    ...openingPlayers(),
    ...INDIAN_ADDITIONS.players,
    ...NEWCOMERS.players,
    ...YOUTH,
    ...WORLD_PLAYERS,
    ...domesticPool,
  ];
  const clean = (name: string) =>
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
  const names = new Set(existing.map((p) => clean(p.name)));
  expect(register.length).toBeGreaterThan(2200);
  expect(new Set(register.map((p) => p.country).filter(Boolean)).size).toBeGreaterThan(100);
  expect(new Set(register.map((p) => p.id)).size).toBe(register.length);
  for (const p of register) {
    expect(names.has(clean(p.name)), p.name).toBe(false);
    names.add(clean(p.name));
    expect(worldSource(p.id)?.name).toContain(p.match);
  }
  const a = start('one'),
    b = start('two');
  expect(a.auction!.setup.order).toEqual(start('one').auction!.setup.order);
  expect(prepareOpening(a)).toBe(a);
  expect(Object.keys(a.players).filter((id) => !b.players[id]).length).toBeGreaterThan(25);
  expect(registrations('one', 2028, Object.values(a.players)).every((p) => !a.players[p.id])).toBe(true);
  expect(openSave(a).ok).toBe(true);
});
it('keeps age eligibility and yearly role quotas when shuffling real cohorts', () => {
  for (const pool of [domesticPool, WORLD_PLAYERS]) {
    const shuffled = careerPool(pool, 'variety', 2027);
    const quota = (p: (typeof pool)[number]) => [p.entry, p.role, p.country === 'India'].join('-');
    expect(shuffled.map(quota).sort()).toEqual(pool.map(quota).sort());
    expect(shuffled.every((p) => p.entry - p.born >= 18)).toBe(true);
    expect(shuffled.some((p, i) => p.entry !== pool[i]!.entry)).toBe(true);
  }
  expect(new Set(featuredTours('one', 2028)).size).toBe(2);
});
it('applies one bounded change at most, respects opt-out and never changes earlier caps', () => {
  let r = rules;
  for (let season = 2027; season <= 2039; season++) {
    const before = capFor(r, season - 1);
    const updated = evolveRules(r, '5', season);
    expect(evolveRules({ ...r, fixedRules: true }, '5', season).amendments).toEqual(r.amendments);
    expect(evolveRules(updated, '5', season)).toEqual(updated);
    expect(capFor(updated, season - 1)).toBe(before);
    expect(updated.match.phases[0]!.toOver + 1).toBe(updated.match.phases[1]!.fromOver);
    expect(updated.amendments?.filter((c) => c.season === season).length ?? 0).toBeLessThanOrEqual(1);
    r = updated;
  }
  expect(new Set(r.amendments!.map((c) => c.kind)).size).toBe(4);
  expect(r.amendments!.every((c) => c.season >= 2029 && changeDetails(c))).toBe(true);
  expect(r.lineup.subs).toBe(4);
  expect(r.squad.max).toBe(26);
  expect(r.match.phases[0]!.toOver).toBe(5);
  expect(capFor(r, 2039)).toBe(capFor(rules, 2039) + 500);
});
it('admits invitations to the public auction and keeps changes on reload', () => {
  const a = start('5');
  const closed = finishAuction(a, runAuction(a));
  let shortened = closed.rules;
  for (let season = 2029; season <= 2033; season++) shortened = evolveRules(shortened, '5', season);
  const match = playMatch({ ...closed, rules: shortened });
  const innings = match.fixtures.find((f) => f.result)!.result!.innings[0];
  expect(innings.phases[0]!.balls).toBe(30);
  expect(innings.phases.reduce((sum, p) => sum + p.balls, 0)).toBe(innings.balls);
  const options = eligibleRegister(2028, Object.values(closed.players));
  expect(() => inviteToAuction(closed, options[0]!.id)).toThrow();
  let l = beginOffseason(playSeason(closed));
  const choices = eligibleRegister(2028, Object.values(l.players)).slice(0, 4);
  l = inviteToAuction(l, choices[0]!.id);
  expect(() => inviteToAuction(l, choices[0]!.id)).toThrow();
  for (const p of choices.slice(1, 3)) l = inviteToAuction(l, p.id);
  expect(() => inviteToAuction(l, choices[3]!.id)).toThrow();
  const auction = lockAndDraft(setDecisions(l, suggestDecisions(l, l.userTeam).decisions));
  for (const p of choices.slice(0, 3)) {
    expect(auction.auction!.setup.order.filter((x) => x.playerId === p.id)).toHaveLength(1);
    expect(auction.shortlist).toContain(p.id);
  }
  const next = toAuction(playSeason(finishAuction(auction, runAuction(auction))));
  const reload = openSave(JSON.parse(JSON.stringify(next)));
  expect(reload.ok).toBe(true);
  if (reload.ok) expect(reload.league.rules.amendments?.[0]?.kind).toBe('purse');
}, 90000);
