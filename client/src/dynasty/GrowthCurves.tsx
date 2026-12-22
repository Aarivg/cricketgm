import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
export function GrowthCurves(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [age, set] = useState(23);
  return (
    <section className="gm-panel">
      <h2>Age comparisons</h2>
      <label>
        Age <input type="number" min={16} max={50} value={age} onChange={(e) => set(+e.target.value)} />
      </label>
      <Grid
        headers={['Player', 'Role', 'Season', 'Before', 'After', 'Change', 'Trend']}
        rows={Object.values(l.players).flatMap((p) =>
          p.progress
            .filter((x) => p.age - ((p.retired ?? l.season) - x.season) === age)
            .map((x) => [
              <PName p={p} onOpen={props.onPlayer} />,
              p.role,
              x.season,
              x.from,
              x.to,
              x.to - x.from,
              <meter min={0} max={100} value={x.to} />,
            ]),
        )}
      />
    </section>
  );
}
