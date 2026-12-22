import { AffiliateOffice } from './AffiliateOffice.tsx';
import { Tour } from './Tour.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
import { foreignEvents, domestic } from '../../../shared/dynasty/development.ts';
import { seasonProgress } from '../../../shared/dynasty/season.ts';

export function WorldLeagues(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;

  const [year, set] = useState(l.season),
    [event, pick] = useState(foreignEvents[l.affiliate?.index ?? 0]!);
  const { completed, total } = seasonProgress(l.fixtures);
  const rows = Object.values(l.players)
    .flatMap((p) => {
      const lines =
        p.circuitHistory?.[year] ??
        (year === l.season && !p.contract && !p.retired && p.overseas && completed
          ? domestic(p, year, l.seed, completed, total, l.affiliate)
          : []);
      const line = lines.find((x) => x.event === event);
      return line ? [{ p, ...line }] : [];
    })
    .sort((a, b) => b.runs + b.wickets * 20 - a.runs - a.wickets * 20);
  return (
    <section>
      <h2>World leagues</h2>
      <p>
        Unsigned overseas players compete on the circuit. Simulated appearances build form and influence auction
        bids. Rankings value a wicket at 20 runs.
      </p>
      <div className="gm-filters">
        <select aria-label="Competition" value={event} onChange={(e) => pick(e.target.value)}>
          {foreignEvents.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Year" value={year} onChange={(e) => set(+e.target.value)}>
          {[l.season, ...l.history.map((x) => x.season).filter((x) => x !== l.season)].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {l.season >= 2027 && (
        <AffiliateOffice
          key={event}
          {...props}
          index={foreignEvents.indexOf(event)}
          year={year}
          jump={(i) => {
            set(l.season);
            pick(foreignEvents[i]!);
          }}
        />
      )}
      {year < 2027 ? (
        <p>Overseas scorecard coverage begins with the 2027 career.</p>
      ) : (
        <Tour
          affiliate={l.affiliate}
          fixed
          key={event + year}
          event={event}
          year={year}
          seed={l.seed}
          fraction={year === l.season ? completed / Math.max(1, total) : 1}
        />
      )}
      <Grid
        headers={['Player', 'Country', 'Games', 'Runs', 'SR', 'W', 'Econ']}
        rows={rows.map((x) => [
          <PName p={x.p} onOpen={props.onPlayer} />,
          x.p.country,
          x.games,
          x.runs,
          x.rate,
          x.wickets,
          x.economy || '—',
        ])}
      />
    </section>
  );
}
