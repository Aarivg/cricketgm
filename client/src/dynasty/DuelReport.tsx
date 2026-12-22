import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { useState } from 'react';
export function DuelReport(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const batters = Object.values(l.players)
      .filter((p) => p.duels)
      .sort((a, b) => a.name.localeCompare(b.name)),
    [id, set] = useState(batters[0]?.id ?? '');
  return (
    <section className="gm-panel">
      <h2>Head to head</h2>
      <select aria-label="Batter" value={id} onChange={(e) => set(e.target.value)}>
        {batters.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <Grid
        headers={['Bowler', 'Balls', 'Runs', 'Out', 'SR']}
        rows={Object.entries(l.players[id]?.duels ?? {}).map(([q, [b, r, w]]) => [
          l.players[q]?.name,
          b,
          r,
          w,
          +((100 * r) / b).toFixed(1),
        ])}
      />
    </section>
  );
}
