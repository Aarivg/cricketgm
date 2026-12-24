import { TeamLink } from './LeagueLinks.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { useState } from 'react';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { cycle, tradeOpen } from '../../../shared/dynasty/trades.ts';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';

export function ThreeWay(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [share, S] = useState(0);
  const [ids, set] = useState(['', '', '']),
    [bonus, add] = useState(0);
  const others = Object.keys(l.teams).filter((t) => t !== l.userTeam);
  const [clubs, pick] = useState([l.userTeam, others[0]!, others[1]!]);
  if (!tradeOpen(l, l.userTeam)) return <p>Three-team trades open during the regular season.</p>;
  let note = '',
    cost = 0;
  try {
    cost = l.career.budget - cycle(l, ids, bonus, false, share).career.budget;
  } catch (e) {
    note = (e as Error).message;
  }
  return (
    <section>
      <h2>Three-team trade</h2>
      <p>
        Each club sends one player to the next row. The last player joins your club. Fees cover salary differences
        and shortfalls in player value. AI clubs require legal squads and sufficient compensation.
      </p>
      <label>
        Keep paying{' '}
        <select value={share} onChange={(e) => S(+e.target.value)}>
          {[0, 25, 50].map((n) => (
            <option key={n} value={n}>
              {n}%
            </option>
          ))}
        </select>{' '}
        of outgoing unpaid salary
      </label>
      {clubs.map((club, i) => (
        <div key={i} className="gm-filters">
          <select
            aria-label={'Club ' + i}
            disabled={!i}
            value={club}
            onChange={(e) => {
              pick(clubs.map((x, j) => (j === i ? e.target.value : x)));
              set(ids.map((x, j) => (j === i ? '' : x)));
            }}
          >
            {Object.keys(l.teams).map((x) => (
              <option disabled={clubs.includes(x) && club !== x} key={x}>
                {x}
              </option>
            ))}
          </select>
          <select
            aria-label={'Outgoing player ' + i}
            value={ids[i]}
            onChange={(e) => set(ids.map((x, j) => (i === j ? e.target.value : x)))}
          >
            <option value="">Select player</option>
            {squadOf(l, club).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {overall(p)} · {formatCr(p.contract!.salary)}
              </option>
            ))}
          </select>
          → <TeamLink id={clubs[(i + 1) % 3]}>{clubs[(i + 1) % 3]}</TeamLink>
        </div>
      ))}
      <label className="check">
        <input type="checkbox" checked={!!bonus} onChange={(e) => add(e.target.checked ? 50 : 0)} />
        Include ₹50 lakh playoff bonus for the selling team. Reserved now and refunded if you miss the playoffs.
      </label>
      <p>{note || 'Total cash required · ' + formatCr(cost)}</p>
      <button className="btn btn-main" disabled={!!note} onClick={() => props.game.threeWay(ids, bonus, share)}>
        Confirm three-team trade
      </button>
    </section>
  );
}
