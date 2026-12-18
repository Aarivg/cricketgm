/**
 * Writes data/real-2027-quick.v1.json: the real 2027 squads and purses, and the 99 strongest players from the real auction list
 * in their real running order. Used by single auctions and live rooms. Deterministic: same inputs, same file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { openingOrder, openingPlayers, SOURCE } from '../shared/dynasty/source.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import type { AuctionSet, Dataset, Player } from '../shared/types.ts';

const OUT = 'data/real-2027-quick.v1.json';
const OVERSEAS = 45, HOME = 54; // enough of each to fill the 28 overseas and 34 other places with choice to spare
const STYLE: Record<string, string> = { BAT: 'Batter', WK: 'Wicketkeeper', AR: 'All-rounder', PACE: 'Pace bowler', SPIN: 'Spin bowler' };
const rules = JSON.parse(readFileSync('data/dynasty-rules.v1.json', 'utf8'));
const looks: Pick<Dataset, 'teams'> = JSON.parse(readFileSync('data/franchises.v1.json', 'utf8'));

const pool = new Map(openingPlayers().map((p) => [p.id, p]));
const { order, setNames } = openingOrder();
const ranked = order.map((o) => pool.get(o.playerId)!).sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));
const chosen = new Set([...ranked.filter((p) => p.overseas).slice(0, OVERSEAS), ...ranked.filter((p) => !p.overseas).slice(0, HOME)].map((p) => p.id));
const source = new Map(SOURCE.auctionPlayers.map((p) => [p.id, p]));
const card = (id: string, basePrice: number | null): Player => {
  const p = pool.get(id)!, s = source.get(id);
  return { id, name: p.name, role: p.role, country: p.country ?? 'Overseas', overseas: p.overseas, capped: s ? s.capStatus === 'capped' : true, rating: overall(p), style: STYLE[p.role]!, basePrice };
};

// The real list has over forty sets. Their order is kept, but numbered sets of one kind are joined into an opening and a later round.
const sets: AuctionSet[] = [];
for (const o of order) {
  if (!chosen.has(o.playerId)) continue;
  const m = /^(.+?) (\d+)$/.exec(setNames[o.setId]!);
  const name = m ? (Number(m[2]) <= 2 ? m[1]! : `${m[1]}, later round`) : setNames[o.setId]!;
  let set = sets.find((x) => x.name === name);
  if (!set) sets.push((set = { id: `Q${sets.length + 1}`, name, playerIds: [] }));
  set.playerIds.push(o.playerId);
}
const data: Dataset = {
  id: 'real-2027-quick.v1', season: '2027', official: false, label: 'Real 2027 list, 99 players',
  source: `Built by scripts/build-quick-data.ts from data/ipl-2027-auction-data.json and the game's own rating estimates`,
  sourceUrl: null, asOf: SOURCE.metadata.verifiedOn.slice(0, 10),
  notice: 'Real players, squads, salaries, purses and base prices from the 2027 auction list. Ratings are estimates made for this game, and bidding is simulated. Not affiliated with the IPL, the BCCI or any team.',
  teams: looks.teams.map((t) => {
    const real = SOURCE.teams.find((x) => x.id === t.id)!;
    return { ...t, purse: real.remainingPurseLakh, style: rules.styles[rules.teamStyles[t.id]].label as string, retained: real.retainedPlayers.map((p) => ({ playerId: p.id, salary: p.salaryLakh })) };
  }),
  players: [...SOURCE.teams.flatMap((t) => t.retainedPlayers.map((p) => card(p.id, null))), ...sets.flatMap((s) => s.playerIds.map((id) => card(id, pool.get(id)!.basePrice)))],
  sets,
};
writeFileSync(OUT, JSON.stringify(data, null, 1) + '\n');
console.log(`${OUT}: ${data.players.length} players, ${sets.reduce((n, s) => n + s.playerIds.length, 0)} lots in ${sets.length} sets`);
console.log(sets.map((s) => `${s.name} ${s.playerIds.length}`).join(', '));
