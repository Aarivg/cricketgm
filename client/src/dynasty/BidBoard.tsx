import { usePageState } from './useLeaguePage.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { formatCr } from '../../../shared/money.ts';
import { IDEAL, bidCeiling, squadOf, marketPrice, needsSummary } from '../../../shared/dynasty/owners.ts';
import { scoutingRange } from '../../../shared/dynasty/potential.ts';

export function BidBoard(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [q, set] = usePageState('BidBoard.q', '');
  if (!l.auction)
    return (
      <section>
        <h2>Auction board</h2>
        <p>Official entries open after offseason decisions. Star prospects under Youth scouting.</p>
      </section>
    );
  const teams = l.auction.setup.teams.map((t) => ({ ...t, squad: squadOf(l, t.id) }));
  const limits = l.bidLimits ?? {};
  const cost = Object.values(limits).reduce((n, v) => n + v, 0);
  const available = l.teams[l.userTeam]!.purse - cost;
  const pool = l.auction.setup.order
    .map((o) => l.players[o.playerId]!)
    .map((p) => {
      const band = scoutingRange(l, p);
      const rivals = teams.filter(
        (t) =>
          t.id !== l.userTeam &&
          t.purse >= p.basePrice &&
          t.squadCount < l.rules.squad.max &&
          (!p.overseas || t.overseasCount < l.rules.squad.maxOverseas) &&
          t.squad.filter((x) => x.role === p.role).length < IDEAL[p.role],
      );
      const price = Math.max(
        p.basePrice,
        Math.round(
          Math.min(
            bidCeiling(band.estimate, l.rules),
            marketPrice(band.estimate, 80, l.rules) * Math.min(1, 0.55 + rivals.length * 0.08),
          ),
        ),
      );
      return { p, band, price, rivals };
    })
    .sort((a, b) => b.price - a.price);
  return (
    <section>
      <h2>Auction board</h2>
      <p>
        {needsSummary(squadOf(l, l.userTeam))} · {available < 0 ? 'Over by ' : 'Unallocated '}
        {formatCr(Math.abs(available))}
      </p>
      <p>
        Forecasts reflect scouted ability and role demand. Set a manual ceiling in lakh, or clear it to remove the
        limit. Auto play and match cards use separate decisions.
      </p>
      <div className="gm-filters">
        <input
          aria-label="Search auction board"
          placeholder="Player or role"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <Grid
        headers={[
          'Player',
          'Role',
          'Scouted',
          'Base',
          'Estimate',
          'Limit (L)',
          'Possible buyers',
          'Cheaper alternative',
        ]}
        rows={pool
          .filter(({ p }) => (p.name + ' ' + p.role).toLowerCase().includes(q.toLowerCase()))
          .map(({ p, band, price, rivals }) => [
            <PName p={p} onOpen={props.onPlayer} />,
            p.role,
            band.low + '–' + band.high,
            formatCr(p.basePrice),
            formatCr(price),
            <input
              aria-label={'Limit for ' + p.name}
              type="number"
              style={{ width: 85 }}
              min={p.basePrice}
              defaultValue={limits[p.id]}
              onBlur={(e) => props.game.bidLimit(p.id, +e.target.value)}
            />,
            rivals.map((t) => t.id).join(' ') || '—',
            pool.find((x) => x.p.role === p.role && x.price < price)?.p.name ?? '—',
          ])}
      />
    </section>
  );
}
