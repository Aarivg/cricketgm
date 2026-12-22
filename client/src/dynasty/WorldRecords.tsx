import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { tours, tour } from '../../../shared/dynasty/tours.ts';
export function WorldRecords(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const rows = [...l.history].reverse().flatMap((h) => {
    const year = h.season,
      ipl = Object.values(l.players).flatMap((p) =>
        p.seasons.filter((s) => s.season === year).map((s) => ({ name: p.name, runs: s.runs, wickets: s.wkts })),
      );
    function line(t: string, champion: string, p: { name: string; runs: number; wickets: number }[]) {
      const bat = [...p].sort((a, b) => b.runs - a.runs)[0],
        bowl = [...p].sort((a, b) => b.wickets - a.wickets)[0];
      return [year, t, champion, bat?.name, bat?.runs, bowl?.name, bowl?.wickets];
    }
    return [
      line('IPL', h.champion, ipl),
      ...(year < 2027
        ? []
        : tours.map((t, i) => {
            const x = tour(i, l.seed, year, 1, l.affiliate);
            return line(t, x.champion, x.roster);
          })),
    ];
  });
  return (
    <section className="gm-panel">
      <h2>World records</h2>
      <Grid headers={['Season', 'League', 'Champion', 'Top batter', 'Runs', 'Top bowler', 'W']} rows={rows} />
    </section>
  );
}
