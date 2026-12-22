import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { departments, level } from '../../../shared/dynasty/departments.ts';
import { formatCr } from '../../../shared/money.ts';
import { Grid } from './Grid.tsx';

export function Departments(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  return (
    <section>
      <h2>Department budgets · {l.season}</h2>
      <p>
        {formatCr(l.career.budget)} available • {formatCr(l.career.spent)} spent. Each investment lasts through
        this season and costs ₹50 lakh. The academy is a permanent upgrade.
      </p>
      <Grid
        headers={['Department', 'Benefit per level', 'Level', '']}
        rows={Object.entries(departments).map(([id, desc]) => [
          id,
          desc,
          level(l, id),
          <button
            className="btn btn-line"
            disabled={l.phase !== 'season' || level(l, id) >= 3 || l.career.budget < 50}
            onClick={() => props.game.invest(id)}
          >
            Invest
          </button>,
        ])}
      />
      <button
        className="btn btn-line"
        disabled={l.phase !== 'season' || l.career.academy >= 3}
        onClick={() => props.game.academy()}
      >
        Upgrade academy · Level {l.career.academy}
      </button>
    </section>
  );
}
