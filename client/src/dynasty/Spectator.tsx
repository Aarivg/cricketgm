import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { useState } from 'react';
export function Spectator(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [years, set] = useState(1);
  return (
    <section className="gm-panel">
      <h2>Spectator mode</h2>
      <p>
        Delegate lineups, retention, drafts and auctions. Each completed season replaces the current save. Export a
        backup first if you want to return.
      </p>
      <div className="gm-filters">
        <select aria-label="Seasons" value={years} onChange={(e) => set(+e.target.value)}>
          {[1, 2, 3, 5, 10].map((n) => (
            <option key={n} value={n}>
              {n} seasons
            </option>
          ))}
        </select>
        {props.game.view.busy ? (
          <button className="btn btn-line" onClick={props.game.stopSim}>
            Stop after season
          </button>
        ) : (
          <button
            className="btn btn-main"
            disabled={!!props.game.view.live || (l.phase === 'recap' && l.season >= l.rules.finalSeason)}
            onClick={() => void props.game.observe(years)}
          >
            Simulate and save
          </button>
        )}
      </div>
      <Grid
        headers={['Season', 'Winner', 'Runner-up']}
        rows={[...l.history].reverse().map((h) => [h.season, h.champion, h.runnerUp])}
      />
    </section>
  );
}
