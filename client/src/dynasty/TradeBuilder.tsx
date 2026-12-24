import { PlayerLink } from './LeagueLinks.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';

import { useState } from 'react';
import { packages } from '../../../shared/dynasty/trades.ts';
export function TradeBuilder(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [routes, R] = useState<Record<string, string>>({}),
    [bonus, B] = useState(0),
    [share, S] = useState(0),
    [clause, C] = useState<'title' | 'playoffs' | 'appearances'>('title');
  let note = '',
    ok = false;
  try {
    note =
      'Fees and escrow · ₹' +
      (l.career.budget - packages(l, routes, bonus, clause, share).career.budget) +
      ' lakh';
    ok = true;
  } catch (e) {
    note = (e as Error).message;
  }
  return (
    <section className="gm-panel">
      <h2>Multi-club packages</h2>
      <p>
        Route each player to a destination. Every participant must receive a legal roster. The first incoming
        player determines the five-match bonus.
      </p>
      <label>
        Salary retained % <input type="number" value={share} onChange={(e) => S(+e.target.value)} />
      </label>
      <label>
        Bonus (lakh) <input type="number" value={bonus} onChange={(e) => B(+e.target.value)} />
      </label>
      <select value={clause} onChange={(e) => C(e.target.value as typeof clause)}>
        {['title', 'playoffs', 'appearances'].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <p>{note}</p>
      <button
        className="btn btn-main"
        disabled={!ok}
        onClick={() => props.game.packages(routes, bonus, clause, share)}
      >
        Confirm package
      </button>
      {Object.keys(l.teams).map((t) => (
        <details key={t}>
          <summary>
            {t} · {Object.values(routes).filter((x) => x === t).length} incoming
          </summary>
          {Object.values(l.players)
            .filter((p) => p.contract?.teamId === t)
            .map((p) => (
              <p key={p.id}>
                <PlayerLink id={p.id}>{p.name}</PlayerLink> · {p.contract!.salary}L →{' '}
                <select
                  value={routes[p.id] ?? ''}
                  onChange={(e) => {
                    const r = { ...routes };
                    if (e.target.value) r[p.id] = e.target.value;
                    else delete r[p.id];
                    R(r);
                  }}
                >
                  <option value="">Keep</option>
                  {Object.keys(l.teams)
                    .filter((x) => x !== t)
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              </p>
            ))}
        </details>
      ))}
    </section>
  );
}
