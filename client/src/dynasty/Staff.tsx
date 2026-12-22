import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { staffRoles, candidates } from '../../../shared/dynasty/staff.ts';
import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { Grid } from './Grid.tsx';

export function Staff(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [role, set] = useState('Head coach');
  const current = l.career.staff?.[role];
  return (
    <section>
      <h2>Staff market</h2>
      <p>
        {formatCr(l.career.budget)} available. One-season contracts paid up front. Former players and their
        coaching roles are simulated. Dismissing staff does not refund wages.
      </p>
      <div className="gm-filters">
        <select value={role} aria-label="Staff role" onChange={(e) => set(e.target.value)}>
          {Object.keys(staffRoles).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {current && (
          <button className="btn btn-line" onClick={() => props.game.hire(role, '')}>
            Dismiss {current}
          </button>
        )}
      </div>
      <p>
        {role} · {staffRoles[role]} department bonus
      </p>
      <Grid
        headers={['Candidate', 'Level', 'Salary', '']}
        rows={candidates(l, role).map((c) => [
          c.name,
          c.level,
          formatCr(c.cost),
          <button
            className="btn btn-main"
            disabled={
              l.phase !== 'season' ||
              !!current ||
              l.career.budget < c.cost ||
              Object.values(l.career.staff ?? {}).includes(c.name)
            }
            onClick={() => props.game.hire(role, c.name)}
          >
            Hire
          </button>,
        ])}
      />
    </section>
  );
}
