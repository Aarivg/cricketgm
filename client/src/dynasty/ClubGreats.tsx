import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { useState } from 'react';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { autoPick } from '../../../shared/dynasty/lineup.ts';
export function ClubGreats(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [team, set] = useState(l.userTeam);
  const pool = Object.values(l.players)
    .flatMap((p) => {
      const lines = p.seasons.flatMap(clubLines).filter((s) => s.teamId === team);
      if (!lines.length) return [];
      const points = lines.reduce((n, s) => n + s.runs + 22 * s.wkts, 0);
      return [
        {
          ...p,
          points,
          form: 0,
          onLoan: false,
          injury: null,
          availableAfter: null,
          bat: p.bat ? points / 100 : 0,
          bowl: p.bowl ? points / 100 : 0,
        },
      ];
    })
    .sort((a, b) => b.points - a.points);
  const numbers = new Map(
    pool
      .filter((p) => p.retired && p.points >= 3000)
      .sort((a, b) => a.retired! - b.retired! || a.id.localeCompare(b.id))
      .map((p, i) => [p.id, i + 1]),
  );
  const xi = autoPick(pool, l.rules, null) ?? [];
  return (
    <section className="gm-panel">
      <h2>Franchise legends</h2>
      <select aria-label="Team" value={team} onChange={(e) => set(e.target.value)}>
        {Object.keys(l.teams).map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <h3>Greatest XI</h3>
      <p>{xi.map((id) => l.players[id]?.name).join(' · ') || 'Awaiting a complete eligible XI'}</p>
      <p>
        Honorary numbers commemorate retired players with 3,000 club points. Each run earns one point and each
        wicket earns 22.
      </p>
      <Grid
        headers={['Player', 'Role', 'Points', 'Honorary number']}
        rows={pool.map((p) => [
          <PName p={l.players[p.id]!} onOpen={props.onPlayer} />,
          p.role,
          p.points,
          p.retired && p.points >= 3000 ? '#' + numbers.get(p.id) : '—',
        ])}
      />
    </section>
  );
}
