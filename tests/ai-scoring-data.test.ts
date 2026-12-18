import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseAiMove } from '../shared/ai.ts';
import { marketValue, quickOwners } from '../shared/quick.ts';
import { DATASET, RULES, TEAM_IDS, player } from '../shared/data.ts';
import { rosterOf } from '../shared/engine.ts';
import { resultDigest, scoreAuction, shareText, suggestXI } from '../shared/scoring.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { SOURCE, openingPlayers } from '../shared/dynasty/source.ts';
import { datasetProblems } from '../shared/validate.ts';
import type { AuctionState } from '../shared/types.ts';
import { fresh, patchTeam, playOut } from './helpers.ts';

const privateLimit = (s: AuctionState, id: string) => quickOwners()(s, id);

describe('AI teams', () => {
  it('replays the same auction from the same seed, and a different one from another', () => {
    expect(playOut('a').history).toEqual(playOut('a').history);
    expect(playOut('a').history).not.toEqual(playOut('b').history);
  });
  it('value the same player differently', () => {
    const s = fresh();
    expect(new Set(TEAM_IDS.map((id) => privateLimit(s, id))).size).toBeGreaterThan(3); // several pass on him altogether
  });
  it('drop out above their limit, when full, and when the role is stocked', () => {
    const s = fresh();
    expect(privateLimit(patchTeam(s, 'CSK', { squadCount: 25 }), 'CSK')).toBe(0);
    const id = TEAM_IDS.find((t) => privateLimit(s, t) > 0)!;
    expect(privateLimit(patchTeam(s, id, { purse: 100 }), id)).toBeLessThan(privateLimit(s, id));
    const broke = TEAM_IDS.reduce((x, t) => patchTeam(x, t, { purse: 0 }), s);
    expect(chooseAiMove(broke, TEAM_IDS, quickOwners())).toBeNull();
  });
  it('price single auctions like the real thing: stars dear, nobody good unsold', () => {
    for (const seed of ['p1', 'p2', 'p3', 'p4']) {
      const end = playOut(seed);
      expect(end.history.filter((h) => h.price! > 1500).length).toBeGreaterThanOrEqual(2);
      expect(end.history.filter((h) => !h.teamId && player(h.playerId).rating >= 77)).toEqual([]);
    }
    expect(marketValue({ rating: 82 })).toBeGreaterThan(8 * marketValue({ rating: 72 }));
  });
  it('spread purchases over every team and leave some lots unsold', () => {
    const end = playOut('spread');
    for (const id of TEAM_IDS) expect(end.teams[id]!.bought.length).toBeGreaterThan(0);
    expect(end.history.some((h) => h.status === 'unsold')).toBe(true);
  });
});

describe('scoring', () => {
  const end = playOut('score');
  it('is deterministic and independent of key order', () => {
    const shuffled = { teams: Object.fromEntries(Object.entries(end.teams).reverse()) };
    const copy = JSON.parse(JSON.stringify(end)) as typeof end;
    expect(scoreAuction(copy)).toEqual(scoreAuction(end));
    expect(scoreAuction(shuffled)).toEqual(scoreAuction(end));
    expect(resultDigest(copy)).toBe(resultDigest(end));
  });
  it('ranks all 10 teams from 0 to 100 with parts that add up', () => {
    const r = scoreAuction(end);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(Object.values(RULES.scoring.weights).reduce((a, b) => a + b, 0)).toBe(100);
    r.forEach((x, i) => {
      expect(x.parts.reduce((s, p) => s + Math.round(p.points * 10), 0)).toBe(x.scoreTenths);
      expect(x.scoreTenths).toBeGreaterThanOrEqual(0);
      expect(x.scoreTenths).toBeLessThanOrEqual(1000);
      if (i) expect(x.scoreTenths).toBeLessThanOrEqual(r[i - 1]!.scoreTenths);
      expect(x.strengths.length && x.gaps.length).toBeTruthy();
    });
  });
  it('suggests an XI of 11 with at most four overseas and all roles in range', () => {
    for (const id of TEAM_IDS) {
      const { xi, complete } = suggestXI(rosterOf(end.teams[id]!).map((r) => player(r.playerId)));
      expect(complete).toBe(true);
      expect(new Set(xi.map((p) => p.id)).size).toBe(11);
      expect(xi.filter((p) => p.overseas).length).toBeLessThanOrEqual(4);
      for (const [role, [lo, hi]] of Object.entries(RULES.scoring.xiRoles)) {
        const n = xi.filter((p) => p.role === role).length;
        expect(n >= lo && n <= hi).toBe(true);
      }
    }
  });
  it('penalises a team that buys nobody and a squad that cannot field an XI', () => {
    const start = scoreAuction(fresh());
    for (const r of start) expect(r.parts.find((p) => p.key === 'value')!.points).toBe(0);
    const { complete, xi } = suggestXI(DATASET.players.filter((p) => p.role === 'PACE'));
    expect(complete).toBe(false);
    expect(xi.filter((p) => p.overseas).length).toBeLessThanOrEqual(4);
  });
  it('writes a share summary', () => {
    expect(shareText(scoreAuction(end), 'KKR', 'https://x.test')).toMatch(/as Kolkata Knight Riders[\s\S]+\/100[\s\S]+https:\/\/x\.test/);
  });
});

describe('dataset', () => {
  const raw = () => JSON.parse(readFileSync('data/real-2027-quick.v1.json', 'utf8'));
  it('is valid, and holds only real players from the supplied 2027 file, with their real salaries and prices', () => {
    expect(datasetProblems(raw(), RULES)).toEqual([]);
    expect(DATASET.teams).toHaveLength(10);
    expect(DATASET.official).toBe(false);
    const listed = new Map(SOURCE.auctionPlayers.map((p) => [p.id, p]));
    for (const t of DATASET.teams) {
      const real = SOURCE.teams.find((x) => x.id === t.id)!;
      expect(t.purse).toBe(real.remainingPurseLakh);
      expect(t.retained).toEqual(real.retainedPlayers.map((p) => ({ playerId: p.id, salary: p.salaryLakh })));
    }
    const lots = DATASET.sets.flatMap((s) => s.playerIds);
    expect(lots).toHaveLength(99);
    for (const id of lots) expect(player(id)).toMatchObject({ name: listed.get(id)!.name, basePrice: listed.get(id)!.basePriceLakh, overseas: listed.get(id)!.overseas });
    // Everyone left out is weaker than the weakest player of his kind who made it.
    const cut = (overseas: boolean) => Math.min(...lots.map(player).filter((p) => p.overseas === overseas).map((p) => p.rating));
    for (const p of openingPlayers()) if (!p.contract && !lots.includes(p.id)) expect(overall(p)).toBeLessThanOrEqual(cut(p.overseas));
  });
  it('reports bad files', () => {
    const twice = raw(); twice.sets[0].playerIds.push(twice.sets[1].playerIds[0]);
    expect(datasetProblems(twice, RULES).join()).toMatch(/appears in both/);
    const rich = raw(); rich.teams[0].purse = 99999;
    expect(datasetProblems(rich, RULES).join()).toMatch(/exceed the total purse/);
    const half = raw(); half.teams[0].purse = 10.5;
    expect(datasetProblems(half, RULES).length).toBeGreaterThan(0);
    const unsourced = raw(); unsourced.official = true;
    expect(datasetProblems(unsourced, RULES).join()).toMatch(/source URL/);
  });
});
