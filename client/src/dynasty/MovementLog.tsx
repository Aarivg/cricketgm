import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { tours, tour } from '../../../shared/dynasty/tours.ts';
export function MovementLog(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [year, set] = useState(l.season);
  return (
    <section className="gm-panel">
      <h2>Movement log</h2>
      <select aria-label="Season" value={year} onChange={(e) => set(+e.target.value)}>
        {[...new Set([l.season, ...l.transactions.map((t) => t.season)])]
          .sort((a, b) => b - a)
          .map((y) => (
            <option key={y}>{y}</option>
          ))}
      </select>
      <Grid
        headers={['Competition', 'Player', 'Move', 'Club', 'Details']}
        rows={[
          ...l.transactions
            .filter((t) => t.season === year)
            .reverse()
            .map((t) => [
              'IPL',
              l.players[t.playerId]?.name,
              t.type,
              t.teamId,
              t.note ?? (t.amount ? formatCr(t.amount) : '—'),
            ]),
          ...(l.affiliate?.moves ?? [])
            .filter((m) => m.season === year)
            .map((m) => [
              'Affiliate',
              m.name,
              m.kind,
              l.affiliate?.club,
              m.end !== undefined ? 'Returned' : (m.duty ?? '—'),
            ]),
          ...tours.flatMap((t, i) =>
            year < 2028
              ? []
              : tour(i, l.seed, year, 0, l.affiliate).transfers.map((q) => [
                  t,
                  q.name,
                  'Transfer',
                  q.to,
                  'From ' + q.from,
                ]),
          ),
        ]}
      />
    </section>
  );
}
