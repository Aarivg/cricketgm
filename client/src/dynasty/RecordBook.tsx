import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';

export function RecordBook(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const fields = ['runs', 'wkts', 'hs', 'bestW', 'fours', 'sixes', 'catches', 'm', 'rate', 'economy'] as const;
  const [metric, set] = useState<(typeof fields)[number]>('runs'),
    [year, yearSet] = useState(0),
    [team, club] = useState('');
  const rows = Object.values(l.players)
    .flatMap((p) =>
      p.seasons
        .filter((s) => (!year || s.season === year) && (!team || s.teamId === team))
        .map((s) => {
          const value =
            metric === 'rate'
              ? s.balls >= 100
                ? (100 * s.runs) / s.balls
                : 0
              : metric === 'economy'
                ? s.bowlBalls >= 120
                  ? (6 * s.conceded) / s.bowlBalls
                  : 0
                : (s[metric] ?? 0);
          return { p, s, value };
        }),
    )
    .filter((x) => x.value > 0)
    .sort((a, b) => (metric === 'economy' ? a.value - b.value : b.value - a.value))
    .slice(0, 100);
  return (
    <section>
      <h2>Record book · Top 100 seasons</h2>
      <div className="gm-filters">
        <select aria-label="Record" value={metric} onChange={(e) => set(e.target.value as typeof metric)}>
          {fields.map((f, i) => (
            <option key={f} value={f}>
              {
                [
                  'Runs',
                  'Wickets',
                  'Highest score',
                  'Best spell wickets',
                  'Fours',
                  'Sixes',
                  'Catches',
                  'Appearances',
                  'Strike rate (100 balls)',
                  'Economy (20 overs)',
                ][i]
              }
            </option>
          ))}
        </select>
        <select aria-label="Season" value={year} onChange={(e) => yearSet(+e.target.value)}>
          <option value="0">All years</option>
          {Array.from(new Set([l.season, ...l.history.map((h) => h.season)])).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select aria-label="Team" value={team} onChange={(e) => club(e.target.value)}>
          <option value="">All teams</option>
          {Object.keys(l.teams).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <Grid
        headers={['Player', 'Rank', 'Season', 'Last team', 'M', 'Value']}
        rows={rows.map(({ p, s, value }, i) => [
          <PName p={p} onOpen={props.onPlayer} />,
          i + 1,
          s.season,
          s.teamId,
          s.m,
          +value.toFixed(2),
        ])}
      />
    </section>
  );
}
