import { academyBoard } from '../../../shared/dynasty/academy.ts';
import { WorldLink } from './WorldPage.tsx';
import { PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { seasonProgress } from '../../../shared/dynasty/season.ts';
import { useState } from 'react';
import { affiliateProgress, clubsFor } from '../../../shared/dynasty/affiliate.ts';
import { delegated, loanPlan } from '../../../shared/dynasty/office.ts';
import { tours, tour } from '../../../shared/dynasty/tours.ts';
import { freeAgentMarket } from '../../../shared/dynasty/freeAgents.ts';
import { formatCr } from '../../../shared/money.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { PName } from './parts.tsx';

type Props = { l: League; game: DynastyGame; onPlayer: (id: string) => void };
const roles = { BAT: 'batter', AR: 'all-rounder', WK: 'wicketkeeper', SPIN: 'spinner', PACE: 'pace bowler' };
function Setup({ l, game }: Props) {
  const [index, pick] = useState(0);
  const [club, set] = useState(clubsFor(0)[0]!);
  const [confirm, review] = useState(false);
  return (
    <section className="affiliate-home">
      <h2>Choose your academy</h2>
      <p>
        Choose one overseas club. Its coach runs the team while you play the IPL. Your under-25s play here and
        develop until you promote them to <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink>.
      </p>
      <div className="gm-panel">
        <div className="gm-filters">
          <label>
            League{' '}
            <select
              aria-label="Competition"
              value={index}
              onChange={(e) => {
                const n = +e.target.value;
                pick(n);
                set(clubsFor(n)[0]!);
                review(false);
              }}
            >
              {tours.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Club{' '}
            <select
              aria-label="Affiliate club"
              value={club}
              onChange={(e) => {
                set(e.target.value);
                review(false);
              }}
            >
              {clubsFor(index).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted">The academy stays with your club for this career.</p>
        {confirm ? (
          <div className="gm-filters">
            <strong>Keep {club} for this career?</strong>
            <button className="btn btn-main" onClick={() => game.affiliate(index, club, false)}>
              Confirm academy
            </button>
            <button className="btn btn-line" onClick={() => review(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-main" onClick={() => review(true)}>
            Choose academy
          </button>
        )}
      </div>
      <p className="muted">Optional. You can keep playing without an academy.</p>
    </section>
  );
}
export function Network(props: Props) {
  const { l, game, onPlayer } = props;
  const a = l.affiliate;
  if (!a) return <Setup {...props} />;
  if (a.owner !== l.userTeam)
    return (
      <p>
        <WorldLink competition={a.index} year={l.season} entity="club" id={a.club}>
          {a.club}
        </WorldLink>{' '}
        belongs to <TeamLink id={a.owner} />. You have no affiliate duties at{' '}
        <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink>.
      </p>
    );
  const academy = academyBoard(l);
  const automatic = delegated(l, 'affiliate');
  const moves = a.moves.filter((m) => m.season === l.season);
  const loans = moves.filter((m) => m.kind === 'loan' && m.end === undefined && l.players[m.id]?.onLoan);
  const market = freeAgentMarket(l, true);
  const current = tour(a.index, l.seed, l.season, affiliateProgress(l), a);
  const plan = market.open && loans.length < 2 && (!automatic || !loans.length) ? loanPlan(l) : undefined;
  const returned = moves.find((m) => m.kind === 'loan' && m.end !== undefined);
  const scheduled =
    automatic &&
    plan &&
    !loans.length &&
    !moves.some((m) => m.kind === 'loan') &&
    seasonProgress(l.fixtures).completed <= 2 &&
    !Object.values(l.players).some((p) => p.contract?.teamId === l.userTeam && p.injury);
  return (
    <section className="affiliate-home">
      <div className="affiliate-row">
        <h2>
          {a.club} <small>· {tours[a.index]}</small>
        </h2>
      </div>
      <p className="muted">
        Your academy plays automatically. Only you can promote these players. Other clubs cannot bid for them.
      </p>
      <section className="gm-panel">
        <div className="affiliate-row">
          <h3>Under-25 academy</h3>
          <small>
            {formatCr(market.purse)} available · {market.slots} squad spots · {market.overseasSlots} overseas
            spots
          </small>
        </div>
        {academy.length ? (
          <>
            <p>
              Match time and performances improve ratings. Promote any number for ₹30L each before they turn
              25.
            </p>
            <div style={{ overflowX: 'auto' }}>
              <table className="academy-table">
                <thead>
                  <tr>
                    {['Player', 'Role', 'Age', 'OVR', 'Gain', 'POT', 'Mat', 'Runs', 'Wkts', ''].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {academy.map(({ p, member, ovr, growth, salary, queue, queued, issue }) => (
                    <tr key={p.id}>
                      <td>
                        <WorldLink competition={a.index} year={l.season} entity="player" id={p.id}>
                          {p.name}
                        </WorldLink>{' '}
                        <small>{p.country}</small>
                      </td>
                      <td>{p.role}</td>
                      <td>{p.age}</td>
                      <td>
                        <strong>{ovr}</strong>
                      </td>
                      <td>+{growth}</td>
                      <td>{p.potential}</td>
                      <td>{member.games}</td>
                      <td>{member.runs}</td>
                      <td>{member.wickets}</td>
                      <td>
                        <button
                          className="btn btn-line"
                          disabled={!!issue}
                          onClick={() => game.promote(p.id, salary)}
                        >
                          {issue ||
                            (queue
                              ? queued
                                ? 'Cancel request'
                                : 'Queue promotion'
                              : 'Promote · ' + formatCr(salary))}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small>
              Estimated ages · Gain since joining · Match stats this season.{' '}
              {academy[0]?.queue
                ? 'Queued players sign after the auction if space and funds remain.'
                : 'Contracts last up to two seasons or until the next mega auction.'}
            </small>
          </>
        ) : (
          <p>
            No eligible prospects left this season. Vacancies refill from the real youth pool when available.
          </p>
        )}
        {moves
          .filter((m) => m.kind === 'promotion' && m.source?.startsWith('youth-'))
          .map((m) => (
            <p key={m.id}>
              <PlayerLink id={m.id}>{m.name}</PlayerLink> promoted to {l.userTeam}.
            </p>
          ))}
      </section>
      <section className="gm-panel">
        <div className="affiliate-row">
          <h3>Academy loans</h3>
          <label>
            <input type="checkbox" checked={automatic} onChange={(e) => game.loanHelp(e.target.checked)} />{' '}
            Automatic loans
          </label>
        </div>
        {loans.map((m) => {
          const stats = current.roster.find((p) => p.id === 'loan-' + m.id);
          const fee = Math.max(0, (m.minimum ?? 0) - (stats?.games ?? 0)) * 5;
          return (
            <div key={m.id} className="affiliate-row">
              <div>
                <PName p={l.players[m.id]!} onOpen={onPlayer} />
                <p>
                  {stats?.games ?? 0} matches · {stats?.runs ?? 0} runs · {stats?.wickets ?? 0} wickets
                </p>
              </div>
              <button
                className="btn btn-line"
                disabled={fee > l.career.budget}
                onClick={() => game.recall(m.id)}
              >
                Recall to {l.userTeam}
                {fee ? ' · ' + formatCr(fee) : ''}
              </button>
            </div>
          );
        })}
        {plan ? (
          <div className="affiliate-row">
            <div>
              <PName p={plan.player} onOpen={onPlayer} /> · {plan.player.age} · {roles[plan.player.role]}
              <p>
                {scheduled
                  ? 'Staff plan a free loan when you advance.'
                  : 'Outside your next XI with no games this season.'}
              </p>
            </div>
            {!scheduled && (
              <button className="btn btn-line" onClick={() => game.quickLoan(plan.player.id)}>
                Send on loan · Free
              </button>
            )}
          </div>
        ) : (
          !loans.length && (
            <p>
              {!market.open
                ? 'Loans open during the IPL regular season.'
                : returned
                  ? returned.name + ' is back with ' + l.userTeam + '.'
                  : 'No unused player aged 23 or younger can safely go on loan right now.'}
            </p>
          )
        )}
        <small>
          {automatic ? 'Staff can recall players for injury cover. ' : ''}Loaned players get development
          credit for matches here. Recall them to play in the IPL.
        </small>
      </section>
    </section>
  );
}
