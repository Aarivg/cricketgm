import { academyBoard } from '../../../shared/dynasty/academy.ts';
import { WorldLink } from './WorldPage.tsx';
import { PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { seasonProgress } from '../../../shared/dynasty/season.ts';
import { useState } from 'react';
import {
  affiliateProgress,
  clubsFor,
  localScout,
  pendingRight,
  promotionBoard,
} from '../../../shared/dynasty/affiliate.ts';
import { delegated, loanPlan } from '../../../shared/dynasty/office.ts';
import { tours, tour } from '../../../shared/dynasty/tours.ts';
import { freeAgentMarket } from '../../../shared/dynasty/freeAgents.ts';
import { formatCr } from '../../../shared/money.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { AdvancedAffiliate } from './AdvancedAffiliate.tsx';
import { PName } from './parts.tsx';

type Props = { l: League; game: DynastyGame; onPlayer: (id: string) => void };
const roles = { BAT: 'batter', AR: 'all-rounder', WK: 'wicketkeeper', SPIN: 'spinner', PACE: 'pace bowler' };
function Setup({ l, game }: Props) {
  const [index, pick] = useState(0);
  const [club, set] = useState(clubsFor(0)[0]!);
  const [help, enable] = useState(true);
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
        <label>
          <input type="checkbox" checked={help} onChange={(e) => enable(e.target.checked)} /> Automatically
          loan one unused prospect for free
        </label>
        <p className="muted">
          The club stays with <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink> for the whole career. You can
          change loan settings anytime.
        </p>
        {confirm ? (
          <div className="gm-filters">
            <strong>Keep {club} for this career?</strong>
            <button className="btn btn-main" onClick={() => game.affiliate(index, club, help)}>
              Confirm ownership
            </button>
            <button className="btn btn-line" onClick={() => review(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-main" onClick={() => review(true)}>
            Choose affiliate
          </button>
        )}
      </div>
      <p className="muted">Optional. You can keep playing without an affiliate.</p>
    </section>
  );
}
export function Network(props: Props) {
  const { l, game, onPlayer } = props;
  const [advanced, show] = useState(false);
  const [confirm, review] = useState('');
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
  const signed = moves.find((m) => m.kind === 'promotion' && !m.source?.startsWith('youth-'));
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
  const pending = pendingRight(l);
  const best =
    pending ??
    (!signed && market.open
      ? promotionBoard(l)
          .filter((r) => r.p && !r.issue && !r.rival && r.salary <= market.purse)
          .sort(
            (x, y) =>
              Number(!!y.bid) - Number(!!x.bid) ||
              localScout(l, y.member).low - localScout(l, x.member).low ||
              x.salary - y.salary,
          )[0]
      : undefined);
  const candidate = best?.p;
  const offer = best && best.member.id + '-' + best.salary;
  const years = best && l.rights?.[best.member.id]?.year === l.season ? l.rights[best.member.id]!.years : 1;
  const rating = best && localScout(l, best.member);
  return (
    <section className="affiliate-home">
      <div className="affiliate-row">
        <h2>
          {a.club} <small>· {tours[a.index]}</small>
        </h2>
        <span>{pending ? 'Rival offer to review' : 'No action needed'}</span>
      </div>
      <p className="muted">Your coach runs matches, the squad and local transfers as you advance the IPL.</p>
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
          <h3>Develop your players</h3>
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
      <section className="gm-panel">
        <div className="affiliate-row">
          <h3>
            {pending
              ? 'Match a rival offer'
              : signed
                ? 'Promoted to ' + l.userTeam
                : 'Sign for ' + l.userTeam}
          </h3>
          <small>{signed ? 'Senior signing used' : formatCr(market.purse) + ' available'}</small>
        </div>
        {signed && !pending ? (
          <p>
            <PName p={l.players[signed.id]!} onOpen={onPlayer} /> joined your IPL squad. Your next senior
            signing opens next season.
          </p>
        ) : best && candidate && rating ? (
          <>
            <div className="affiliate-row">
              <div>
                <strong>
                  <PlayerLink id={candidate.id}>{best.member.name}</PlayerLink>
                </strong>{' '}
                · {roles[candidate.role]} · Scout rating {rating.low}–{rating.high}
                <p>
                  {best.member.games
                    ? best.member.games +
                      ' matches · ' +
                      best.member.runs +
                      ' runs · ' +
                      best.member.wickets +
                      ' wickets'
                    : 'No affiliate matches yet'}
                </p>
              </div>
              <div className="gm-filters">
                {(!pending || pending.canMatch) &&
                  (confirm === offer ? (
                    <>
                      <button
                        className="btn btn-main"
                        onClick={() => {
                          game.promote(best.member.id, best.salary);
                          review('');
                        }}
                      >
                        Confirm {formatCr(best.salary)}
                        {years === 2 ? ' × 2 years' : ''}
                      </button>
                      <button className="btn btn-line" onClick={() => review('')}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-main" onClick={() => review(offer!)}>
                      {pending ? 'Match' : 'Promote'} · {formatCr(best.salary)}
                      {years === 2 ? ' × 2 years' : ''}
                    </button>
                  ))}
                {pending && (
                  <button className="btn btn-line" onClick={() => game.pass(pending.id)}>
                    Pass
                  </button>
                )}
              </div>
            </div>
            <small>
              {pending
                ? pending.rival +
                  ' bid ' +
                  formatCr(pending.salary) +
                  '. Decide before round ' +
                  pending.deadline +
                  ' ends. ' +
                  (!pending.canMatch
                    ? (signed ? 'Promotion already used' : pending.issue || 'Insufficient purse') + '. '
                    : '') +
                  'Your club receives 10% if the player signs elsewhere.'
                : (best.bid ? 'Agent counteroffer. ' : 'Top eligible player by scouting estimate. ') +
                  'One senior signing each season. Academy promotions are separate.'}
            </small>
          </>
        ) : (
          <p>
            {!market.open
              ? 'Signings open during the IPL regular season.'
              : market.slots <= 0
                ? 'Your IPL squad is full.'
                : market.overseasSlots <= 0
                  ? 'No overseas slots left.'
                  : 'No eligible player fits your remaining budget and squad today.'}
          </p>
        )}
        <p>
          <label>
            <input type="checkbox" checked={!!a.autoPass} onChange={(e) => game.autoPass(e.target.checked)} />{' '}
            Automatically pass on new rival bids
          </label>
        </p>
        <small>
          Rivals can sign players without pausing your game. You still decide active negotiations.
        </small>
      </section>
      <button className="linkish" aria-expanded={advanced} onClick={() => show(!advanced)}>
        {advanced ? 'Hide advanced options' : 'All players, negotiations & club settings'}
      </button>
      {advanced && <AdvancedAffiliate {...props} />}
    </section>
  );
}
