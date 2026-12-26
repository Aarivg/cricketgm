import { register, eligibleRegister, INVITE_NOTE, INVITATIONS } from '../../../shared/dynasty/register.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { usePageState } from './useLeaguePage.ts';
import { PlayerLink } from './LeagueLinks.tsx';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

const nations = [...new Set(register.map((p) => p.country).filter(Boolean))].sort();
export function WorldScouting({ l, game }: { l: League; game: DynastyGame }) {
  const [query, search] = usePageState('register.query', '');
  const [nation, country] = usePageState('register.country', '');
  const [role, position] = usePageState('register.role', '');
  const [available, restrict] = usePageState('register.available', false);
  const eligible = new Set(eligibleRegister(l.season, Object.values(l.players)).map((p) => p.id));
  const remaining =
    INVITATIONS - l.transactions.filter((t) => t.season === l.season && t.note === INVITE_NOTE).length;
  const open = l.phase === 'offseason' && l.rules.ipl && !l.rules.format;
  const rows = register.filter(
    (p) =>
      (!nation || nation === p.country) &&
      (!role || role === p.role) &&
      (!available || eligible.has(p.id)) &&
      (p.name + ' ' + p.country + ' ' + p.event).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="gm-panel">
      <h2>World scouting</h2>
      <p>
        {register.length.toLocaleString('en-US')} real players from 2023–26 T20 scorecards. Ages and roles are
        estimates. Country shows a representative team when known.
      </p>
      {l.rules.ipl && !l.rules.format && (
        <p>
          {open
            ? remaining + ' of ' + INVITATIONS + ' invitations left. '
            : 'Invite up to ' + INVITATIONS + ' players during the offseason. '}
          Invitations add players to your shortlist and the public auction. Any team can bid.
        </p>
      )}
      <div className="gm-filters">
        <input
          type="search"
          aria-label="Search world scouting"
          placeholder="Player or competition"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Country" value={nation} onChange={(e) => country(e.target.value)}>
          <option value="">All countries</option>
          {nations.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select aria-label="Role" value={role} onChange={(e) => position(e.target.value)}>
          <option value="">All roles</option>
          {['BAT', 'WK', 'AR', 'PACE', 'SPIN'].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={available} onChange={(e) => restrict(e.target.checked)} /> Eligible
          only
        </label>
        <small>{rows.length} players</small>
      </div>
      <Grid
        headers={['Player', 'Country', 'Competition', 'Role', 'Age', 'Mat', 'Runs', 'Wkts', 'Registration']}
        rows={rows.map((p) => [
          l.players[p.id] ? <PlayerLink id={p.id}>{p.name}</PlayerLink> : <span>{p.name}</span>,
          p.country || '—',
          p.event,
          p.role,
          l.season - p.born,
          p.games,
          p.runs,
          p.wickets,
          l.players[p.id] ? (
            'Entered ' + l.players[p.id]!.joined
          ) : !eligible.has(p.id) ? (
            'Unavailable'
          ) : open ? (
            <button className="btn btn-line" disabled={!remaining} onClick={() => game.invite(p.id)}>
              Invite
            </button>
          ) : (
            'Unregistered'
          ),
        ])}
      />
      <small>
        Adapted from{' '}
        <a href="https://cricsheet.org/downloads/" target="_blank" rel="noreferrer">
          Cricsheet
        </a>{' '}
        under the{' '}
        <a href="https://opendatacommons.org/licenses/by/1-0/" target="_blank" rel="noreferrer">
          Open Data Commons Attribution License
        </a>
        .
      </small>
    </section>
  );
}
