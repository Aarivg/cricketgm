/**
 * How AI teams spread their bidding over the real 2027 mini-auction. The user's team sits out, so every bid is an AI bid.
 * Usage: tsx scripts/pacing.ts [seeds] [--json]
 */
import { chooseAiMove } from '../shared/ai.ts';
import { createAuction, placeBid, settle, advance } from '../shared/engine.ts';
import { TEAM_IDS } from '../shared/data.ts';
import { createLeague } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { ownerValuation } from '../shared/dynasty/owners.ts';

const seeds = Number(process.argv[2] ?? 12);
const PARTS = ['early', 'middle', 'late'] as const;
const blank = () => ({ bids: 0, sold: 0, contested: 0, spend: 0, teamsBidding: 0, teamsBuying: 0, openAtStart: 0, purseAtStart: 0, teamsWithRoom: 0, good: 0, goodSold: 0, rating: 0 });
const part = Object.fromEntries(PARTS.map((p) => [p, blank()])) as Record<(typeof PARTS)[number], ReturnType<typeof blank>>;
const all = { unsold: 0, finalSquad: 0, full: 0, smallest: 25, purseLeft: 0, lastAiLot: 0, lastFull: 0, weakBuys: 0 };
const perTeam = Object.fromEntries(TEAM_IDS.map((id) => [id, { bought: [0, 0, 0], end: 0, left: 0, games: 0 }]));

for (let i = 0; i < seeds; i++) {
  const me = TEAM_IDS[i % 10]!, ai = TEAM_IDS.filter((t) => t !== me);
  const l = createLeague({ id: 'pacing', name: 'p', seed: `pacing-${i}`, userTeam: me });
  let s = createAuction({ seed: l.auction!.seed, pace: 'standard', breaks: false, now: 0 }, l.auction!.setup);
  const v = ownerValuation(l), total = s.order.length;
  const of = (n: number) => PARTS[Math.min(2, Math.floor((n * 3) / total))]!;
  let now = 0, lastBid = -1, seen = '';
  const bidders = { early: new Set<string>(), middle: new Set<string>(), late: new Set<string>() }, buyers = { early: new Set<string>(), middle: new Set<string>(), late: new Set<string>() };
  let lotBidders = new Set<string>();
  while (s.phase !== 'complete') {
    const lot = s.lot!, p = of(lot.index), x = part[p], rating = overall(l.players[lot.playerId]!);
    if (lot.status === 'open') {
      if (seen !== p) {
        seen = p;
        for (const t of ai) { const open = s.limits.maxSquad - s.teams[t]!.squadCount; x.openAtStart += open; x.purseAtStart += s.teams[t]!.purse; x.teamsWithRoom += open > 0 ? 1 : 0; }
      }
      const m = chooseAiMove(s, ai, (a, t) => v(a, t).limit);
      if (m) { s = placeBid({ ...s, processed: {} }, m, now).state; x.bids++; bidders[p].add(m.teamId); lotBidders.add(m.teamId); lastBid = lot.index; continue; }
      now = lot.deadline; s = settle(s, now);
      if (lotBidders.size > 1) x.contested++;
      const h = s.history.at(-1)!;
      if (rating >= 72) { x.good++; if (h.teamId) x.goodSold++; }
      if (h.teamId) {
        x.sold++; x.spend += h.price!; x.rating += rating; buyers[p].add(h.teamId); perTeam[h.teamId]!.bought[PARTS.indexOf(p)]! += 1;
        if (rating < 62) all.weakBuys++;
      }
      lotBidders = new Set();
    } else { now = lot.deadline; s = advance(s, now); }
  }
  for (const p of PARTS) { part[p].teamsBidding += bidders[p].size; part[p].teamsBuying += buyers[p].size; }
  all.unsold += s.order.length - s.history.filter((h) => h.teamId).length; all.lastAiLot += lastBid + 1;
  for (const t of ai) {
    const n = s.teams[t]!.squadCount; all.finalSquad += n; all.full += n === 25 ? 1 : 0; all.smallest = Math.min(all.smallest, n); all.purseLeft += s.teams[t]!.purse;
    const q = perTeam[t]!; q.end += n; q.left += s.teams[t]!.purse; q.games++;
    if (s.teams[t]!.purse < 0 || n > 25 || s.teams[t]!.overseasCount > 8) throw new Error(`${t} broke a limit`);
  }
}
const r = (n: number, d = 1) => +(n / seeds).toFixed(d);
console.log(`${seeds} seeded auctions, 296 lots, nine AI teams each. Averages per auction.`);
console.table(Object.fromEntries(PARTS.map((p) => { const x = part[p]; return [p, {
  bids: r(x.bids), sold: r(x.sold), contested: r(x.contested), 'spend Cr': r(x.spend / 100), 'teams bidding': r(x.teamsBidding), 'teams buying': r(x.teamsBuying),
  'open spots at start': r(x.openAtStart), 'AI purse at start Cr': r(x.purseAtStart / 100), 'teams with room': r(x.teamsWithRoom), 'rated 72+ sold': `${r(x.goodSold)} of ${r(x.good)}`, 'avg rating bought': x.sold ? +(x.rating / x.sold).toFixed(1) : '-',
}]; })));
console.log({ unsold: r(all.unsold), 'avg squad': +(all.finalSquad / seeds / 9).toFixed(1), 'teams at 25': r(all.full), smallest: all.smallest, 'avg purse left Cr': +(all.purseLeft / seeds / 900).toFixed(1), 'last AI bid on lot': r(all.lastAiLot, 0), 'bought under 62': r(all.weakBuys) });
console.table(Object.fromEntries(TEAM_IDS.map((t) => { const q = perTeam[t]!; const a = (n: number) => +(n / q.games).toFixed(1); return [t, { early: a(q.bought[0]!), middle: a(q.bought[1]!), late: a(q.bought[2]!), 'final squad': a(q.end), 'left Cr': a(q.left / 100) }]; })));
