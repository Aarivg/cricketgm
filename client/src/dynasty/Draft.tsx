import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { brand } from '../../../shared/data.ts';
import { formatCr } from '../../../shared/money.ts';
import { draftDone } from '../../../shared/dynasty/league.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { ROLE_LABEL } from '../../../shared/types.ts';
import { Paddle } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { PName, Src, teamName } from './parts.tsx';

export const joinNames = (ids: readonly string[]) => ids.map(teamName).join(' and ');

/** New franchises pick from the players nobody retained, before the mega auction opens. */
export function ExpansionDraft({ game, view, onPlayer }: { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void }) {
  const l = view.league, d = l.draft!, x = l.rules.expansion;
  const done = draftDone(l), clock = d.order[d.picks.length];
  const taken = new Set(d.picks.map((p) => p.playerId));
  const lost = d.picks.filter((p) => p.from === l.userTeam);
  const best = d.pool.filter((p) => !taken.has(p.playerId)).map((p) => ({ ...p, p: l.players[p.playerId]! })).sort((a, b) => overall(b.p) - overall(a.p) || (a.playerId < b.playerId ? -1 : 1));
  const last = d.picks[d.picks.length - 1];
  return (
    <div className="dyn-page with-dock">
      <h1>{l.season} expansion draft</h1>
      <p className="lede"><Mentions>{joinNames(d.teams)}</Mentions> join the league. They take turns picking from the players nobody retained, up to {x.picks} each and no more than {x.maxFromOneTeam} from any one team. <Src kind="sim">Fictional teams</Src></p>
      <div className="draft-teams">
        {d.teams.map((id) => {
          const picks = d.picks.filter((p) => p.teamId === id);
          const slots = d.order.filter((t) => t === id).length;
          return (
            <section key={id} className={clock === id ? 'draft-team on-clock' : 'draft-team'} aria-label={teamName(id)}>
              <header><TeamLink id={id} className="club-badge"><Paddle id={id} size="m" /></TeamLink><div><h2><TeamLink id={id}>{brand(id).name}</TeamLink></h2><small>{formatCr(l.teams[id]!.purse)} left, {l.rules.styles[l.teams[id]!.style].label.toLowerCase()}</small></div></header>
              <ol className="rows">
                {Array.from({ length: slots }, (_, i) => {
                  const p = picks[i], who = p?.playerId ? l.players[p.playerId]! : null;
                  return <li key={i} className={p && p === last ? 'latest' : ''}>{who && p
                    ? <><span className="r-rating">{overall(who)}</span><span className="r-name"><PName p={who} onOpen={onPlayer} /><small>{ROLE_LABEL[who.role]}, from <Mentions>{p.from === l.userTeam ? 'your squad' : p.from}</Mentions></small></span><span className="r-price">{formatCr(p.cost)}</span></>
                    : <span className="muted">{p ? 'Passed, keeping the money for the auction' : i === picks.length && clock === id ? 'Picking next' : `Pick ${i + 1}`}</span>}</li>;
                })}
              </ol>
            </section>
          );
        })}
      </div>
      {lost.length > 0 && <div className="banner"><span><Mentions>{lost.map((p) => l.players[p.playerId!]!.name).join(' and ')}</Mentions> {lost.length === 1 ? 'was' : 'were'} taken from your released players.</span></div>}
      <h2>Best still available</h2>
      <p className="muted">Anyone not drafted goes into the mega auction, where you can bid for them.</p>
      <ul className="rows">{best.slice(0, 12).map(({ p, from }) => <li key={p.id}><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{ROLE_LABEL[p.role]}, {p.age}, let go by {from === l.userTeam ? 'you' : <TeamLink id={from}/>}</small></span></li>)}</ul>
      <div className="dock"><div className="dock-in dock-one">
        <p className="sum" aria-live="polite"><Mentions>{done ? 'The draft is done.' : last ? `${last.teamId} ${last.playerId ? `picked ${l.players[last.playerId]!.name}` : 'passed'}. ${clock} is next.` : `${teamName(clock!)} picks first.`}</Mentions></p>
        {done
          ? <button className="btn btn-main" autoFocus onClick={() => game.closeDraft()}>Go to the mega auction</button>
          : <div className="row draft-go"><button className="btn btn-main" onClick={() => game.draftPick()}>Next pick</button><button className="btn btn-line" onClick={() => game.draftRest()}>Finish the draft</button></div>}
      </div></div>
    </div>
  );
}
