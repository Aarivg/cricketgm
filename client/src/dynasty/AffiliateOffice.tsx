import {nextMegaAfter} from '../../../shared/dynasty/rules.ts'
import { localScout, coaching } from '../../../shared/dynasty/affiliate.ts';
import { projection } from '../../../shared/dynasty/potential.ts';
import { useState } from 'react';
import { affiliateProgress, clubsFor, promotionBoard } from '../../../shared/dynasty/affiliate.ts';
import { tour } from '../../../shared/dynasty/tours.ts';
import { freeAgentMarket } from '../../../shared/dynasty/freeAgents.ts';

import { formatCr } from '../../../shared/money.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
export function AffiliateOffice({
  l,
  game,
  index,
  year,
  jump,
  onPlayer,
}: {
  l: League;
  game: DynastyGame;
  index: number;
  year: number;
  jump: (i: number) => void;
  onPlayer: (id: string) => void;
}) {
  const clubs = clubsFor(index),
    [club, set] = useState(clubs[0]!),
    [confirm, select] = useState('');
  const [minimum, M] = useState(0);
  const [guarantee, G] = useState(false);
  const [duty, D] = useState('Auto');
  const a = l.affiliate;
  if (!a)
    return (
      <section className="gm-panel">
        <h3>Choose your affiliate</h3>
        <p>
          Own one club in one competition for this career. Its AI manages lineups and transfers. Promote a player
          to {l.userTeam} or loan out young players. Other clubs send standouts to the IPL auction.
        </p>
        <div className="gm-filters">
          <select
            aria-label="Affiliate club"
            value={club}
            onChange={(e) => {
              set(e.target.value);
              select('');
            }}
          >
            {clubs.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          {confirm === club ? (
            <>
              <strong>Lock in {club} for this career?</strong>
              <button className="btn btn-main" onClick={() => game.affiliate(index, club)}>
                Confirm ownership
              </button>
              <button className="btn btn-line" onClick={() => select('')}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn btn-main" onClick={() => select(club)}>
              Choose affiliate
            </button>
          )}
        </div>
      </section>
    );
  if (a.index !== index || year !== l.season)
    return (
      <button className="btn btn-line" onClick={() => jump(a.index)}>
        My affiliate · {a.club} →
      </button>
    );
  if (a.owner !== l.userTeam)
    return (
      <p>
        {a.club} is affiliated with {a.owner}.
      </p>
    );
  const market = freeAgentMarket(l),
    arrivals = promotionBoard(l),
    current = tour(index, l.seed, year, affiliateProgress(l), a);
  const youth = Object.values(l.players).filter((p) => p.contract?.teamId === l.userTeam && p.age <= 23);
  const moves = a.moves.filter((m) => m.season === year);
  const open = market.open && !moves.some((m) => m.kind === 'promotion');
  return (
    <section className="gm-panel">
      <h2>
        {a.club} · {a.owner} affiliate
      </h2>
      <p>
        Since {a.joined} · {formatCr(market.purse)} available · {market.slots} squad places ·{' '}
        {market.overseasSlots} overseas places
      </p>
      <details><summary>Development loans and recalls</summary>
      <label>
        Minimum starts (₹5L each){' '}
        <input
          type="number"
          min={0}
          max={10}
          disabled={guarantee}
          value={minimum}
          onChange={(e) => M(+e.target.value)}
        />
      </label>
      <p>Early recall costs ₹5L per missed start and reduces confidence.</p>
      <label>
        <input type="checkbox" checked={guarantee} onChange={(e) => G(e.target.checked)} /> Guarantee starts (
        {formatCr(50)})
      </label>{' '}
      <label>
        Next assignment{' '}
        <select value={duty} onChange={(e) => D(e.target.value)}>
          {['Auto', 'Open', 'Finish', 'Death', 'Captain'].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <p>
        Send up to two players aged 23 or younger. They keep their IPL contracts and cannot play for you until
        recalled. Affiliate appearances count toward development. Loans end at season close.
      </p>
      <Grid
        headers={['Player', 'Age', 'Role', 'Peak range', 'M', 'Runs', 'W', 'Objective', 'Loan']}
        rows={youth.map((p) => {
          const row = current.roster.find((m) => m.id === 'loan-' + p.id);
          return [
            <PName p={p} onOpen={onPlayer} />,
            p.age,
            p.role,
            projection(l, p).low + '–' + projection(l, p).high,
            row?.games ?? 0,
            row?.runs ?? 0,
            row?.wickets ?? 0,
            (() => {
              const d = moves.find((m) => m.id === p.id)?.duty;
              if (!row || !d || d === 'Auto') return '—';
              const x = coaching(d, row.games, row.runs, row.wickets);
              return d + ' · ' + x.actual + '/' + x.target + ' · ' + x.note;
            })(),
            p.onLoan ? (
              <button className="btn btn-line" onClick={() => game.recall(p.id)}>
                Recall
              </button>
            ) : row ? (
              'Returned'
            ) : (
              <button
                className="btn btn-line"
                disabled={!market.open || !!p.injury || youth.filter((x) => x.onLoan).length >= 2}
                onClick={() => game.loan(p.id, duty, guarantee, minimum)}
              >
                Send on loan
              </button>
            ),
          ];
        })}
      />
      </details><h3>Promotions</h3>
      <p>
        Exclusive through round 3. Offer below asking to negotiate. Match a rival within two rounds or lose the
        player. One promotion per year. Salary covers remaining IPL matches. Ages, roles and ratings are estimates
        where unavailable. Reserved auction entries stay in their original class.
      </p>
      <Grid
        headers={['Player', 'Role', 'Scout range', 'M', 'Runs', 'W', 'Agent', 'IPL contract']}
        rows={arrivals.map(({ member: m, p, issue, salary, rival, deadline, bid }) => [
          p && l.players[p.id] ? <PName p={p} onOpen={onPlayer} /> : m.name,
          p?.role ?? '—',
          localScout(l, m).low + '–' + localScout(l, m).high,
          m.games,
          m.runs,
          m.wickets,
          issue || !open ? (
            '—'
          ) : rival ? (
            <strong>
              {rival} · Match before round {deadline} ends
            </strong>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form=new FormData(e.currentTarget);game.offerRights(m.id,Number(form.get('bid')),Number(form.get('years')??1));
              }}
            >
              <select name="years" aria-label={'Contract length for '+m.name} defaultValue={l.rights?.[m.id]?.years??1}><option value={1}>This season</option>{l.season+1<nextMegaAfter(l.rules,l.season)&&l.season<l.rules.finalSeason&&<option value={2}>Two seasons</option>}</select>
              <input
                aria-label={'Offer in lakh for ' + m.name}
                name="bid"
                type="number"
                min={5}
                max={market.purse}
                defaultValue={Math.max(5, Math.floor(0.9 * salary))}
              />
              <button className="btn btn-line">{bid ? 'Counter' : 'Offer'} (₹L)</button>
            </form>
          ),
          issue ||
            (!open ? (
              'Promotion used'
            ) : confirm === m.id ? (
              <>
                <button className="btn btn-main" onClick={() => game.promote(m.id, salary)}>
                  Confirm {formatCr(salary)}
                </button>{' '}
                <button className="btn btn-line" onClick={() => select('')}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="btn btn-line" onClick={() => select(m.id)}>
                {rival?'Match':'Promote'} · {formatCr(salary)}{l.rights?.[m.id]?.year===l.season&&l.rights[m.id]?.years===2?' × 2 years':''}
              </button>
            )),
        ])}
      />
      <details>
        <summary>Affiliate history</summary>
        <Grid
          headers={['Season', 'Finish', 'Record', 'Title', 'Player moves']}
          rows={l.history
            .filter((h) => h.season >= a.joined)
            .map((h) => {
              const r = tour(index, l.seed, h.season, 1, a),
                rank = r.table.findIndex((t) => t.club === a.club),
                t = r.table[rank]!;
              return [
                h.season,
                rank + 1,
                t.wins + '–' + (t.played - t.wins),
                r.champion === a.club ? 'Champions' : '—',
                a.moves
                  .filter((m) => m.season === h.season)
                  .map((m) => m.name + ' · ' + m.kind)
                  .join(', '),
              ];
            })}
        />
      </details>
    </section>
  );
}
