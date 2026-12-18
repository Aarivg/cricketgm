/** Plays many AI-only auctions and prints each team's average finish, to check no franchise is a foregone conclusion. */
import { chooseAiMove } from '../shared/ai.ts';
import { quickOwners } from '../shared/quick.ts';
import { TEAM_IDS } from '../shared/data.ts';
import { advance, createAuction, placeBid, settle } from '../shared/engine.ts';
import { scoreAuction } from '../shared/scoring.ts';

const limitOf = quickOwners();
const games = Number(process.argv[2] ?? 60);
const start = scoreAuction(createAuction({ seed: 'x', pace: 'standard', breaks: false, now: 0 }));
const sum = Object.fromEntries(TEAM_IDS.map((id) => [id, { rank: 0, score: 0, wins: 0, best: 10, worst: 1 }]));
for (let i = 0; i < games; i++) {
  let now = 0;
  let s = createAuction({ seed: `balance-${i}`, pace: 'standard', breaks: false, now });
  while (s.phase !== 'complete') {
    const m = chooseAiMove(s, TEAM_IDS, limitOf);
    if (m && now + m.delayMs < s.lot!.deadline) { now += m.delayMs; s = placeBid(s, m, now).state; }
    else { now = s.lot!.deadline; s = s.lot!.status === 'open' ? settle(s, now) : advance(s, now); }
  }
  for (const r of scoreAuction(s)) {
    const t = sum[r.teamId]!;
    t.rank += r.rank; t.score += r.scoreTenths; t.wins += r.rank === 1 ? 1 : 0;
    t.best = Math.min(t.best, r.rank); t.worst = Math.max(t.worst, r.rank);
  }
}
console.table(Object.fromEntries(TEAM_IDS.map((id) => {
  const t = sum[id]!;
  return [id, { before: start.find((r) => r.teamId === id)!.scoreTenths / 10, after: +(t.score / games / 10).toFixed(1), avgRank: +(t.rank / games).toFixed(1), wins: t.wins, best: t.best, worst: t.worst }];
})));
