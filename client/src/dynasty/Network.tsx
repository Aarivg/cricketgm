import { reportMonths } from '../../../shared/dynasty/affiliate.ts';
import { alumni } from '../../../shared/dynasty/affiliate.ts';

import { accounts } from '../../../shared/dynasty/affiliate.ts';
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
          <details>
            <summary>Club accounts, staffing & development</summary>
            <h3>Club accounts</h3>
            <p>
              Cash {formatCr(accounts(l).cash)} · Receipts {formatCr(accounts(l).income)} · Costs{' '}
              {formatCr(accounts(l).costs)} · Renewals {formatCr(accounts(l).payroll)} · Auction spending{' '}
              {formatCr(accounts(l).auction)} against {formatCr(accounts(l).allocation)} allocated
            </p>
            <details>
              <summary>Local squad contracts</summary>
              <Grid
                headers={['Player', 'Annual salary', 'Renew']}
                rows={tour(a.index, l.seed, l.season, affiliateProgress(l), a)
                  .roster.filter((p) => p.club === a.club && !p.id.startsWith('loan-'))
                  .map((p) => [
                    p.name,
                    formatCr(a.deals?.[p.id]?.pay ?? Math.ceil(20 + Math.min(80, (p.r + 20 * (p.w ?? 0)) / p.m))),
                    (a.deals?.[p.id]?.until ?? 0) >= l.season ? (
                      'Through ' + a.deals![p.id]!.until
                    ) : (
                      <form
                        className="mail-tools"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const data = new FormData(e.currentTarget);
                          props.game.localDeal(p.id, Number(data.get('years')), Number(data.get('bid')));
                        }}
                      >
                        <input
                          type="number"
                          min={1}
                          required
                          name="bid"
                          aria-label={p.name + ' annual offer in lakh'}
                          defaultValue={Math.ceil(20 + Math.min(80, (p.r + 20 * (p.w ?? 0)) / p.m))}
                        />
                        <select aria-label={p.name + ' years'} name="years">
                          {[1, 2, 3].map((y) => (
                            <option key={y} value={y}>
                              {y}y
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-line">Offer ₹L</button>
                      </form>
                    ),
                  ])}
              />
            </details>
            <details>
              <summary>Rival loans</summary>
              {a.rivals?.map((r) => (
                <p key={r.year + r.id}>
                  {r.year} · {r.team} → {r.club} · {r.name} · Academy {r.investment} ·{' '}
                  {r.end === undefined ? 'Active' : 'Recalled'}
                </p>
              ))}
            </details>
            <details>
              <summary>Staff and recovery · ₹45L per specialist annually</summary>
              {['Coach', 'Physio', 'Scout'].map((role) => (
                <p key={role}>
                  {role} ·{' '}
                  {a.staff?.[role] ?? (
                    <select value="" onChange={(e) => props.game.specialist(role, e.target.value)}>
                      <option disabled value="">
                        Hire
                      </option>
                      {alumni.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  )}
                </p>
              ))}
              <p>Physio and Medical level 1 required. Once per player per season.</p>
              {Object.values(l.players)
                .filter((p) => p.contract?.teamId === a.owner && (p.injury?.left ?? 0) > 1)
                .map((p) => (
                  <button key={p.id} onClick={() => props.game.rehab(p.id)}>
                    Treat {p.name} · ₹25L
                  </button>
                ))}
            </details>
            <h3>Manager reports</h3>
            {reportMonths(l).map(({ month, fraction }) => {
              const r = tour(a.index, l.seed, l.season, fraction, a),
                club = r.roster.filter((p) => p.club === a.club),
                best = club
                  .filter((p) => p.games && !p.id.startsWith('loan-'))
                  .sort((x, y) => y.runs + 20 * y.wickets - x.runs - 20 * x.wickets)[0];
              return (
                <details key={month}>
                  <summary>
                    {month} · Rank {1 + r.table.findIndex((t) => t.club === a.club)}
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
                        {p.games < Math.round(fraction * 4) ? 'Review playing time' : 'Continue assignment'}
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
          </details>
          <AffiliateOffice {...props} index={a.index} year={l.season} jump={() => {}} />
          <details>
            <summary>League table and matches</summary>
            <Tour
              event={tours[a.index]!}
              seed={l.seed}
              year={l.season}
              fraction={affiliateProgress(l)}
              affiliate={a}
            />
          </details>
        </>
      )}
      <details>
        <summary>Competition calendar and rival partnerships</summary>
        {l.phase === 'season' && (
          <div className="mail-tools">
            Circuit day {Math.floor(affiliateProgress(l) * 390)} / 390{' '}
            <button
              className="btn btn-line"
              disabled={affiliateProgress(l) >= 389 / 390}
              onClick={() => props.game.advanceCircuit(7)}
            >
              Advance overseas week
            </button>
          </div>
        )}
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
      </details>
    </section>
  );
}
