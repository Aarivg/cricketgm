import { Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { autoPick } from '../../../shared/dynasty/lineup.ts';
export function ClubGreats(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [team, set] = usePageState('ClubGreats.team', l.userTeam);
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
      <h3>Retirement ceremonies</h3>
      {Object.entries(l.jerseys?.[team] ?? {})
        .filter(([, q]) => q.retired)
        .map(([id, q]) => (
          <p key={id}>
            {q.retired} · <TeamLink id={team}>{team}</TeamLink> retire #{q.number} in honour of <PlayerLink id={id}>{l.players[id]?.name}</PlayerLink>
          </p>
        ))}
      {team === l.userTeam && (
        <details>
          <summary>Assign or retire a number</summary>
          {Object.values(l.players)
            .filter((p) => p.contract?.teamId === team || (p.retired && numbers.has(p.id)))
            .map((p) => (
              <form
                key={p.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  props.game.jersey(p.id, Number(new FormData(e.currentTarget).get('number')), !!p.retired);
                }}
              >
                <PlayerLink id={p.id}>{p.name}</PlayerLink>{' '}
                <input
                  name="number"
                  type="number"
                  min={1}
                  max={99}
                  required
                  defaultValue={l.jerseys?.[team]?.[p.id]?.number}
                />
                <button disabled={!!l.jerseys?.[team]?.[p.id]?.retired} className="btn btn-line">
                  {p.retired ? 'Retire permanently' : 'Assign'}
                </button>
              </form>
            ))}
        </details>
      )}
      <h3>Greatest XI</h3>
      <p><Mentions>{xi.map((id) => l.players[id]?.name).join(' · ') || 'Awaiting a complete eligible XI'}</Mentions></p>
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
          l.jerseys?.[team]?.[p.id] ? '#' + l.jerseys[team]![p.id]!.number : '—',
        ])}
      />
    </section>
  );
}
