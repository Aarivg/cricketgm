import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';

import { useState } from 'react';
import { playoffPlaces } from '../../../shared/dynasty/season.ts';
export function Constitution(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [upper, U] = useState(l.rules.tiers?.upper ?? []),
    [legs, L] = useState(l.rules.tiers?.rounds ?? 2);
  const [v, set] = useState([
      playoffPlaces(l),
      l.rules.lineup.maxOverseas,
      l.rules.purse.growthPerSeasonLakh,
      l.rules.auctionCycle.megaEverySeasons,
    ]),
    opts = [
      [4, 6, 8],
      [4, 5, 6, 7, 8],
      [0, 250, 500, 750, 1000],
      [2, 3, 4, 5],
    ];
  return (
    <section className="gm-panel">
      <h2>League rules</h2>
      <details>
        <summary>Restructure divisions</summary>
        <p>
          Check top-tier clubs. Leave all unchecked for one round-robin division. One club goes up and one down
          each year.
        </p>
        {Object.keys(l.teams).map((id) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={upper.includes(id)}
              onChange={() => U(upper.includes(id) ? upper.filter((x) => x !== id) : [...upper, id])}
            />
            {id}
          </label>
        ))}
        <select value={legs} onChange={(e) => L(+e.target.value)}>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n} legs
            </option>
          ))}
        </select>
        <button
          disabled={l.phase !== 'offseason' || !!l.rules.format}
          onClick={() => props.game.divide(upper, legs)}
        >
          Replace schedule format
        </button>
      </details>
      <label>
        <input
          type="checkbox"
          checked={!!l.rules.rain}
          disabled={l.phase !== 'offseason'}
          onChange={(e) => props.game.weather(e.target.checked)}
        />{' '}
        Rain interruptions · D/L Standard innings-break targets and reserve days
      </label>
      <p>
        Standard careers only, before offseason decisions. Growth recalculates the cap from the 2028 base. Custom
        limits override automatic changes.
      </p>
      <div className="gm-filters">
        {['Playoff places', 'Overseas XI', 'Annual growth (lakh)', 'Mega interval'].map((label, i) => (
          <label key={label}>
            {label}{' '}
            <select value={v[i]} onChange={(e) => set(v.map((x, j) => (i === j ? +e.target.value : x)))}>
              {[...new Set([v[i], ...opts[i]!])].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        ))}
        <button
          className="btn btn-main"
          disabled={
            l.phase !== 'offseason' ||
            !!l.rules.format ||
            !!l.decisions.retain.length ||
            !!l.decisions.release.length
          }
          onClick={() => props.game.policy(v[0] as 4 | 6 | 8, v[1]!, v[2]!, v[3]!)}
        >
          Apply rules
        </button>
      </div>
    </section>
  );
}
