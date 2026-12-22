import { trajectory } from '../../../shared/dynasty/potential.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PeerGraph,PName } from './parts.tsx';
import { useState } from 'react';
export function GrowthCurves(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [id, pick] = useState('');
  const [age, set] = useState(23);
  return (
    <section className="gm-panel">
      <h2>Age comparisons</h2>
      <select value={id} onChange={(e) => pick(e.target.value)}>
        <option value="">Select career</option>
        {Object.values(l.players)
          .filter((p) => p.progress.length)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
      {l.players[id]&&<PeerGraph l={l} p={l.players[id]}/>}
      {l.players[id] && (
        <Grid
          headers={['Age', 'OVR', 'Role percentile', 'Closest career', 'Comparison']}
          rows={trajectory(l, l.players[id]!).map((x) => [
            x.age,
            x.rating,
            x.percentile ?? '—',
            x.peer ?? '—',
            <div>
              <meter value={x.rating} max={100} />
              <br />
              <meter value={x.comparison ?? 0} max={100} /> {x.comparison}
            </div>,
          ])}
        />
      )}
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
