import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { useState } from 'react';
import { newcomersFor, LAST_INTAKE } from '../../../shared/dynasty/newcomers.ts';
import { worldIntake } from '../../../shared/dynasty/worldPlayers.ts';
import { domestic } from '../../../shared/dynasty/development.ts';
import { Grid } from './Grid.tsx';

import { PlayerLink } from './LeagueLinks.tsx';
export function YouthWatch(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [age, set] = useState(23);
  const season = l.season + 1,
    known = Object.values(l.players);
  const pool =
    season > LAST_INTAKE
      ? []
      : [
          ...newcomersFor(season, l.rules.newcomers.perSeason, known, l.seed, l.rules.newcomers.indianPerSeason),
          ...(l.rules.ipl ? worldIntake(season, known, l.seed) : []),
        ];
  return (
    <section>
      <h2>Next intake · {season}</h2>
      <p>
        Track projected entrants before registration. Simulated development results for the past three years cover
        eligible U19 and U23 seasons. Star a player to carry him into your auction watch list.
      </p>
      <div className="gm-filters">
        <select aria-label="Youth level" value={age} onChange={(e) => set(+e.target.value)}>
          <option value={19}>Under 19</option>
          <option value={23}>Under 23</option>
        </select>
      </div>
      <Grid
        headers={[
          'Prospect',
          'Nation',
          'Role',
          'Age',
          ...[-2, -1, 0].map((i) => String(l.season + i) + ' runs / wkts'),
        ]}
        rows={pool
          .filter((p) => p.age - 1 < age)
          .map((p) => [
            <span><button aria-label={"Shortlist "+p.name} className="linkish" onClick={() => props.game.shortlist(p.id)}>
              {l.shortlist?.includes(p.id) ? '★' : '☆'}</button> <PlayerLink id={p.id}>{p.name}</PlayerLink></span>,
            p.country,
            p.role,
            p.age - 1,
            ...[3, 2, 1].map((back) => {
              const a = p.age - back;
              if (a < 15) return '—';
              const line = domestic({ ...p, age: a }, season - back, l.seed).find(
                (x) => x.event === (a < 19 ? 'U19' : p.overseas ? 'First class' : 'State T20'),
              );
              return line ? line.runs + ' / ' + line.wickets : '—';
            }),
          ])}
      />
    </section>
  );
}
