import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { wins } from '../../../shared/dynasty/wins.ts';
import { useState } from 'react';

export function Impact(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [year, set] = useState(l.season);
  const rows = Object.values(l.players)
    .map((p) => ({ p, ...wins(p.seasons.filter((s) => !year || s.season === year)) }))
    .filter((x) => x.games)
    .sort((a, b) => b.total - a.total);
  return (
    <section>
      <h2>Wins above replacement</h2>
      <div className="gm-filters">
        <select aria-label="Period" value={year} onChange={(e) => set(+e.target.value)}>
          <option value="0">Career</option>
          {Array.from(new Set([l.season, ...l.history.map((h) => h.season)])).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </div>
      <p>
        Estimated T20 wins. Replacement batting scores 1.25 runs per ball and loses a wicket every 17 balls.
        Replacement bowling concedes 1.55 per ball and strikes every 24 balls. One wicket is worth 9 runs, one
        extra catch 2 runs and 65 runs one win.
      </p>
      <Grid
        headers={[
          'Player',
          'M',
          'Bat WAR',
          'Bowl WAR',
          'Field WAR',
          'WAR',
          'Runs above replacement',
          '₹ Cr / win',
        ]}
        rows={rows.map((x) => [
          <PName p={x.p} onOpen={props.onPlayer} />,
          x.games,
          ...[x.bat, x.bowl, x.field, x.total].map((n) => n.toFixed(2)),
          Math.round(x.total * 65),
          x.total > 0 && x.pay ? (x.pay / 100 / x.total).toFixed(2) : '—',
        ])}
      />
    </section>
  );
}
