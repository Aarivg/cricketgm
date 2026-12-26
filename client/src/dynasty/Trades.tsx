import { Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { starFloor } from '../../../shared/dynasty/tradeValue.ts';
import { useRef, useState } from 'react';
import { croreDigits, formatCr } from '../../../shared/money.ts';
import { nextFixture } from '../../../shared/dynasty/league.ts';
import { isAvailable, overall } from '../../../shared/dynasty/lineup.ts';
import { needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { cashBids, findTrade, inbox, moved, reviewTrade, tradeBudget, tradeOpen, tradeValue, type DealType } from '../../../shared/dynasty/trades.ts';
import type { League, TradeInquiry, TradeOffer } from '../../../shared/dynasty/types.ts';
import { Dialog, Paddle } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { niceDate, PName, teamName } from './parts.tsx';

type Props = { target?: string; initial?: TradeOffer; game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void };
const fee = (cash: number) => cash === 0 ? 'No cash' : (cash > 0 ? 'You pay ' : 'You receive ') + formatCr(Math.abs(cash));

function Terms({ l, offer, club = l.userTeam }: { l: League; offer: TradeOffer; club?: string }) {
  const mine = club === l.userTeam;
  const names = (ids: string[], cash: number) =>
    [...ids.map(id => l.players[id]!.name), ...(cash > 0 ? [formatCr(cash)] : [])].join(' + ') || '—';
  return <dl className="kv">
    <div><dt><Mentions>{mine ? 'You send' : club + ' send'}</Mentions></dt><dd><Mentions>{names(offer.give, offer.cash)}</Mentions></dd></div>
    <div><dt><Mentions>{mine ? 'You get' : offer.partner + ' send'}</Mentions></dt><dd><Mentions>{names(offer.get, -offer.cash)}</Mentions></dd></div>
    {!!offer.share&&<div><dt>Salary retained</dt><dd><Mentions>{offer.share>0?club:offer.partner}</Mentions> pays {Math.abs(offer.share)}% of remaining wages</dd></div>}
    {!!offer.bonus&&<div><dt>Conditional fee</dt><dd>{formatCr(offer.bonus)} · {offer.clause==='appearances'?'5 appearances by first arrival':offer.clause}</dd></div>}
  </dl>;
}

function Estimate({l,offer:{give,get}}: {l:League;offer:TradeOffer}) {
  return <div className="trade-estimate">
    <strong>Estimated player value</strong>
    <dl className="kv">{[...give,...get].map(id=>{
      const p=l.players[id]!;
      return <div key={id}><dt><PlayerLink id={p.id}>{p.name}</PlayerLink></dt><dd>{formatCr(tradeValue(l,p))}</dd></div>;
    })}</dl>
    <small>Estimates include age, form and contract length. Returning players count toward the minimum for a star.</small>
  </div>;
}

function Roster({ l, id, selected, toggle, onPlayer, after, cash }: {
  l: League; id: string; selected: string[]; toggle: (player: string) => void;
  onPlayer: Props['onPlayer']; after?: number; cash: number;
}) {
  const [filter,setFilter] = usePageState('Trades.filter' + id, '');
  const [sort,setSort] = usePageState<'Ovr'|'Age'|'Salary'|'Ends'>('Trades.sort' + id, 'Ovr');
  const [reverse,setReverse] = usePageState('Trades.reverse' + id, false);
  const squad = squadOf(l,id);
  const value = (p: typeof squad[number]) => sort === 'Ovr' ? overall(p) : sort === 'Age' ? p.age :
    sort === 'Ends' ? p.contract!.until : p.contract!.salary;
  const visible = squad.filter(p => selected.includes(p.id) ||
    (p.name + ' ' + p.role).toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a,b) => Number(selected.includes(b.id))-Number(selected.includes(a.id)) || (reverse ? value(a)-value(b) : value(b)-value(a)));
  const date = nextFixture(l)?.date ?? null;
  const budget = tradeBudget(l,id);
  const balance = (now: number, next?: number) => <>{formatCr(now)}{next !== undefined && now !== next &&
    <strong className={next < 0 ? 'trade-error' : ''}> → {formatCr(next)}</strong>}</>;
  return <section className="club-card trade-roster">
    <header className="deal-side"><TeamLink id={id} className="club-badge"><Paddle id={id} size="s"/></TeamLink><h2><TeamLink id={id}>{teamName(id)}</TeamLink></h2>
      <strong>{id === l.userTeam ? 'Send' : 'Receive'} {selected.length}/2</strong></header>
    <div className="muted">{squad.length} players · {needsSummary(squad)}</div>
    <dl className="kv">
      <div><dt>Club cash</dt><dd>{balance(budget,budget - cash)}</dd></div>
      <div><dt>Salary room</dt><dd>{balance(l.teams[id]!.purse,after)}</dd></div>
    </dl>
    <label className="field"><input aria-label={'Search ' + id} type="search" placeholder="Search name or role" value={filter} onChange={e => setFilter(e.target.value)} /></label>
    <div className="trade-list"><table className="stats">
      <thead><tr><th>Player</th><th>Role</th>
        {(['Age','Ovr','Salary','Ends'] as const).map(k =>
          <th key={k} aria-sort={sort !== k ? 'none' : reverse ? 'ascending' : 'descending'}>
            <button onClick={() => { setSort(k); setReverse(sort === k ? !reverse : k === 'Age' || k === 'Ends'); }}>
              {k}{k === sort ? reverse ? ' ↑' : ' ↓' : ''}
            </button>
          </th>)}
      </tr></thead>
      <tbody>{visible.map(p => {
        const picked = selected.includes(p.id);
        const status = moved(l,p.id) ? 'Already traded' : !isAvailable(p,date) ? 'Unavailable' : '';
        return <tr key={p.id} className={picked ? 'picked' : ''}>
          <td><div>
            <input type="checkbox" aria-label={'Select ' + p.name} checked={picked}
              disabled={!picked && (!!status || selected.length === 2)} onChange={() => toggle(p.id)} />
            <span><PName p={p} onOpen={onPlayer}/>{status ? <small>{status}</small> : !!starFloor(p) && <small>Star · min {formatCr(starFloor(p))}</small>}</span>
          </div></td>
          <td>{p.role}</td><td>{p.age}</td><td><b>{overall(p)}</b></td>
          <td>{formatCr(p.contract!.salary)}</td><td>{p.contract!.until}</td>
        </tr>;
      })}</tbody>
    </table>{!visible.length && <p className="muted">No players found.</p>}</div>
  </section>;
}

export function Trades({ game, view, onPlayer, target, initial }: Props) {
  const l = view.league;
  const rivals = Object.keys(l.teams).filter(t => t !== l.userTeam && tradeOpen(l,t));
  const open = tradeOpen(l,l.userTeam) && rivals.length > 0;
  const initialClub = target && l.players[target]?.contract?.teamId;
  const [page,setPage] = usePageState<'Build trade'|'Inbox'|'Trade history'>('Trades.page', target === 'inbox' ? 'Inbox' : target==='history'?'Trade history': open ? 'Build trade' : 'Trade history');
  const [draft,setDraft] = usePageState<Omit<TradeOffer,'cash'>>('Trades.draft', initial ?? {
    partner: initialClub && initialClub !== l.userTeam ? initialClub : rivals[0] ?? '',
    give: target && initialClub === l.userTeam ? [target] : [],
    get: target && initialClub && initialClub !== l.userTeam ? [target] : [],
  });
  const [receive,setReceive] = usePageState('Trades.receive', (initial?.cash ?? 0) < 0);
  const [amount,setAmount] = usePageState('Trades.amount', initial?.cash ? croreDigits(Math.abs(initial.cash)) : '');
  const [confirm,setConfirm] = useState(false);
  const [reply,setReply] = useState<string>();
  const [mine,setMine] = usePageState('Trades.mine', false);
  const responses = inbox(l);
  const history = (l.trades ?? []).filter(t => !mine || t.club === l.userTeam || t.partner === l.userTeam);
  const input = useRef<HTMLInputElement>(null);
  const [message,setMessage] = useState('');
  const { partner, give, get } = draft;
  const valid = /^\d{0,6}(\.\d{0,2})?$/.test(amount) && amount !== '.';
  const cash = valid ? Math.round(Number(amount)*100) * (receive ? -1 : 1) : 0;
  const offer = { ...draft, cash };
  const review = reviewTrade(l,offer);
  const issue = !valid ? 'Use a positive amount with up to two decimal places.' :
    review.ok && review.counter > l.career.budget ? partner + ' wants ' + formatCr(review.counter) + '. Include another player or choose a cheaper target.' :
    review.issue;
  const setCash = (n: number) => { setReceive(n < 0); setAmount(n ? croreDigits(Math.abs(n)) : ''); };
  function change(next: typeof draft, n = 0) {
    if (next.partner !== partner || !(next.give.length + next.get.length)) setReply(undefined);
    setDraft(next);
    setCash(n);
    setMessage('');
  }
  const toggle = (side: 'give' | 'get', id: string) => {
    const ids = draft[side];
    change({ ...draft, [side]: ids.includes(id) ? ids.filter(x => x !== id) : [...ids,id] },cash);
  };
  function suggest(kind: DealType) {
    const match = findTrade(l,kind);
    if (!match) {
      setMessage(kind === 'Swap' ? 'No even swap available. Try adding cash or a second player.' :
        'No cash-only deal fits the current squads and budgets. Try a swap.');
      return;
    }
    setReply(undefined);
    change({ partner: match.partner, give: match.give, get: match.get }, match.cash);
  }
  function respond(q: TradeInquiry, accept: boolean) {
    change({ partner: q.partner, give: q.give, get: q.get },q.cash);
    setPage('Build trade');
    setReply(q.id);
    if (accept) setConfirm(true);
    else requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
      input.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  const reset = review.ok && review.ours.reset;
  const drafts = l.savedTrades ?? [];
  const saved = drafts.some(d => d.season === l.season && d.partner === partner && d.cash === cash && d.share===draft.share && d.clause===draft.clause && d.bonus===draft.bonus &&
    d.give.length === give.length && d.get.length === get.length && d.give.every(id => give.includes(id)) && d.get.every(id => get.includes(id)));
  const markets = !get.length ? cashBids(l,give) : [];
  return <div className="trade-room">
    {page==='Build trade'&&target==='inbox'&&<button className="linkish" onClick={()=>setPage('Inbox')}>← Back to offers</button>}
    {page === 'Build trade' && open && <details>
      <summary style={{cursor:'pointer'}}>Untouchable players</summary>
      <p>Exclude these players from new incoming proposals and suggested trades. You can still offer them manually.</p>
      <div className="row" style={{flexWrap:'wrap'}}>{squadOf(l,l.userTeam).map(p=>{
        const ids=l.protectedPlayers??[], checked=ids.includes(p.id);
        return <label key={p.id}><input type="checkbox" checked={checked} onChange={()=>game.updateOffice({protectedPlayers:checked?ids.filter(id=>id!==p.id):[...ids,p.id]})}/> <PlayerLink id={p.id}>{p.name}</PlayerLink></label>
      })}</div>
    </details>}
    {page === 'Build trade' && <div className="trade-bar deal-tools">
      {open ? <>
        <strong>Find a deal</strong>
        {(['Buy','Sell','Swap'] as const).map(k => <button key={k} className="btn btn-line" onClick={() => suggest(k)}>{k}</button>)}
      </> : <p>Trading is closed for this season.{l.rules.earlyDeadline && ' Both clubs need at least three league games left.'}</p>}
      {open && <label className="field">Trade partner
        <select value={partner} onChange={e => change({ partner: e.target.value, give, get: [] })}>
          {rivals.map(id => <option key={id} value={id}>{id} · {teamName(id)}</option>)}
        </select>
      </label>}
    </div>}
    {page === 'Inbox' && !responses.length && <p className="muted">No pending offers. Rival franchises can send offers during the regular season.</p>}
    {page === 'Inbox' && responses.map(q => {
      const deadline = l.fixtures.find(f => f.round === q.deadline && [f.home,f.away].includes(l.userTeam));
      const terms = reviewTrade(l,q);
      return <article key={q.id} className="club-card trade-grid trade-inbox">
        <div>
          <h2>Offer from <TeamLink id={q.partner}>{q.partner}</TeamLink></h2>
          <span className="trade-due">Before round {q.deadline}{deadline && ' · ' + niceDate(deadline.date)}</span>
          <p><Mentions>{q.reason}</Mentions></p>
          <div className="trade-bar">
            <button className="btn btn-main" disabled={view.busy || !!terms.issue} onClick={() => respond(q,true)}>Accept offer</button>
            <button className="btn btn-line" disabled={view.busy} onClick={() => respond(q,false)}>Counter</button>
            <button className="btn btn-quiet" disabled={view.busy} onClick={() => {
              game.decline(q.id);
              if (reply === q.id) change({ partner, give: [], get: [] });
            }}>Decline</button>
          </div>
          {terms.issue && <p className="trade-error">{terms.issue}</p>}
        </div>
        <div>
          <Terms l={l} offer={q} />
          {[...q.give,...q.get].map(id => {
            const p = l.players[id]!;
            return <div key={id} className="trade-player">
              <PName p={p} onOpen={onPlayer} />
              <small>{p.role} · {overall(p)} OVR · Age {p.age} · {formatCr(p.contract!.salary)} until {p.contract!.until}</small>
            </div>;
          })}
          {terms.ok && <p className="muted">After trade · {formatCr(l.career.budget - q.cash)} cash · {formatCr(terms.ours.team.purse)} salary room</p>}
        </div>
      </article>;
    })}
    {open && page === 'Build trade' && <>
      {message && <div role="status" className="trade-error">{message}</div>}
      <div className="trade-grid deal-sides">
        <Roster l={l} id={l.userTeam} selected={give} toggle={id => toggle('give',id)} onPlayer={onPlayer}
          after={review.ok ? review.ours.team.purse : undefined} cash={cash} />
        <Roster key={partner} l={l} id={partner} selected={get} toggle={id => toggle('get',id)} onPlayer={onPlayer}
          after={review.ok ? review.theirs.team.purse : undefined} cash={-cash} />
      </div>
      {give.length > 0 && !get.length && <div className="trade-bar market">
        <strong>Cash bids</strong>
        {markets.length === 0 && <span className="muted">No clubs can take this package for cash.</span>}
        {markets.map(bid => <button className="btn btn-line" key={bid.partner}
          onClick={() => change({ partner:bid.partner, give, get:[] },bid.cash)}>
          {bid.partner} · {formatCr(-bid.cash)}
        </button>)}
      </div>}
      <section className="club-card trade-grid trade-offer">
        <div>
          <h2>{reply ? 'Counteroffer to' : 'Offer to'} <TeamLink id={partner}>{partner}</TeamLink></h2>
          <Terms l={l} offer={offer} />
          {!!(give.length + get.length) && <Estimate l={l} offer={offer}/>}
          <div className="filters">
            <label className="field">Remaining wages retained by sender
              <select value={draft.share??0} onChange={e=>setDraft({...draft,share:+e.target.value})}>
                <option value={0}>None</option>
                {[10,25,50].flatMap(p=>[<option key={p} value={p}>You pay {p}%</option>,<option key={-p} value={-p}>{partner} pays {p}%</option>])}
              </select>
            </label>
            <label className="field">Bonus if your club reaches
              <select value={draft.clause??'playoffs'} onChange={e=>setDraft({...draft,clause:e.target.value as TradeOffer['clause']})}>
                <option value="playoffs">Playoffs</option><option value="title">Championship win</option><option value="appearances">5 games by first arrival</option>
              </select>
            </label>
            <label className="field">Bonus held until season end (₹L)
              <input type="number" value={draft.bonus??0} min={0} max={300} onChange={e=>setDraft({...draft,clause:draft.clause??'playoffs',bonus:+e.target.value})}/>
            </label>
            <label className="field">Cash
              <select value={receive ? 'receive' : 'pay'} onChange={e => setReceive(e.target.value === 'receive')}>
                <option value="pay">Pay</option><option value="receive">Receive</option>
              </select>
            </label>
            <label className="field">Amount (₹ Cr)
              <input ref={input} inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
            </label>
          </div>
        </div>
        <div>
          <p role="status" className={issue ? (give.length + get.length ? 'trade-error' : 'muted') : 'trade-ready'}>
            <Mentions>{issue || partner + ' accepts these terms.'}</Mentions>
          </p>
          {valid && review.ok && (!reply || issue) && review.counter !== cash && review.counter <= l.career.budget &&
            <button className="btn btn-line" onClick={() => setCash(review.counter)}>
              {issue ? 'Counteroffer' : 'Best terms'} · {fee(review.counter)}
            </button>}
          {review.ok && <p className="deal-effect">Your payroll change · {formatCr(l.teams[l.userTeam]!.purse - review.ours.team.purse)}<br/>
            Remaining salary room · {formatCr(review.ours.team.purse)}</p>}
          <small className="muted">Cash comes from club funds. Full salaries count against the receiving club’s purse.</small>
          <div className="trade-bar">
            <button className="btn btn-main" disabled={!!issue || view.busy} onClick={() => setConfirm(true)}>Review trade</button>
            <button className="btn btn-line" disabled={view.busy || !valid || !(give.length + get.length) || saved || drafts.length >= 100}
              onClick={() => game.updateOffice({ savedTrades:[{ ...offer,season:l.season }, ...drafts] })}>
              {saved ? 'Saved' : drafts.length >= 100 ? 'Drafts full' : 'Save trade'}
            </button>
            <button className="btn btn-line" onClick={() => change({ partner, give: [], get: [] })}>Clear</button>
          </div>
        </div>
      </section>
      {confirm && <Dialog title={'Trade with ' + partner} onClose={() => setConfirm(false)}>
        <div className="trade-room">
          <Terms l={l} offer={offer} />
          {!!(give.length + get.length) && <Estimate l={l} offer={offer}/>}
          <strong>Club cash after trade · {formatCr(l.career.budget - cash-(draft.bonus??0))}</strong>
          {reset && <span className="trade-error">A starter is leaving. Your XI and substitutes will return to automatic selection.</span>}
          <p>This trade takes effect immediately. These players cannot move again this regular season.</p>
          <button className="btn btn-main" disabled={!!issue || view.busy} onClick={() => {
            setConfirm(false);
            if (game.trade(offer,reply)) change({ partner, give: [], get: [] });
          }}>Confirm trade</button>
        </div>
      </Dialog>}
    </>}
    {page === 'Trade history' && <>
    {!!l.inquiries?.length && <details className="adv">
      <summary>Offer history · {l.season}</summary>
      {[...l.inquiries].reverse().map(q => <div key={q.id} className="club-card">
        <h3>Round {q.round} · <TeamLink id={q.partner}>{q.partner}</TeamLink> · {q.status}</h3>
        <Terms l={l} offer={q} />
      </div>)}
    </details>}
    <div className="trade-bar">
      <h2>League trades</h2>
      <label className="check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />Only <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink></label>
    </div>
    {!history.length && <p className="muted">No completed trades yet.</p>}
    {[...history].reverse().map(t => <article className="club-card" key={t.season + '-' + (t.give[0] ?? t.get[0])}>
      <h3>{niceDate(t.date)} {t.season} · <TeamLink id={t.club}>{t.club}</TeamLink> ↔ <TeamLink id={t.partner}>{t.partner}</TeamLink></h3><Terms l={l} offer={t} club={t.club} />
      {t.reason && <p className="muted"><Mentions>{t.reason}</Mentions></p>}
    </article>)}
    </>}
  </div>;
}
