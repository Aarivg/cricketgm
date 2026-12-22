import { commercial } from '../../../shared/dynasty/business.ts';
import { useState } from 'react';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { finances } from '../../../shared/dynasty/career.ts';
import { formatCr } from '../../../shared/money.ts';
export function Accounts(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [ask, A] = useState(200),
    [bonus, B] = useState(15);
  const { tickets, merchandise, sponsors, affiliateIncome, revenue, payroll, profit } = finances(l),
    lines = {
      tickets,
      merchandise,
      sponsors,
      affiliateIncome,
      other: revenue - tickets - merchandise - sponsors - affiliateIncome,
      revenue,
      payroll,
      operations: l.career.spent,
      profit,
    };
  return (
    <section className="gm-panel">
      <h2>Club accounts</h2>
      <details>
        <summary>Commercial office</summary>
        <label>
          Guarantee (lakh)
          <input type="number" value={ask} min={1} onChange={(e) => A(+e.target.value)} />
        </label>
        <select value={bonus} onChange={(e) => B(+e.target.value)}>
          {[0, 15, 30].map((x) => (
            <option key={x} value={x}>
              {x} lakh per win
            </option>
          ))}
        </select>
        <button className="btn btn-line" onClick={() => props.game.commercial(ask, bonus)}>
          Offer sponsor terms
        </button>
        <button className="btn btn-line" onClick={() => props.game.commercial(0, 0)}>
          Add 5,000 seats · ₹4 Cr
        </button>
        <h3>League operating estimates (₹L)</h3>
        <Grid
          headers={['Club', 'Capacity','Avg crowd', 'Sponsor', 'Payroll', 'Estimated net']}
          rows={Object.keys(l.teams).map((id) => {
            const x = commercial(l, id);
            return [id, x.capacity,x.attendance, x.sponsor, x.payroll, x.net];
          })}
        />
      </details>
      <label>
        Ticket price (₹){' '}
        <select
          disabled={l.fixtures.some((f) => f.result)}
          value={l.ticket ?? 800}
          onChange={(e) => props.game.tickets(+e.target.value)}
        >
          {[400, 600, 800, 1000, 1200, 1600, 2000].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <p>Locks at the first match. Higher prices reduce attendance.</p>
      <Grid headers={['Account', 'Season']} rows={Object.entries(lines).map(([k, v]) => [k, formatCr(v)])} />
    </section>
  );
}
