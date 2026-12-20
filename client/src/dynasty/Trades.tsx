import { useRef, useState } from 'react';
import { croreDigits, formatCr } from '../../../shared/money.ts';
import { nextFixture } from '../../../shared/dynasty/league.ts';
import { isAvailable, overall } from '../../../shared/dynasty/lineup.ts';
import { needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { findTrade, inbox, moved, reviewTrade, tradeBudget, tradeOpen, type DealType } from '../../../shared/dynasty/trades.ts';
import type { League, TradeInquiry, TradeOffer } from '../../../shared/dynasty/types.ts';
import { Dialog } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { niceDate, PName, teamName } from './parts.tsx';

type Props = { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void };
const fee = (cash: number) => cash === 0 ? 'No cash' : (cash > 0 ? 'You pay ' : 'You receive ') + formatCr(Math.abs(cash));

function Terms({ l, offer, club = l.userTeam }: { l: League; offer: TradeOffer; club?: string }) {
  const mine = club === l.userTeam;
  const names = (ids: string[], cash: number) =>
    [...ids.map(id => l.players[id]!.name), ...(cash > 0 ? [formatCr(cash)] : [])].join(' + ') || '—';
  return <dl className="kv">
    <div><dt>{mine ? 'You send' : club + ' send'}</dt><dd>{names(offer.give, offer.cash)}</dd></div>
    <div><dt>{mine ? 'You get' : offer.partner + ' send'}</dt><dd>{names(offer.get, -offer.cash)}</dd></div>
  </dl>;
}

function Roster({ l, id, selected, toggle, onPlayer, after, cash }: {
  l: League; id: string; selected: string[]; toggle: (player: string) => void;
  onPlayer: Props['onPlayer']; after?: number; cash: number;
}) {
  const [filter,setFilter] = useState('');
  const squad = squadOf(l,id);
  const visible = squad.filter(p => selected.includes(p.id) ||
    (p.name + ' ' + p.role).toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a,b) => Number(selected.includes(b.id))-Number(selected.includes(a.id)) || overall(b)-overall(a));
  const date = nextFixture(l)?.date ?? null;
  const budget = tradeBudget(l,id);
  const balance = (now: number, next?: number) => <>{formatCr(now)}{next !== undefined && now !== next &&
    <strong className={next < 0 ? 'trade-error' : ''}> → {formatCr(next)}</strong>}</>;
  return <section className="club-card trade-roster">
    <h2>{id} · {id === l.userTeam ? 'You send' : 'You receive'} ({selected.length}/2)</h2>
    <div className="muted">{squad.length} players · {needsSummary(squad)}</div>
    <dl className="kv">
      <div><dt>Club cash</dt><dd>{balance(budget,budget - cash)}</dd></div>
      <div><dt>Salary room</dt><dd>{balance(l.teams[id]!.purse,after)}</dd></div>
    </dl>
    <label className="field"><input aria-label={'Search ' + id} type="search" placeholder="Search name or role" value={filter} onChange={e => setFilter(e.target.value)} /></label>
    <ul className="trade-list">
      {visible.map(p => {
        const picked = selected.includes(p.id);
        const status = moved(l,p.id) ? 'Traded' : !isAvailable(p,date) ? 'Unavailable' : '';
        return <li key={p.id} className={picked ? 'picked' : ''}>
          <input type="checkbox" aria-label={'Select ' + p.name} checked={picked}
            disabled={!picked && (!!status || selected.length === 2)} onChange={() => toggle(p.id)} />
          <div><PName p={p} onOpen={onPlayer} />
            <small>{p.role} · {overall(p)} OVR · Age {p.age}{status && ' · ' + status}</small></div>
          <div>{formatCr(p.contract!.salary)}<small>until {p.contract!.until}</small></div>
        </li>;
      })}
      {!visible.length && <li>No players found.</li>}
    </ul>
  </section>;
}

