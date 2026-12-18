import { describe, expect, it } from 'vitest';
import { autoPick } from '../shared/dynasty/lineup.ts';
import { INDIAN_ADDITIONS } from '../shared/dynasty/newcomers.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import type { League } from '../shared/dynasty/types.ts';
import { newLeague, playTo } from './dynasty-helpers.ts';

describe('Indian players in later seasons', () => {
  const seen: League[] = [];
  const l = playTo(2035, newLeague('indian'), (x) => { if (x.phase === 'auction') seen.push(x); });
  const added = new Set(INDIAN_ADDITIONS.players.map((p) => p.id));

  it('brings in real Indian additions every season through 2035, each once', () => {
    for (let y = 2028; y <= 2035; y++) {
      const joined = Object.values(l.players).filter((p) => p.joined === y && added.has(p.id));
      expect(joined.length, `${y}`).toBeGreaterThanOrEqual(Math.min(l.rules.newcomers.indianPerSeason, 7));
    }
    // Real people only: every addition in the league comes from the list, with its real name and role.
    const byId = new Map(INDIAN_ADDITIONS.players.map((p) => [p.id, p]));
    for (const p of Object.values(l.players).filter((x) => added.has(x.id))) {
      expect(p.name).toBe(byId.get(p.id)!.name);
      expect(p.role).toBe(byId.get(p.id)!.role);
      expect(p.overseas).toBe(false);
    }
  });

  it('leaves enough Indian players in every auction for lawful sides with four overseas', () => {
    for (const x of seen) {
      const pool = x.auction!.setup.order.filter((o) => !o.overseas).length;
      expect(pool, `${x.season}`).toBeGreaterThanOrEqual(40);
    }
    for (const x of seen) for (const t of Object.keys(x.teams)) {
      const indian = squadOf(x, t).filter((p) => !p.overseas);
      // Whatever a team kept, the pool has the Indians to finish a lawful XI.
      expect(indian.length + x.auction!.setup.order.filter((o) => !o.overseas).length).toBeGreaterThanOrEqual(7);
    }
    for (const t of Object.keys(l.teams)) expect(autoPick(squadOf(l, t), l.rules, null), t).not.toBeNull();
  });
});
