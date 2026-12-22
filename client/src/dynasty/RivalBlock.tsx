import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { availability } from '../../../shared/dynasty/trades.ts';
export function RivalBlock(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;

  return (
    <section className="gm-panel">
      <h2>Rival trade blocks</h2>
      <Grid
        headers={['Club', 'Player', 'Age', 'Role', 'Status']}
        rows={Object.values(l.players)
          .filter((p) => p.contract && p.contract.teamId !== l.userTeam)
          .map((p) => [
            p.contract!.teamId,
            <PName p={p} onOpen={props.onPlayer} />,
            p.age,
            p.role,
            availability(l, p),
          ])
          .sort((a, b) => Number(b[4] === 'On block') - Number(a[4] === 'On block'))}
      />
    </section>
  );
}
