import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { starFloor } from '../../../shared/dynasty/tradeValue.ts';
import { isMegaSeason } from '../../../shared/dynasty/rules.ts';
import { TransferWindow } from './Career.tsx';
import { usePageState } from './useLeaguePage.ts';
import { nextFixture } from '../../../shared/dynasty/league.ts';
import { squadOf } from '../../../shared/dynasty/owners.ts';
import { isAvailable, overall } from '../../../shared/dynasty/lineup.ts';
import { cashBids, moved, tradeOpen } from '../../../shared/dynasty/trades.ts';
import type { TradeOffer } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import type { DynastyGame, DynastyView } from './game.ts';
import { PName, teamName } from './parts.tsx';

interface Props {
  page: 'block' | 'saved'; game: DynastyGame; view: DynastyView;
  tradeFor: (offer: TradeOffer) => void; onPlayer: (id: string) => void;
}

export function TradeDesk({ page, game, view, tradeFor, onPlayer }: Props) {
  const l = view.league;
  const [pick,setPick] = usePageState<string[]>('tradeDesk.pick',[]);
  const drafts = l.savedTrades ?? [];
  const date = nextFixture(l)?.date ?? null;
  const canMove = (id: string) => !moved(l,id) && isAvailable(l.players[id]!,date);
  const squad = squadOf(l,l.userTeam).sort((a,b) => overall(b) - overall(a));
  const give = squad.filter(p => pick.includes(p.id) && canMove(p.id)).map(p => p.id);
  const names = (ids: string[]) => ids.map(id => l.players[id]?.name ?? 'Unknown player').join(', ') || '—';
  if (page === 'saved') return <>
    <p className="muted">Save a proposal from Trade. Reopening a draft checks today’s squads and budgets before you confirm.</p>
    {!drafts.length && <p>No saved trades yet.</p>}
    {drafts.map((draft,i) => {
      const current = draft.season === l.season && tradeOpen(l,l.userTeam) && tradeOpen(l,draft.partner) &&
        draft.give.every(id => l.players[id]?.contract?.teamId === l.userTeam && canMove(id)) &&
        draft.get.every(id => l.players[id]?.contract?.teamId === draft.partner && canMove(id));
      return <section className="office-line" key={i}>
        <div><strong>{draft.season} · <TeamLink id={draft.partner}>{draft.partner}</TeamLink></strong>
          <p>Send <Mentions>{names(draft.give)}</Mentions> · Receive <Mentions>{names(draft.get)}</Mentions></p>
          <small>{draft.cash ? (draft.cash > 0 ? 'Pay ' : 'Receive ') + formatCr(Math.abs(draft.cash)) : 'No cash'}{!current && ' · No longer available'}</small>
        </div>
        <button className="btn btn-line" disabled={!current || view.busy} onClick={() => tradeFor(draft)}>Open draft</button>
        <button className="btn btn-quiet" disabled={view.busy} onClick={() => game.updateOffice({savedTrades:drafts.filter((_,j) => i !== j)})}>Remove</button>
      </section>;
    })}
  </>;
  if (l.phase === 'offseason' && !isMegaSeason(l.rules,l.season)) {
    return <TransferWindow expanded l={l} game={game} onPlayer={onPlayer}/>;
  }
  if (!tradeOpen(l,l.userTeam)) return <p>Put players on the trading block between regular-season matches. Both teams need at least {l.rules.earlyDeadline?'three matches':'one match'} left.</p>;
  const offers = cashBids(l,give);
  const floor = give.reduce((sum,id)=>sum+starFloor(l.players[id]!),0);
  return <div className="pre">
    <section><h2>Shop players</h2><p className="muted">Select up to two available players to see cash offers from other franchises.</p>
      <ul className="rows">{squad.map(p => <li key={p.id}>
        <input type="checkbox" aria-label={'Shop '+p.name} checked={give.includes(p.id)} disabled={!canMove(p.id) || (!give.includes(p.id) && give.length === 2)}
          onChange={e => setPick(e.target.checked ? [...give,p.id] : give.filter(id => id !== p.id))}/>
        <span className="r-name"><PName p={p} onOpen={onPlayer}/><small>{p.role} · {overall(p)} Ovr{!canMove(p.id) && ' · Unavailable'}</small></span>
        {formatCr(p.contract!.salary)}
      </li>)}</ul>
    </section>
    <section><h2>Cash offers</h2>
      {floor > 0 && <p>Star minimum · {formatCr(floor)} in cash or player value. Clubs below that budget need to send players back.</p>}
      {!offers.length && <p className="muted">{give.length ? 'No club can take that package for cash. Try a player swap in Trade.' : 'Choose players to see offers.'}</p>}
      {offers.map(o => <div className="office-line" key={o.partner}>
        <span><TeamLink id={o.partner}>{teamName(o.partner)}</TeamLink></span><b>{formatCr(-o.cash)}</b>
        <button className="btn btn-line" disabled={view.busy} onClick={() => tradeFor(o)}>Review</button>
      </div>)}
    </section>
  </div>;
}
