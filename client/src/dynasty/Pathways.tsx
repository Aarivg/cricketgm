import { states as competition } from '../../../shared/dynasty/states.ts';
import { PName } from './parts.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import results from '../../../data/domestic-results.json' with { type: 'json' };
import { WorldScouting } from './WorldScouting.tsx';
import { careerPool, domesticPool, WORLD_PLAYERS } from '../../../shared/dynasty/worldPlayers.ts';
export function Pathways(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const season = competition(l.seed, l.season - 1);
  const states = new Map(results.map((r) => ['sma-' + r.id, r]));
  const pools = [domesticPool, WORLD_PLAYERS].flatMap((pool) =>
    l.rules.poolStart ? careerPool(pool, l.seed, l.rules.poolStart) : pool,
  );
  const rows = pools.map((q) => {
    const p = l.players[q.id],
      r = states.get(q.id);
    return [
      p ? <PName p={p} onOpen={props.onPlayer} /> : q.name,
      r?.state ?? q.country,
      q.source,
      p?.joined ?? q.entry,
      r?.runs ?? '—',
      r?.wickets ?? '—',
      p?.seasons.reduce((s, x) => s + x.m, 0) ?? 0,
      p?.contract?.teamId ?? '—',
    ];
  });
  return (
    <>
      <WorldScouting l={l} game={props.game} />
      <section className="gm-panel">
        <h2>Domestic pathways</h2>
        <details>
          <summary>{l.season - 1} state competition · simulated</summary>
          <p>
            States with fewer than eleven registered cricketers share select sides with reserve players.
            Scores come from simulated deliveries.
          </p>
          <Grid
            headers={['State', 'Played', 'Wins', 'Run difference', 'Selected prospects']}
            rows={season.teams.map((t) => [
              t.state,
              t.games,
              t.wins,
              t.diff,
              t.squad
                .map((p) => p.name + ' · ' + p.state + ' (' + p.runs + ' runs, ' + p.wickets + ' wickets)')
                .join(', '),
            ])}
          />
          <Grid headers={['Home', 'Away', 'Runs', 'Runs away', 'Winner']} rows={season.fixtures} />
        </details>
        <p>State totals come from domestic scorecards. IPL appearances reflect this career.</p>
        <Grid
          headers={['Player', 'State / country', 'Source', 'Entry', 'Source runs', 'W', 'IPL games', 'Team']}
          rows={rows}
        />
      </section>
    </>
  );
}
