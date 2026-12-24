import { TeamLink } from './LeagueLinks.tsx';
import { useState } from 'react';
import { interview, board } from '../../../shared/dynasty/jobs.ts';
import { formatCr } from '../../../shared/money.ts';
import type { DynastyGame } from './game.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { teamName } from './parts.tsx';

export function Jobs({ l, game }: { l: League; game: DynastyGame }) {
  const [plan, P] = useState('Develop a young core'),
    [term, T] = useState(1);
  const [choice, select] = useState('');
  const { trust, tenure, offers, fired } = board(l);
  const offer = offers.find((o) => o.team === choice);
  return (
    <section className="club-card">
      <h2>
        {fired ? 'Contract terminated' : 'Job security'} · <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink>
      </h2>
      {l.gmDeal && (
        <p>
          <TeamLink id={l.gmDeal.team}>{l.gmDeal.team}</TeamLink> · GM through {l.gmDeal.until} · {formatCr(l.gmDeal.salary)} annually · {l.gmDeal.mandate}
        </p>
      )}
      <div className="roster-overview">
        <span>
          Board trust <b>{trust}/100</b>
        </span>
        <span>
          Seasons <b>{tenure}</b>
        </span>
        <span>
          {fired ? 'Choose your next club' : trust < 40 ? 'Under review' : trust < 65 ? 'Stable' : 'Secure'}
        </span>
      </div>
      <p className="muted">
        Playoff finishes, profits, fans and improving U24 regulars influence trust. After three seasons, two
        consecutive misses with trust below 27 can cost you the job.
      </p>
      {!!offers.length && (
        <>
          <h3>Job offers for {l.season + 1}</h3>
          <select value={plan} onChange={(e) => P(e.target.value)}>
            <option>Develop a young core</option>
            <option>Return to the playoffs</option>
          </select>
          <select value={term} onChange={(e) => T(+e.target.value)}>
            {[1, 2, 3].map((t) => (
              <option key={t} value={t}>
                {t} years
              </option>
            ))}
          </select>
          {offers.map((o) => (
            <div className="office-line" key={o.team}>
              <div>
                <b><TeamLink id={o.team}>{teamName(o.team)}</TeamLink></b> · #{o.rank} ({o.won}–{o.lost})
                <div className="muted">
                  {formatCr(o.budget)} operating budget · Academy {o.academy} · {o.fans}% fans · {o.mandate} ·{' '}
                  {(() => {
                    const x = interview(o.rank, Object.keys(l.teams).length, trust, plan, term);
                    return x.accepted
                      ? formatCr(x.salary) + ' annual GM pay · ' + formatCr(x.boost) + ' extra budget'
                      : 'Term declined';
                  })()}
                </div>
              </div>
              <button className="btn btn-line" aria-label={"Review "+o.team} onClick={() => select(o.team)}>
                Review offer
              </button>
            </div>
          ))}
          {offer && (
            <div className="scout-note">
              <p>
                Join <TeamLink id={offer.team}>{teamName(offer.team)}</TeamLink> and begin the {l.season + 1} offseason? Your current club keeps its
                squad, finances and academy. Your GM record follows you.
              </p>
              <div className="gm-filters">
                <button
                  className="btn btn-main"
                  disabled={game.view.busy}
                  onClick={() => game.takeJob(offer.team, plan, term)}
                >
                  Accept {offer.team} job
                </button>
                <button className="btn btn-line" onClick={() => select('')}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
