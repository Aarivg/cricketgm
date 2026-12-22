import { partners } from '../../../shared/dynasty/affiliate.ts';
import { Grid } from './Grid.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';

import { AffiliateOffice } from './AffiliateOffice.tsx';
import { Tour } from './Tour.tsx';
import { WorldLeagues } from './WorldLeagues.tsx';
import { formatCr } from '../../../shared/money.ts';
import { tour, tours, windows } from '../../../shared/dynasty/tours.ts';
import { affiliateProgress } from '../../../shared/dynasty/affiliate.ts';
export function Network(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const a = l.affiliate,
    row = a && tour(a.index, l.seed, l.season, affiliateProgress(l), a).table.find((t) => t.club === a.club);
  return (
    <section className="gm-panel">
      <h2>Affiliate dashboard</h2>
      {!a ? (
        <WorldLeagues {...props} />
      ) : (
        <>
          <p>
            {tours[a.index]} · {a.club} · {row?.wins} wins in {row?.played} matches · Development budget{' '}
            {formatCr(l.career.budget)}
          </p>
          <h3>Manager reports</h3>
          {[1, 2, 3]
            .filter((n) => affiliateProgress(l) >= n / 3)
            .reverse()
            .map((n) => {
              const r = tour(a.index, l.seed, l.season, n / 3, a),
                club = r.roster.filter((p) => p.club === a.club),
                best = club
                  .filter((p) => p.games && !p.id.startsWith('loan-'))
                  .sort((x, y) => y.runs + 20 * y.wickets - x.runs - 20 * x.wickets)[0];
              return (
                <details key={n}>
                  <summary>
                    Month {n} · Rank {1 + r.table.findIndex((t) => t.club === a.club)}
                  </summary>
                  {best && (
                    <p>
                      Review {best.name} for promotion · {best.runs} runs and {best.wickets} wickets
                    </p>
                  )}
                  {club
                    .filter((p) => p.id.startsWith('loan-'))
                    .map((p) => (
                      <p key={p.id}>
                        {p.name} · {p.games} games · {p.runs} runs · {p.wickets} wickets ·{' '}
                        {p.games < n ? 'Review playing time' : 'Continue assignment'}
                      </p>
                    ))}
                </details>
              );
            })}
          <h3>Academy investment</h3>
          <div className="gm-filters">
            {['Coaching', 'Facilities', 'Scouting', 'Medical'].map((k) => {
              const n = a.upgrades?.[k] ?? 0;
              return (
                <button
                  key={k}
                  className="btn btn-line"
                  disabled={n >= 3 || a.owner !== l.userTeam || l.career.budget < 100 * (n + 1)}
                  onClick={() => props.game.fundClub(k)}
                >
                  {k} {n} · {n >= 3 ? 'Max' : formatCr(100 * (n + 1))}
                </button>
              );
            })}
          </div>
          <AffiliateOffice {...props} index={a.index} year={l.season} jump={() => {}} />
          <Tour
            event={tours[a.index]!}
            seed={l.seed}
            year={l.season}
            fraction={affiliateProgress(l)}
            affiliate={a}
          />
        </>
      )}
      <h3>Competition calendar</h3>
      <p>
        Projected windows. Results advance alongside IPL rounds. Heavy circuit schedules increase late arrival
        risk.
      </p>
      <Grid
        headers={['League', 'Window', 'Also active']}
        rows={tours.map((t, i) => [
          t,
          windows[i],
          tours
            .filter((_, j) => j !== i && windows[i]!.split('–').some((m) => windows[j]!.includes(m)))
            .join(', ') || '—',
        ])}
      />
      <h3>Rival partnerships</h3>
      <Grid headers={['Owner', 'League', 'Partner']} rows={partners(l).map((n) => [n.id, n.event, n.club])} />
    </section>
  );
}
