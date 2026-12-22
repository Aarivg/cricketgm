import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { staffRoles, terms, candidates } from '../../../shared/dynasty/staff.ts';
import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { Grid } from './Grid.tsx';

export function Staff(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [role, set] = useState('Head coach');
  const [years, Y] = useState(1),
    [bid, B] = useState(0);
  const current = l.career.staff?.[role];
  return (
    <section>
      <h2>Staff market</h2>
      <p>
        {formatCr(l.career.budget)} available. Guaranteed contracts paid up front. Rivals sign staff at the first
        match. A zero bid uses the negotiated minimum. Former players and their coaching roles are simulated.
        Dismissing staff does not refund wages.
      </p>
      <div className="gm-filters">
        <select value={role} aria-label="Staff role" onChange={(e) => set(e.target.value)}>
          {Object.keys(staffRoles).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          Years{' '}
          <select value={years} onChange={(e) => Y(+e.target.value)}>
            {[1, 2, 3]
              .filter((n) => l.season + n - 1 <= l.rules.finalSeason)
              .map((n) => (
                <option key={n}>{n}</option>
              ))}
          </select>
        </label>
        <label>
          Annual offer (₹L) <input type="number" min="0" value={bid} onChange={(e) => B(+e.target.value)} />
        </label>
        {current && (
          <button className="btn btn-line" onClick={() => props.game.hire(role, '')}>
            Dismiss {current} · signed through {l.career.staffDeals?.[role]?.until ?? l.season}
          </button>
        )}
      </div>
      <p>
        {role} · {staffRoles[role]} department bonus
      </p>
      <Grid
        headers={['Candidate', 'Level', 'Ask / year', 'Top rival', 'Counter / year', 'Guaranteed', '']}
        rows={candidates(l, role).map((c) => {
          const { rival, floor } = terms(l, role, c.name, c.cost, years);
          return [
            c.name,
            c.level,
            formatCr(c.cost),
            rival ? rival.team + ' · ' + formatCr(rival.offer) : '—',
            formatCr(floor),
            formatCr((bid || floor) * years),
            <button
              className="btn btn-main"
              disabled={
                l.phase !== 'season' ||
                !!current ||
                l.career.budget < (bid || floor) * years ||
                Object.values(l.career.staff ?? {}).includes(c.name)
              }
              onClick={() => props.game.hire(role, c.name, years, bid || floor)}
            >
              Hire
            </button>,
          ];
        })}
      />
      <h3>Rival contracts</h3>
      <Grid
        headers={['Team', 'Coach', 'Role', 'Annual pay', 'Through']}
        rows={(l.hirings ?? [])
          .filter((h) => h.until >= l.season)
          .map((h) => [h.team, h.name, h.role, formatCr(h.pay), h.until])}
      />
    </section>
  );
}
