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
    .map((p) => {
      const lines = p.seasons.filter((s) => !year || s.season === year);
      const sum = (k: 'balls' | 'runs' | 'bowlBalls' | 'conceded') => lines.reduce((n, s) => n + s[k], 0);
      return {
        p,
        ...wins(lines),
        balls: sum('balls'),
        runs: sum('runs'),
        bb: sum('bowlBalls'),
        runsAgainst: sum('conceded'),
      };
    })
    .filter((x) => x.games)
    .sort((a, b) => b.total - a.total);
  const sum = (k: 'balls' | 'runs' | 'bb' | 'runsAgainst') => rows.reduce((n, s) => n + s[k], 0);
  const rate = sum('runs') / sum('balls'),
    economy = sum('runsAgainst') / sum('bb');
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
        extra catch 2 runs and 65 runs one win. WPA estimates how much each ball changes the chance of winning.
        First innings uses projected runs against par. Chase WPA sums estimated changes in win probability from
        balls, wickets and runs needed. Clutch counts the last five overs when the chasing side had a 20–80% chance
        before the ball. Both cover matches played since tracking began. SR+ and Econ+ compare strike rate and
        bowling economy to the selected league average (100). Higher is better.
      </p>
      <Grid
        headers={[
          'Player',
          'M',
          'Total WPA',
          'First innings',
          'Chase WPA',
          'Clutch',
          'SR+',
          'Econ+',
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
          x.tracked ? (x.wpa + x.first).toFixed(2) : '—',
          x.tracked ? x.first.toFixed(2) : '—',
          x.tracked ? x.wpa.toFixed(2) : '—',
          x.tracked ? x.clutch.toFixed(2) : '—',
          x.balls && rate ? Math.round((100 * x.runs) / x.balls / rate) : '—',
          x.runsAgainst && economy ? Math.round((100 * economy * x.bb) / x.runsAgainst) : '—',
          ...[x.bat, x.bowl, x.field, x.total].map((n) => n.toFixed(2)),
          Math.round(x.total * 65),
          x.total > 0 && x.pay ? (x.pay / 100 / x.total).toFixed(2) : '—',
        ])}
      />
    </section>
  );
}
