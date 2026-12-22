import { chemistry } from '../../../shared/dynasty/chemistry.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { attributes } from '../../../shared/dynasty/development.ts';
export function TrainingPlans(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const unit = chemistry(
    l,
    l.userTeam,
    Object.values(l.players).filter((p) => p.contract?.teamId === l.userTeam),
  );

  return (
    <section className="gm-panel">
      <h2>Training plans</h2>
      <details>
        <summary>Squad relationships · {unit.disputes} disputes</summary>
        {Object.entries(unit.pair).map(([ids, score]) => (
          <p key={ids}>
            {ids
              .split('|')
              .map((id) => l.players[id]?.name)
              .join(' & ')}{' '}
            · +{score.toFixed(2)} batting
          </p>
        ))}
      </details>
      <div className="gm-filters">
        Captain{' '}
        <select
          value={l.skipper?.id ?? ''}
          onChange={(e) => props.game.captainPlan(e.target.value, l.skipper?.style ?? 'Adaptive')}
        >
          <option value="">Best available leader</option>
          {Object.values(l.players)
            .filter((p) => p.contract?.teamId === l.userTeam)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
        <select
          disabled={!l.skipper?.id}
          value={l.skipper?.style ?? 'Adaptive'}
          onChange={(e) => props.game.captainPlan(l.skipper!.id, e.target.value)}
        >
          {['Adaptive', 'Attack', 'Contain'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <details>
        <summary>Over assignments · primary and backup</summary>
        <p>Availability, quotas and consecutive-over rules take priority.</p>
        {Array.from({ length: l.rules.season.maxOvers }, (_, i) => {
          const pair = l.overs?.[i + 1] ?? ['', ''];
          return (
            <div className="gm-filters" key={i}>
              Over {i + 1}
              {[0, 1].map((k) => (
                <select
                  key={k}
                  value={pair[k]}
                  onChange={(e) =>
                    props.game.overPlan(i + 1, k ? [pair[0]!, e.target.value] : [e.target.value, pair[1]!])
                  }
                >
                  <option value="">Auto</option>
                  {Object.values(l.players)
                    .filter((p) => p.bowl && p.contract?.teamId === l.userTeam)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              ))}
            </div>
          );
        })}
      </details>
      <p>Skill gains depend on playing time. Fitness and fielding work carry into the next season.</p>
      <Grid
        headers={['Player', 'Age', 'Bat', 'Bowl', 'Fitness', 'Fielding', 'Bowling plan', 'Focus']}
        rows={Object.values(l.players)
          .filter((p) => p.contract?.teamId === l.userTeam)
          .map((p) => [
            <PName p={p} onOpen={props.onPlayer} />,
            p.age,
            p.bat,
            p.bowl,
            attributes(p).fitness,
            attributes(p).fielding,
            p.bowl ? (
              <select
                value={p.spell ?? 'Auto'}
                aria-label={p.name + ' bowling'}
                onChange={(e) => props.game.spell(p.id, e.target.value)}
              >
                {['Auto', 'Powerplay', 'Middle', 'Death'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ) : (
              '—'
            ),
            <select
              aria-label={p.name + ' focus'}
              value={p.training?.focus ?? 'Balanced'}
              onChange={(e) => props.game.trainPlayer(p.id, e.target.value)}
            >
              {['Balanced', 'Batting', 'Bowling', 'Fitness', 'Fielding', 'Weakness'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>,
          ])}
      />
    </section>
  );
}
