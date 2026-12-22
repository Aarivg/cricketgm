import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { partners, affiliateProgress } from '../../../shared/dynasty/affiliate.ts';
import { tour } from '../../../shared/dynasty/tours.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { squadStrength } from '../../../shared/dynasty/strength.ts';
import { formatCr } from '../../../shared/money.ts';
export function OrgRanks(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const rivals = partners(l);
  const rows = Object.keys(l.teams)
    .map((id) => {
      const a = l.affiliate?.owner === id ? l.affiliate : rivals.find((r) => r.id === id),
        t =
          a && l.season >= 2027
            ? tour(a.index, l.seed, l.season, affiliateProgress(l), l.affiliate).table.find(
                (r) => r.club === a.club,
              )
            : undefined;
      const young = Object.values(l.players).filter(
          (p) => p.contract?.teamId === id && p.age < 24 && overall(p) >= 65,
        ).length,
        s = squadStrength(l, id).overall,
        cash = l.teams[id]!.purse;
      return [
        id,
        s,
        young,
        a?.club ?? '—',
        t?.wins ?? 0,
        formatCr(cash),
        Math.round(
          s + Math.min(10, young * 2) + Math.min(10, cash / 150) + (t?.played ? (t.wins / t.played) * 10 : 0),
        ),
      ];
    })
    .sort((a, b) => Number(b[6]) - Number(a[6]));
  return (
    <section className="gm-panel">
      <h2>Organization rankings</h2>
      <p>Squad strength plus up to ten points each for young talent, affiliate results and unused purse.</p>
      <Grid headers={['Club', 'Squad', 'U24', 'Partner', 'Wins', 'Purse', 'Score']} rows={rows} />
    </section>
  );
}
