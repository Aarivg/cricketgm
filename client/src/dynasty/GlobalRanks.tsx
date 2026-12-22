import { worldForm } from '../../../shared/dynasty/global.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { tour, tours } from '../../../shared/dynasty/tours.ts';
import { affiliateProgress } from '../../../shared/dynasty/affiliate.ts';
import { table } from '../../../shared/dynasty/league.ts';
export function GlobalRanks(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  type Row = [string, string, number, number];
  const clubs: Row[] = [],
    players: Row[] = [],
    rank = (a: Row, b: Row) => b[3] - a[3];
  function team(s: string, t: string, g: number, w: number) {
    if (g) clubs.push([s, t, g, +((100 * (w + 2)) / (g + 4)).toFixed(1)]);
  }
  function player(s: string, t: string, g: number, r: number, w: number) {
    if (g) players.push([s, t, g, +((r + 20 * w) / (g + 4)).toFixed(1)]);
  }
  for (const p of Object.values(l.players)) {
    const x = p.seasons.find((s) => s.season === l.season);
    if (x) player(p.name, 'IPL', x.m, x.runs, x.wkts);
  }
  for (const t of table(l)) team(t.teamId, 'IPL', t.played, t.wins);
  if (l.season >= 2027)
    tours.forEach((t, i) => {
      const x = tour(i, l.seed, l.season, affiliateProgress(l), l.affiliate);
      x.table.forEach((q) => team(q.club, t, q.played, q.wins));
      x.roster.forEach((q) => player(q.name, t, q.games, q.runs, q.wickets));
    });
  return (
    <section className="gm-panel">
      <h2>World rankings</h2>
      <p>
        Season form with a four-game baseline. Players earn 20 runs per wicket. Clubs are ranked by adjusted win
        percentage.
      </p>
      <h3>Combined world form</h3>
      <p>
        Three seasons, 30% less weight each year back. Opponent win rate and IPL roster overlap adjust for
        strength.
      </p>
      <Grid
        headers={['Player', 'Competitions', 'Matches', 'Rating']}
        rows={worldForm(l).map((p) => [p.name, p.events, p.games, p.score])}
      />
      <h3>Clubs</h3>
      <Grid headers={['Team', 'League', 'Games', 'Score']} rows={clubs.sort(rank)} />
      <h3>Player performances</h3>
      <Grid headers={['Player', 'League', 'Games', 'Score']} rows={players.sort(rank)} />
    </section>
  );
}
