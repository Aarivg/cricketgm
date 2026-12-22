import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { reputation } from '../../../shared/dynasty/reputation.ts';

export function Reputation(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  return (
    <section>
      <h2>Franchise prestige</h2>
      <p>
        Recent finishes, championships and player development build prestige. Strong clubs can negotiate a discount
        with agents.
      </p>
      <Grid
        headers={['Club', 'Prestige', 'Titles', 'Recent finals', 'Breakouts']}
        rows={Object.keys(l.teams)
          .map((t) => reputation(l, t))
          .sort((a, b) => b.score - a.score)
          .map((x) => [x.team, x.score, x.titles, x.finals, x.growth])}
      />
    </section>
  );
}
