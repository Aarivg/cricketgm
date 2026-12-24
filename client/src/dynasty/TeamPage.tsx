import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { shirtNumbers } from '../../../shared/dynasty/legacy.ts';
import { rivalry } from '../../../shared/dynasty/rivalry.ts';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { leagueStrengths } from '../../../shared/dynasty/strength.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { ROLE_LABEL, type TeamId } from '../../../shared/types.ts';
import { StrengthLine } from '../Strength.tsx';
import { DetailPage } from './DetailPage.tsx';
import { PName, teamName } from './parts.tsx';

/** A franchise's page: overall and rank, its best XI as team strength sees it, and the whole squad. */
export function TeamPage({ l, id, onClose, onPlayer }: { l: League; id: TeamId; onClose: () => void; onPlayer: (id: string) => void }) {
  const { strengths, ranks } = leagueStrengths(l);
  const s = strengths[id]!, n = Object.keys(strengths).length;
  const squad = squadOf(l, id).sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));
  const xi = new Set(s.xi);
  const numbers = shirtNumbers(l,id);
  const t = l.teams[id]!;
  const rivals = Object.keys(l.teams).filter(x=>x!==id).map(x=>({id:x,...rivalry(l,id,x)}))
    .filter(r=>r.rating>0).sort((a,b)=>b.rating-a.rating).slice(0,4);
  return (
    <DetailPage title={teamName(id)} onClose={onClose}>
      <p className="muted">{id === l.userTeam ? 'Your franchise.' : `AI owner: ${l.rules.styles[t.style].label.toLowerCase()}.`} {squad.length} players, {squad.filter((p) => p.overseas).length} overseas, {formatCr(t.purse)} in the purse.</p>
      <StrengthLine s={s} rank={ranks[id]!} of={n} />
      {id !== l.userTeam && <p className="muted">You are {ranks[l.userTeam]! < ranks[id]! ? 'ahead of' : 'behind'} them: {strengths[l.userTeam]!.overall.toFixed(1)} against {s.overall.toFixed(1)}.</p>}
      {!!rivals.length && <details className="adv"><summary>Rivals · <TeamLink id={rivals[0]!.id}/> leads the list</summary>
        {rivals.map(r=><p key={r.id}><strong><TeamLink id={r.id}>{r.id}</TeamLink> · {r.rating}/100</strong> · {r.wins}W {r.losses}L · <Mentions>{r.reasons.join(' · ')}</Mentions></p>)}
      </details>}
      <div className="split">
        <section><h3>Best XI on ratings</h3>
          <ol className="rows">{squad.filter((p) => xi.has(p.id)).map((p) => <li key={p.id}><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>#{numbers.get(p.id)} · {ROLE_LABEL[p.role]}, {p.age}{p.injury ? `, injured (${p.injury.what})` : ''}</small></span></li>)}</ol>
          <p className="muted">The strongest lawful side on current ratings, ignoring form and injuries. Team overall is its average.</p>
        </section>
        <section><h3>Rest of the squad</h3>
          <ul className="rows">{squad.filter((p) => !xi.has(p.id)).map((p) => <li key={p.id}><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>#{numbers.get(p.id)} · {ROLE_LABEL[p.role]}, {p.age}{p.injury ? `, injured (${p.injury.what})` : ''}</small></span></li>)}</ul>
          <p className="muted">Depth is the average of the best five here.</p>
        </section>
      </div>
    </DetailPage>
  );
}
