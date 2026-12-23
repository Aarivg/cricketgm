import { usePageState } from './useLeaguePage.ts';
import { ledger } from '../../../shared/dynasty/ledger.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { Grid } from './Grid.tsx';
export function MovementLog({ l }: { l: League; game: unknown; onPlayer: unknown }) {
  const [year, set] = usePageState('MovementLog.year', l.season),
    [query, Q] = usePageState('MovementLog.query', ''),
    [desc, D] = usePageState('MovementLog.desc', true);
  const rows = ledger(l, year).filter((r) => r.join(' ').toLowerCase().includes(query.toLowerCase()));
  return (
    <section className="gm-panel">
      <h2>Movement log</h2>
      <select value={year} onChange={(e) => set(+e.target.value)}>
        {[...new Set([l.season, ...l.history.map((h) => h.season)])].map((y) => (
          <option key={y}>{y}</option>
        ))}
      </select>
      <input placeholder="Filter events" value={query} onChange={(e) => Q(e.target.value)} />
      <button className="btn btn-line" onClick={() => D(!desc)}>
        {desc ? 'Newest' : 'Oldest'} first
      </button>
      <Grid headers={['Date', 'League', 'Name', 'Event', 'Club', 'Details']} rows={desc ? rows : rows.reverse()} />
    </section>
  );
}
