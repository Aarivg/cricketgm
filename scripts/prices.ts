/**
 * Prices and demand in seeded auctions on the real 2027 pool.
 * Usage: tsx scripts/prices.ts [auctions] [all|out] [seed prefix]   `all` has the AI bid for your team too; `out` has your team buy nobody.
 */
import { chooseAiMove } from '../shared/ai.ts';
import { TEAM_IDS } from '../shared/data.ts';
import { advance, createAuction, placeBid, settle } from '../shared/engine.ts';
import { createLeague } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { ownerValuation } from '../shared/dynasty/owners.ts';

const games = Number(process.argv[2] ?? 20), out = process.argv[3] === 'out', tag = process.argv[4] ?? 'pacing';
const BANDS: [string, number, number][] = [['80-82', 80, 99], ['77-79', 77, 79], ['74-76', 74, 76], ['70-73', 70, 73], ['under 70', 0, 69]];
const band = Object.fromEntries(BANDS.map(([n]) => [n, { came: 0, prices: [] as number[], suitors: 0, home: 0, homeSold: 0 }]));
const perGame: Record<string, unknown>[] = [];
const byStar = new Map<string, number[]>();
for (let i = 0; i < games; i++) {
  const me = TEAM_IDS[i % 10]!, ai = out ? TEAM_IDS.filter((t) => t !== me) : TEAM_IDS;
  const l = createLeague({ id: 'prices', name: 'p', seed: `${tag}-${i}`, userTeam: me });
  const v = ownerValuation(l, () => (out ? [me] : []));
  let s = createAuction({ seed: l.auction!.seed, pace: 'standard', breaks: false, now: 0 }, l.auction!.setup), now = 0;
  const base = s.order.length, suitors = new Map<string, number>();
  while (s.phase !== 'complete') {
    if (s.lot!.status === 'open') {
      const m = chooseAiMove(s, ai, (a, t) => v(a, t).limit);
      if (m) { const r = placeBid({ ...s, processed: {} }, m, now); if (!r.outcome.ok) throw new Error(r.outcome.message); s = r.state; continue; }
      suitors.set(s.lot!.playerId, Math.max(suitors.get(s.lot!.playerId) ?? 0, new Set(s.lot!.bids.map((b) => b.teamId)).size));
      now = s.lot!.deadline; s = settle(s, now);
    } else { now = s.lot!.deadline; s = advance(s, now); }
  }
  for (const t of Object.values(s.teams)) if (t.purse < 0 || t.squadCount > 25 || t.overseasCount > 8 || (ai.includes(t.id) && t.squadCount < 18)) throw new Error(`${t.id} broke a limit`);
  const price = new Map(s.history.filter((h) => h.teamId).map((h) => [h.playerId, h.price!]));
  const pool = l.auction!.setup.order.map((o) => l.players[o.playerId]!);
  for (const p of pool) {
    const r = overall(p), b = band[BANDS.find(([, lo, hi]) => r >= lo && r <= hi)![0]]!;
    b.came++; b.suitors += suitors.get(p.id) ?? 0; if (!p.overseas) { b.home++; if (price.has(p.id)) b.homeSold++; } if (price.has(p.id)) b.prices.push(price.get(p.id)!);
    if (r >= 80) byStar.set(`${p.name} (${r})`, [...(byStar.get(`${p.name} (${r})`) ?? []), price.get(p.id) ?? 0]);
  }
  const all = [...price.values()].sort((a, b) => b - a);
  const aiTeams = ai.map((t) => s.teams[t]!);
  perGame.push({
    you: me, 'top Cr': all[0]! / 100, '15+': all.filter((x) => x > 1500).length, '20+': all.filter((x) => x > 2000).length, '12-20': all.filter((x) => x >= 1200 && x <= 2000).length,
    sold: all.length, '77+ unsold': pool.filter((p) => overall(p) >= 77 && !price.has(p.id)).length, '72+ unsold': pool.filter((p) => overall(p) >= 72 && !price.has(p.id)).length,
    'home 72+ unsold': pool.filter((p) => !p.overseas && overall(p) >= 72 && !price.has(p.id)).length,
    recalled: s.order.length - base, 'resold': s.history.filter((h) => h.lotIndex >= base && h.teamId).length,
    squad: +(aiTeams.reduce((n, t) => n + t.squadCount, 0) / ai.length).toFixed(1), 'left Cr': +(aiTeams.reduce((n, t) => n + t.purse, 0) / ai.length / 100).toFixed(1),
  });
}
const q = (a: number[], f: number) => (a.length ? +([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))]! / 100).toFixed(2) : 0);
console.log(`${games} auctions, ${out ? 'your team sits out' : 'AI bids for all ten teams'}. Prices in crore.`);
console.table(Object.fromEntries(BANDS.map(([n]) => { const b = band[n]!; return [n, { 'per auction': b.came / games, 'sold %': +(100 * b.prices.length / b.came).toFixed(0), 'home sold %': b.home ? +(100 * b.homeSold / b.home).toFixed(0) : '-', 'overseas sold %': b.came > b.home ? +(100 * (b.prices.length - b.homeSold) / (b.came - b.home)).toFixed(0) : '-', low: q(b.prices, 0.1), median: q(b.prices, 0.5), high: q(b.prices, 0.9), max: q(b.prices, 1), 'bidding teams': +(b.suitors / b.came).toFixed(1) }]; })));
console.table(Object.fromEntries([...byStar].map(([n, x]) => [n, { lowest: q(x, 0), '1 in 10 below': q(x, 0.1), median: q(x, 0.5), '1 in 10 above': q(x, 0.9), highest: q(x, 1) }])));
console.table(perGame);
