import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { observeYear } from '../shared/dynasty/spectator.ts';
import { partners, invest, loan, chooseClub } from '../shared/dynasty/affiliate.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { tour } from '../shared/dynasty/tours.ts';
import { finances } from '../shared/dynasty/career.ts';
it('keeps affiliate commitments, development, weather, matchup totals and real identities across checkpoints', () => {
  const start = newLeague();
  const base = chooseClub(finishAuction(start, runAuction(start, ['CSK'])), 0, 'Sydney Sixers');
  const youth = Object.values(base.players).find((p) => p.contract?.teamId === base.userTeam && p.age <= 23)!;
  const network = partners(base);
  expect(new Set(network.map((n) => n.club)).size).toBe(network.length);
  const l = loan(invest(base, 'Coaching'), youth.id, 'Open', true);
  expect(l.career.budget).toBe(base.career.budget - 150);
  expect(l.affiliate?.upgrades?.Coaching).toBe(1);
  const comp = tour(0, l.seed, l.season, 1, l.affiliate);
  expect(comp.roster.find((p) => p.id === 'loan-' + youth.id)?.games).toBe(
    comp.games.filter((g) => [g.a, g.b].includes('Sydney Sixers')).length,
  );
  l.rules.rain = true;
  l.players[youth.id]!.training = { focus: 'Fitness', fitness: 0, fielding: 0 };
  const one = observeYear(l);
  expect(l.history).toHaveLength(0);
  expect(one.players[youth.id]?.training?.fitness).toBe(1);
  const rain = one.fixtures.filter((f) => f.result?.rain);
  expect(rain.length).toBeGreaterThan(0);
  for (const f of rain) expect(f.result!.innings[1].balls).toBeLessThanOrEqual(f.result!.rain!.overs * 6);
  expect(finances(one).affiliateIncome).toBeGreaterThan(0);
  expect(Object.values(one.players).some((p) => p.duels && Object.keys(p.duels).length)).toBe(true);
  const two = observeYear(one);
  expect(two.history).toHaveLength(2);
  expect(Object.values(two.players).some((p) => p.origin === 'prospect')).toBe(false);
  expect(openSave(JSON.parse(JSON.stringify(two))).ok).toBe(true);
}, 60000);
