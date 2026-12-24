import { WorldLink } from './WorldPage.tsx';
import { usePageState } from './useLeaguePage.ts';

import { tour, tours } from '../../../shared/dynasty/tours.ts';
import { Grid } from './Grid.tsx';
export function Tour({
  event,
  seed,
  year,
  fraction,
  fixed,
  affiliate,
}: {
  event: string;
  seed: string;
  year: number;
  affiliate?: import('../../../shared/dynasty/types.ts').Affiliate;
  fixed?: boolean;
  fraction: number;
}) {
  const [season, set] = usePageState('tour.year', year),
    [club, C] = usePageState('tour.club','');
  const index = tours.indexOf(event);
  if (index < 0 || year < 2027) return null;
  const { table, games, auction, transfers, roster, champion, source } = tour(
    index,
    seed,
    season,
    season === year ? fraction : 1,
    affiliate,
  );
  const link=(entity:'club'|'player'|'match',id:string,label:string)=><WorldLink competition={index} year={season} entity={entity} id={id}>{label}</WorldLink>;
  const side=(id:string)=>table.some(t=>t.club===id)?link('club',id,id):id;
  const player=(name:string)=>{const p=roster.find(p=>p.name===name);return p?link('player',p.id,name):name;};
  const team = table.some((t) => t.club === club) ? club : '';
  return (
    <section>
      <h3>
        {event} · {season} {champion && <> · {side(champion)} won</>}
      </h3>
      <div className="gm-filters">
        {!fixed && (
          <select aria-label="Circuit season" value={season} onChange={(e) => set(+e.target.value)}>
            {Array.from({ length: year - 2026 }, (_, i) => (
              <option key={i}>{year - i}</option>
            ))}
          </select>
        )}
        <select aria-label="Circuit club" value={team} onChange={(e) => C(e.target.value)}>
          <option value="">All clubs</option>
          {table.map((t) => (
            <option key={t.club}>{t.club}</option>
          ))}
        </select>
      </div>
      <p>
        Simulated from {source} Cricsheet appearances and fixtures. Player moves start in 2028. Results advance
        with your league.
      </p>
      <Grid
        headers={['Club', 'P', 'W', 'L', 'Pts', 'NRR']}
        rows={table.map((t) => [side(t.club), t.played, t.wins, t.played - t.wins, t.wins * 2, t.nrr.toFixed(3)])}
      />
      <details>
        <summary>Schedule and results</summary>
        <Grid
          headers={['Projected date', 'Stage', 'Batting first', 'Chasing', 'Score', 'Winner']}
          rows={games
            .filter((g) => !team || [g.a, g.b].includes(team))
            .map((g) => [g.date, g.stage, side(g.a), side(g.b),link('match',String(games.indexOf(g)),g.score), side(g.winner)])}
        />
      </details>
      <details>
        <summary>Squads and player stats</summary>
        <Grid
          headers={['Player', 'Team', 'M', 'Runs', 'SR', 'W', 'Econ']}
          rows={roster
            .filter((p) => !team || p.club === team)
            .sort((a, b) => b.runs - a.runs)
            .map((p) => [
              link('player',p.id,p.name),
              side(p.club),
              p.games,
              p.runs,
              p.balls ? ((100 * p.runs) / p.balls).toFixed(1) : '—',
              p.wickets,
              p.delivered ? ((6 * p.against) / p.delivered).toFixed(2) : '—',
            ])}
        />
      </details>
      {!!auction.length&&<details><summary>Local auction · {auction.length} contracts</summary>
 <Grid headers={['Player','From','Winner','Bidders','Fee (₹L)']} rows={auction.filter(q=>!team||[q.from,q.to].includes(team)).map(q=>[player(q.name),side(q.from),side(q.to),q.bidders,q.fee])}/></details>}
 <details>
        <summary>Transfers ({transfers.length})</summary>
        <Grid
          headers={['Player', 'From', 'To']}
          rows={transfers.filter((t) => !team || [t.from, t.to].includes(team)).map((t) => [player(t.name), side(t.from), side(t.to)])}
        />
      </details>
      <h3>IPL scouting reports</h3>
    </section>
  );
}
