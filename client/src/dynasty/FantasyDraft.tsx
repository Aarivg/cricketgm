import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { useState } from 'react';
import { draftRestriction, draftTag, fantasyBoard } from '../../../shared/dynasty/fantasy.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { store } from '../util.ts';
import { PName } from './parts.tsx';
import type { DynastyGame } from './game.ts';
import type { HubTab } from './Shell.tsx';

type Props = { l: League; game: DynastyGame; onPlayer: (id: string) => void; go: (id: HubTab) => void };
export function FantasyDraft(props: Props) {
  const { l, go, onPlayer } = props;
  const issue = draftRestriction(l);
  const history = l.transactions.filter((t) => t.note?.startsWith(draftTag));
  if (issue)
    return (
      <>
        <p>{issue}</p>
        <button className="btn btn-line" onClick={() => go(l.phase === 'auction' ? 'home' : 'roster')}>
          {l.phase === 'auction' ? 'Auction room' : 'Roster'}
        </button>
        {history.length > 0 && (
          <section>
            <h2>Draft history</h2>
            {history.map((t) => (
              <p key={t.season + t.playerId}>
                {t.season} · <Mentions>{t.note}</Mentions> · <TeamLink id={t.teamId}>{t.teamId}</TeamLink> · <PName p={l.players[t.playerId]!} onOpen={onPlayer} /> ·{' '}
                {formatCr(t.amount!)}
              </p>
            ))}
          </section>
        )}
      </>
    );
  return <Board key={l.revision} {...props} />;
}
function Board({ l, game, onPlayer, go }: Props) {
  const key = 'cricketgm.fantasy.' + l.id + '.' + l.season + '.' + l.userTeam;
  const [choices, set] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(store.get('local', key) ?? '[]');
      if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) {
        fantasyBoard(l, ids);
        return ids;
      }
    } catch {
      /* Outdated preview */
    }
    return [];
  });
  const [search, filter] = useState('');
  const [club, show] = useState(l.userTeam);
  const [confirmed, confirm] = useState(false);
  const { order, picks, available, round, salary } = fantasyBoard(l, choices);
  const choose = (ids: string[]) => {
    set(ids);
    store.set('local', key, ids.length ? JSON.stringify(ids) : null);
    filter('');
    confirm(false);
  };
  const done = !available.length;
  const visible = available.filter((p) =>
    (p.name + ' ' + p.role + ' ' + (p.overseas ? 'overseas' : 'domestic'))
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <p>
        Redraft contracted players in a snake draft. The order reverses each round. Each club keeps its current
        number of slots by role, overseas status and opening-day availability. Highest salaries go to the earliest
        picks.
      </p>
      <p>
        <strong>First round</strong> · <Mentions>{order.join(' → ')}</Mentions>
      </p>
      <section className="gm-panel">
        <h2 aria-live="polite"><Mentions>
          {done
            ? 'Review rosters'
            : l.userTeam +
              ' on the clock · Round ' +
              round +
              ' · Pick ' +
              (picks.length + 1) +
              ' · ' +
              formatCr(salary)}</Mentions>
        </h2>
        <p className="muted">Preview only until you apply. Return here before the first match to continue.</p>
        <div className="gm-filters">
          {!done && (
            <button
              className="btn btn-line"
              onClick={() =>
                choose(
                  fantasyBoard(l, choices, true)
                    .picks.filter((p) => p.team === l.userTeam)
                    .map((p) => p.player.id),
                )
              }
            >
              Auto-draft remaining
            </button>
          )}
          <button className="btn btn-line" disabled={!choices.length} onClick={() => choose(choices.slice(0, -1))}>
            Undo pick
          </button>
          <button className="btn btn-line" disabled={!choices.length} onClick={() => choose([])}>
            Reset preview
          </button>
        </div>
        {done ? (
          <>
            <p>
              Applying replaces every club’s contracts with one-season deals, resets lineups and clears saved
              trades, pending offers and player promises. This happens once per season. Export a backup first.
            </p>
            <button className="linkish" onClick={() => go('backup')}>
              League Data
            </button>
            <p>
              <label>
                <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} /> Replace
                all squads in this save
              </label>
            </p>
            <button
              className="btn btn-main"
              disabled={!confirmed}
              onClick={() => {
                if (game.fantasy(choices)) {
                  store.set('local', key, null);
                  go('roster');
                }
              }}
            >
              Apply fantasy draft
            </button>
          </>
        ) : (
          <>
            <input
              aria-label="Search eligible players"
              placeholder="Name, role or overseas"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <div className="fantasy-pool">
              <table>
                <thead>
                  <tr>
                    <th>Eligible player</th>
                    <th>Role</th>
                    <th>Age</th>
                    <th>OVR</th>
                    <th>Pick</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <PName p={p} onOpen={onPlayer} />
                      </td>
                      <td>
                        {p.role}
                        {p.overseas ? ' · OS' : ''}
                      </td>
                      <td>{p.age}</td>
                      <td>{overall(p)}</td>
                      <td>
                        <button
                          className="linkish"
                          aria-label={'Draft ' + p.name}
                          onClick={() => choose([...choices, p.id])}
                        >
                          Draft
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && <p>No eligible players match.</p>}
            </div>
          </>
        )}
      </section>
      <h2>Draft results</h2>
      <select aria-label="Show picks" value={club} onChange={(e) => show(e.target.value)}>
        <option value="">All teams</option>
        {order.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      {!picks.some((p) => !club || p.team === club) && <p>No selections yet.</p>}
      {picks.map(({ team, player, salary }, i) =>
        !club || team === club ? (
          <p key={player.id}>
            #{i + 1} · <TeamLink id={team}>{team}</TeamLink> · <PName p={player} onOpen={onPlayer} /> · {player.role} · {formatCr(salary)}
          </p>
        ) : null,
      )}
    </>
  );
}
