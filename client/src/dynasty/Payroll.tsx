import { TeamLink } from './LeagueLinks.tsx';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';
import { formatCr } from '../../../shared/money.ts';
import { purseEffect, retentionEnd } from '../../../shared/dynasty/league.ts';
import { capFor, nextMegaAfter } from '../../../shared/dynasty/rules.ts';

export function Payroll(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const years = Array.from({ length: Math.min(5, l.rules.finalSeason - l.season + 1) }, (_, i) => l.season + i);
  const preview = l.phase === 'offseason' ? purseEffect(l, l.userTeam, l.decisions) : null;
  const pending = new Map(preview?.kept.map(x => [x.playerId, x.cost]));
  const squad = Object.values(l.players)
    .filter(p => p.contract?.teamId === l.userTeam && (!preview || pending.has(p.id)))
    .map(p => ({
      p, salary: pending.get(p.id) ?? p.contract!.salary,
      until: preview?.mega ? retentionEnd(l) : p.contract!.until,
    }))
    .sort((a,b) => b.salary - a.salary);
  const paid = years.map(y => squad.reduce((n, row) => n + (row.until >= y ? row.salary : 0), 0));
  return (
    <section>
      <h2><TeamLink id={l.userTeam}>{l.userTeam}</TeamLink> · Future payroll</h2>
      <p>
        {preview ? 'This season previews your current offseason decisions.' : 'Guaranteed contracts only.'} Next mega auction in {nextMegaAfter(l.rules, l.season)}. Future room excludes
        retention charges and new purchases. Extensions take effect next year.
      </p>
      <Grid
        headers={['Player', ...years.map(String), 'Extension']}
        rows={[
          [preview ? 'Projected payroll' : 'Committed', ...paid.map((x) => formatCr(x))],
          [
            'Projected room',
            ...years.map((y, i) => formatCr(i === 0 ? (preview?.after ?? l.teams[l.userTeam]!.purse) : capFor(l.rules, y) - paid[i]!)),
          ],
          ...squad.map(({p, salary, until}) => [
            <PName p={p} onOpen={props.onPlayer} />,
            ...years.map((y) =>
              until >= y ? formatCr(salary) : until === y - 1 ? 'FA' : '—',
            ),
            l.phase === 'season' &&
            p.contract!.until === l.season &&
            l.season < l.rules.finalSeason &&
            nextMegaAfter(l.rules, l.season) > l.season + 1 ? (
              <button className="btn btn-line" onClick={() => props.game.extendDeal(p.id)}>
                Extend one year
              </button>
            ) : (
              '—'
            ),
          ]),
        ]}
      />
    </section>
  );
}
