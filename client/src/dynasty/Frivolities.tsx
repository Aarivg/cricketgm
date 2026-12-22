import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
import { wins } from '../../../shared/dynasty/wins.ts';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';

export function Frivolities(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [mode, set] = useState('GOAT'),
    [weights, update] = useState([1, 2, 1]);
  const people = Object.values(l.players).filter((p) => p.seasons.length);
  const top = people
    .map((p) => {
      const titles = l.history.filter((h) =>
        p.seasons.some((s) => s.season === h.season && clubLines(s).some((c) => c.teamId === h.champion && c.m)),
      ).length;
      const total = wins(p.seasons).total,
        peak = Math.max(...p.seasons.map((s) => wins([s]).total));
      return { p, total, peak, titles, score: total * weights[0]! + peak * weights[1]! + titles * weights[2]! };
    })
    .filter((x) => mode !== 'Ringless' || !x.titles)
    .sort((a, b) => b.score - a.score);
  const teams = l.history
    .flatMap((h) => h.table.map((t) => ({ ...t, year: h.season, title: t.teamId === h.champion })))
    .sort((a, b) => b.wins / b.played - a.wins / a.played || b.nrr - a.nrr);
  const seasons = people
    .flatMap((p) => p.seasons.map((s) => ({ p, s, value: wins([s]).total })))
    .sort((a, b) => b.value - a.value);
  return (
    <section>
      <h2>Frivolities</h2>
      <div className="gm-tabs">
        {[
          'GOAT',
          'Ringless',
          'Best seasons',
          'Best teams',
          'Worst teams',
          'Champions',
          'Top seeds without titles',
        ].map((x) => (
          <button key={x} aria-pressed={mode === x} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      {mode === 'GOAT' || mode === 'Ringless' ? (
        <>
          <div className="gm-filters">
            {['Career WAR', 'Peak WAR', 'Titles'].map((x, i) => (
              <label key={x}>
                {x} ×{' '}
                <input
                  type="number"
                  style={{ width: 72 }}
                  value={weights[i]}
                  onChange={(e) => update(weights.map((v, j) => (i === j ? +e.target.value : v)))}
                />
              </label>
            ))}
          </div>
          <Grid
            headers={['Player', 'Career WAR', 'Peak WAR', 'Titles', 'Score']}
            rows={top.map((x) => [
              <PName p={x.p} onOpen={props.onPlayer} />,
              x.total.toFixed(2),
              x.peak.toFixed(2),
              x.titles,
              x.score.toFixed(2),
            ])}
          />
        </>
      ) : mode === 'Best seasons' ? (
        <Grid
          headers={['Player', 'Year', 'Runs', 'Wickets', 'WAR']}
          rows={seasons.map((x) => [
            <PName p={x.p} onOpen={props.onPlayer} />,
            x.s.season,
            x.s.runs,
            x.s.wkts,
            x.value.toFixed(2),
          ])}
        />
      ) : (
        <Grid
          headers={['Club', 'Year', 'W', 'L', 'NRR', 'Title']}
          rows={(mode === 'Worst teams' ? teams.reverse() : teams)
            .filter((x) =>
              mode === 'Champions'
                ? x.title
                : mode === 'Top seeds without titles'
                  ? x.rank === 1 && !x.title
                  : true,
            )
            .map((x) => [x.teamId, x.year, x.wins, x.losses, x.nrr.toFixed(3), x.title ? 'Yes' : '—'])}
        />
      )}
    </section>
  );
}
