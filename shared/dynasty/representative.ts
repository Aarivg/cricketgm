import { hash, mulberry32 } from '../rng.ts';
export type Cricketer = { id: string; bat: number; bowl: number };
// Two innings share the scorebook. Rotate five bowling slots and stop a chase as soon as it is won.
export function representativeMatch(key: string, a: Cricketer[], b: Cricketer[], overs = 20) {
  if (a.length !== 11 || b.length !== 11 || new Set([...a, ...b].map((p) => p.id)).size !== 22)
    throw new Error('Two distinct XIs required');
  const rand = mulberry32(hash(key));
  const card = new Map([...a, ...b].map((p) => [p.id, { runs: 0, wickets: 0, balls: 0 }]));
  function innings(side: Cricketer[], opposition: Cricketer[], target = Infinity) {
    const batting = [...side].sort((p, q) => q.bat - p.bat);
    const bowl = [...opposition].sort((p, q) => q.bowl - p.bowl);
    let runs = 0,
      out = 0,
      strike = 0,
      other = 1;
    for (let i = 0; i < overs * 6 && out < 10 && runs < target; i++) {
      const p = batting[strike]!,
        q = bowl[Math.floor(i / 6) % 5]!;
      const x = card.get(p.id)!,
        y = card.get(q.id)!;
      const edge = Math.min(0.025, Math.max(-0.025, (p.bat - q.bowl) * 0.0007));
      x.balls++;
      if (rand() < (overs === 50 ? 0.029 : 0.052) - edge * 0.6) {
        out++;
        y.wickets++;
        strike = out + 1;
      } else {
        const roll = rand() + edge - (overs === 50 ? 0.046 : 0);
        const value =
          roll < 0.335 ? 0 : roll < 0.76 ? 1 : roll < 0.85 ? 2 : roll < 0.856 ? 3 : roll < 0.957 ? 4 : 6;
        runs += value;
        x.runs += value;
        if (value % 2) [strike, other] = [other, strike];
      }
      if (i % 6 === 5) [strike, other] = [other, strike];
    }
    return runs;
  }
  const first = innings(a, b),
    second = innings(b, a, first + 1);
  return { first, second, homeWin: first === second ? rand() < 0.5 : first > second, card };
}