export function Trades({ game, view, onPlayer }: Props) {
  const l = view.league;
  const rivals = Object.keys(l.teams).filter(t => t !== l.userTeam && tradeOpen(l,t));
  const open = tradeOpen(l,l.userTeam) && rivals.length > 0;
  const [draft,setDraft] = useState<Omit<TradeOffer,'cash'>>({ partner: rivals[0] ?? '', give: [], get: [] });
  const [receive,setReceive] = useState(false);
  const [amount,setAmount] = useState('');
  const [confirm,setConfirm] = useState(false);
  const [reply,setReply] = useState<string>();
  const [mine,setMine] = useState(false);
  const responses = inbox(l);
  const history = (l.trades ?? []).filter(t => !mine || t.club === l.userTeam);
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
    change({ ...draft, [side]: ids.includes(id) ? ids.filter(x => x !== id) : [...ids,id] });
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
    setReply(q.id);
    if (accept) setConfirm(true);
    else requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
      input.current?.scrollIntoView({ block: 'center' });
    });
  }
  const reset = review.ok && review.ours.reset;
  return <div className="trade-room">
    <div className="trade-bar">
      <div><h2>Trade centre</h2><span className="muted">{open ?
        'Trade until either club finishes its regular season. Each player can move once per season.' :
        'Trading is closed for this season.'}</span></div>
      {open && <label className="field">Trade partner
        <select value={partner} onChange={e => change({ partner: e.target.value, give, get: [] })}>
          {rivals.map(id => <option key={id} value={id}>{id} · {teamName(id)}</option>)}
        </select>
      </label>}
    </div>
    {responses.map(q => {
      const deadline = l.fixtures.find(f => f.round === q.deadline && [f.home,f.away].includes(l.userTeam));
      const terms = reviewTrade(l,q);
      return <article key={q.id} className="club-card trade-grid trade-inbox">
        <div>
          <h2>Offer from {q.partner}</h2>
          <span className="trade-due">Before round {q.deadline}{deadline && ' · ' + niceDate(deadline.date)}</span>
          <p>{q.reason}</p>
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
    {open && <>
      <div className="trade-bar">
        <strong>Find a deal</strong>
        {(['Buy','Sell','Swap'] as const).map(k => <button key={k} className="btn btn-line" onClick={() => suggest(k)}>{k}</button>)}
        <span className="muted">Preview an offer from across the league.</span>
      </div>
      {message && <div role="status" className="trade-error">{message}</div>}
      <div className="trade-grid">
        <Roster l={l} id={l.userTeam} selected={give} toggle={id => toggle('give',id)} onPlayer={onPlayer}
          after={review.ok ? review.ours.team.purse : undefined} cash={cash} />
        <Roster key={partner} l={l} id={partner} selected={get} toggle={id => toggle('get',id)} onPlayer={onPlayer}
          after={review.ok ? review.theirs.team.purse : undefined} cash={-cash} />
      </div>
      <section className="club-card trade-grid trade-offer">
        <div>
          <h2>{reply ? 'Counteroffer to' : 'Offer to'} {partner}</h2>
          <Terms l={l} offer={offer} />
          <div className="filters">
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
            {issue || partner + ' accepts these terms.'}
          </p>
          {valid && review.ok && (!reply || issue) && review.counter !== cash && review.counter <= l.career.budget &&
            <button className="btn btn-line" onClick={() => setCash(review.counter)}>
              {issue ? 'Counteroffer' : 'Best terms'} · {fee(review.counter)}
            </button>}
          <p className="muted">Cash uses club funds. The full salary moves with the contract and counts against the new club’s purse.</p>
          <div className="trade-bar">
            <button className="btn btn-main" disabled={!!issue || view.busy} onClick={() => setConfirm(true)}>Review trade</button>
            <button className="btn btn-line" onClick={() => change({ partner, give: [], get: [] })}>Clear</button>
          </div>
        </div>
      </section>
      {confirm && <Dialog title={'Trade with ' + partner} onClose={() => setConfirm(false)}>
        <div className="trade-room">
          <Terms l={l} offer={offer} />
          <strong>Club cash after trade · {formatCr(l.career.budget - cash)}</strong>
          {reset && <span className="trade-error">A starter is leaving. Your XI and substitutes will return to automatic selection.</span>}
          <p>This trade takes effect immediately. These players cannot move again this regular season.</p>
          <button className="btn btn-main" disabled={!!issue || view.busy} onClick={() => {
            setConfirm(false);
            if (game.trade(offer,reply)) change({ partner, give: [], get: [] });
          }}>Confirm trade</button>
        </div>
      </Dialog>}
    </>}
    {!!l.inquiries?.length && <details className="adv">
      <summary>Offer history · {l.season}</summary>
      {[...l.inquiries].reverse().map(q => <div key={q.id} className="club-card">
        <h3>Round {q.round} · {q.partner} · {q.status}</h3>
        <Terms l={l} offer={q} />
      </div>)}
    </details>}
    <div className="trade-bar">
      <h2>League trades</h2>
      <label className="check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />Only {l.userTeam}</label>
    </div>
    {!history.length && <p className="muted">No completed trades yet.</p>}
    {[...history].reverse().map(t => <article className="club-card" key={t.season + '-' + (t.give[0] ?? t.get[0])}>
      <h3>{niceDate(t.date)} {t.season} · {t.club} ↔ {t.partner}</h3><Terms l={l} offer={t} club={t.club} />
      {t.reason && <p className="muted">{t.reason}</p>}
    </article>)}
  </div>;
}
