import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { finances } from '../../../shared/dynasty/career.ts';
import { formatCr } from '../../../shared/money.ts';
export function Accounts(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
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
