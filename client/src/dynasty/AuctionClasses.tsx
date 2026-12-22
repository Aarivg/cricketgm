import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
import { wins } from '../../../shared/dynasty/wins.ts';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { formatCr } from '../../../shared/money.ts';

export function AuctionClasses(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [year, set] = useState(l.auctionReports?.at(-1)?.season ?? 2027);
  const [sort, order] = useState('Value');
  const rows = l.transactions
    .filter((t) => t.season === year && t.type === 'bought')
    .map((t) => {
      const p = l.players[t.playerId]!;
      const end = Math.min(
        year + 2,
        (l.transactions.find((x) => x.playerId === p.id && x.season > year && x.type === 'bought')?.season ??
          Infinity) - 1,
      );
      const lines = p.seasons
        .filter((s) => s.season >= year && s.season <= end)
        .flatMap(clubLines)
        .filter((s) => s.teamId === t.teamId);
      const w = wins(lines);
      const rings = l.history.filter(
        (h) => h.champion === t.teamId && lines.some((s) => s.season === h.season && s.m),
      ).length;
      const cost = t.amount ?? 0;
      return { p, t, w, rings, cost, value: w.total - cost / 1000 };
    })
    .sort((a, b) =>
      sort === 'Value'
        ? b.value - a.value
        : sort === 'Busts'
          ? a.value - b.value
          : sort === 'Price'
            ? b.cost - a.cost
            : b.w.total - a.w.total,
    );
  return (
    <section>
      <h2>Auction classes</h2>
      <p>
        Production for the buying club through year three or the next sale. Value deducts one win per ₹10 Cr paid.{' '}
        {l.developed < year + 2 ? 'Provisional results' : 'Three-year review'}
      </p>
      <div className="gm-filters">
        <select aria-label="Class" value={year} onChange={(e) => set(+e.target.value)}>
          {Array.from(new Set(l.transactions.filter((t) => t.type === 'bought').map((t) => t.season))).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select aria-label="Rank by" value={sort} onChange={(e) => order(e.target.value)}>
          {['Value', 'Busts', 'Price', 'WAR'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <Grid
        headers={['Player', 'Team', 'Paid', 'M', 'WAR', 'Titles', 'Value', 'Grade']}
        rows={rows.map((x) => [
          <PName p={x.p} onOpen={props.onPlayer} />,
          x.t.teamId,
          formatCr(x.cost),
          x.w.games,
          x.w.total.toFixed(2),
          x.rings,
          x.value.toFixed(2),
          x.value > 2 ? 'A' : x.value > 1 ? 'B' : x.value >= 0 ? 'C' : x.value > -0.75 ? 'D' : 'F',
        ])}
      />
    </section>
  );
}
