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
import { standings } from '../shared/dynasty/season.ts';
import { tradeOpen } from '../shared/dynasty/trades.ts';
import { castVote, passed, proposal, changeDetails, evolveRules } from '../shared/dynasty/evolution.ts';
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
it('resolves all seven proposals, honours the ballot, and leaves rejected or earlier rules unchanged', () => {
  const base = { ...start('vote'), phase: 'recap' as const, season: 2028 };
  const adopted = new Set<string>();
  let deciding = 0;
  for (let i = 0; i < 500; i++) {
    const l = { ...base, seed: String(i) };
    const motion = proposal(l.rules, l.seed, 2029);
    if (!motion) continue;
    expect(changeDetails(motion)).toBeTruthy();
    expect(evolveRules({ ...l, rules: { ...l.rules, fixedRules: true } })).toEqual({...l.rules, fixedRules:true});
    const yes = evolveRules(castVote(l, true)),
      no = evolveRules(castVote(l, false));
    const a = yes.amendments![0]!,
      b = no.amendments![0]!;
    expect(a.vote!.yes).toBe(b.vote!.yes + 1);
    expect(a.vote!.mine).toBe(true);
    expect(b.vote!.mine).toBe(false);
    expect(evolveRules({ ...l, rules: yes })).toEqual(yes);
    expect(evolveRules(castVote(castVote(l, false), null))).toEqual(evolveRules(l));
    expect(capFor(yes, 2028)).toBe(capFor(l.rules, 2028));
    if (passed(a) && !passed(b)) deciding++;
    if (!passed(b)) expect({ ...no, amendments: undefined, ballot: undefined }).toEqual(l.rules);
    if (!passed(a)) continue;
    adopted.add(a.kind);
    if (a.kind === 'purse') expect(capFor(yes, 2029)).toBe(capFor(l.rules, 2029) + 250);
    if (a.kind === 'impact') expect(yes.lineup.subs).toBe(4);
    if (a.kind === 'squad') expect(yes.squad.max).toBe(26);
    if (a.kind === 'bonus') expect(yes.bonusPoint).toBe(true);
    if (a.kind === 'deadline') expect(yes.earlyDeadline).toBe(true);
    if (a.kind === 'tiebreak') expect(yes.season.tieBreakers[2]).toBe('headToHead');
  }
  expect(adopted.size).toBe(7);
  expect(deciding).toBeGreaterThan(0);
});
it('admits invitations to the public auction and keeps changes on reload', () => {
  const a = start('5');
  const closed = finishAuction(a, runAuction(a));
  const shortened = {
    ...closed.rules,
    match: {
      ...closed.rules.match,
      phases: closed.rules.match.phases.map((p, i) =>
        i === 0 ? { ...p, toOver: 5 } : i === 1 ? { ...p, fromOver: 6 } : p,
      ),
    },
  };
  const games = closed.fixtures.filter((f) => [f.home, f.away].includes(closed.userTeam));
  const deadline = { ...closed, rules: { ...closed.rules, earlyDeadline: true } };
  expect(tradeOpen({ ...deadline, fixtures: games.slice(0, 2) }, closed.userTeam)).toBe(false);
  expect(tradeOpen({ ...deadline, fixtures: games.slice(0, 3) }, closed.userTeam)).toBe(true);
  const match = playMatch({ ...closed, rules: shortened });
  const innings = match.fixtures.find((f) => f.result)!.result!.innings[0];
  expect(innings.phases[0]!.balls).toBe(30);
  expect(innings.phases.reduce((sum, p) => sum + p.balls, 0)).toBe(innings.balls);
  const fixture = structuredClone(match.fixtures.find((f) => f.result)!);
  const result = fixture.result!;
  const [first, second] = result.innings;
  result.winner = first.teamId;
  first.runs = 200;
  second.runs = 150;
  second.balls = 120;
  const points = () =>
    standings([fixture.home, fixture.away], [fixture], { ...closed.rules, bonusPoint: true })[0]!.points;
  expect(points()).toBe(3);
  second.runs++;
  expect(points()).toBe(2);
  result.winner = second.teamId;
  second.runs = 201;
  second.balls = 96;
  expect(points()).toBe(3);
  second.balls++;
  expect(points()).toBe(2);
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
  const review = playSeason(finishAuction(auction, runAuction(auction)));
  const voted = openSave(JSON.parse(JSON.stringify(castVote(review, false))));
  if (!voted.ok) throw Error(voted.message);
  expect(voted.league.rules.ballot?.choice).toBe(false);
  const next = toAuction(voted.league);
  const reload = openSave(JSON.parse(JSON.stringify(next)));
  expect(reload.ok).toBe(true);
  if (reload.ok) expect(reload.league.rules.amendments?.[0]?.vote?.mine).toBe(false);
}, 90000);
