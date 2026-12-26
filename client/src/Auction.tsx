import { Mentions, PlayerLink, TeamLink } from './dynasty/LeagueLinks.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RULES, brand } from '../../shared/data.ts';
import { canMatch, leadingBid, nextBid, teamBlock } from '../../shared/engine.ts';
import { croreDigits, formatCr } from '../../shared/money.ts';
import type { AuctionState, TeamId } from '../../shared/types.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL } from '../../shared/types.ts';
import type { GameView } from './game.ts';
import { Dialog, Origin, Paddle, Roster, TeamFacts, teamStyle, useGameData } from './ui.tsx';
import { SaleNote, StrengthBoard, StrengthLine, useStrengths, type Strengths } from './Strength.tsx';

type Call = 'open' | 'once' | 'twice' | 'closing' | 'sold' | 'unsold' | 'paused';
const Cr = ({ v }: { v: number }) => <><small>₹</small>{croreDigits(v)}<small> Cr</small></>;

function useRemaining(g: GameView): number {
  const { lot, pausedRemaining } = g.auction;
  const read = useCallback(() => pausedRemaining ?? Math.max(0, (lot?.deadline ?? 0) - (Date.now() + g.clockOffset)), [pausedRemaining, lot?.deadline, g.clockOffset]);
  const [ms, setMs] = useState(read);
  useEffect(() => { setMs(read()); const t = setInterval(() => setMs(read()), 100); return () => clearInterval(t); }, [read]);
  return ms;
}

export function Auction({ g }: { g: GameView }) {
  const a = g.auction;
  const data = useGameData();
  const [inspect, setInspect] = useState<TeamId | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [tab, setTab] = useState<'bids' | 'squad' | 'teams' | 'lots'>('bids');
  const mine = g.me ? a.teams[g.me]! : null;
  const st = useStrengths(a);
  const nTeams = Object.keys(a.teams).length;
  const ownerOf = (id: TeamId) => brand(id).name + (g.owners[id] ? ` (${g.owners[id]})` : '');
  const needs = (id: TeamId) => {
    const roster = data.roster(a.teams[id]!).map(q => data.player(q.playerId).role);
    const gaps = ROLES.map(role => ({ role, count: data.targets[role] - roster.filter(x => x === role).length }))
      .filter(x => x.count > 0).sort((x, y) => y.count - x.count);
    return gaps.length ? 'Needs ' + gaps.map(x => `${x.count} ${x.role}`).join(' · ') : 'All roles covered';
  };
  const leaveText = g.dynasty ? 'Your dynasty is saved. Come back any time to this player and this bid.' : g.mode === 'solo'
    ? 'This ends your solo auction. You will not be able to come back to it.'
    : 'AI takes over your franchise and you cannot rejoin this auction. If you only need a moment, reload or close the tab and your seat is kept.';

  return (
    <div className="auction">
      <header className="bar">
        <span className="wordmark wordmark-s">Cricket GM</span>
        <span className="bar-note">{data.label}<span className="wide-only">{data.note}</span></span>
        {g.togglePause && a.phase === 'live' && <button className="btn btn-quiet" onClick={g.togglePause}>{a.pausedRemaining === null ? 'Pause' : 'Resume'}</button>}
        <button className="btn btn-quiet" onClick={() => setLeaving(true)}>Leave</button>
      </header>
      {!g.online && <p className="banner banner-warn" role="alert">Connection lost. Reconnecting, and your seat is held.</p>}

      {a.phase === 'break' ? <SetBreak g={g} onInspect={setInspect} st={st} /> : <Stage g={g} onInspect={setInspect} shortcuts={!inspect && !leaving} st={st} />}

      <div className="tabs" role="tablist" aria-label="Auction details">
        {([['bids', 'Bids'], ['squad', 'My squad'], ['teams', 'Teams'], ['lots', 'Lots']] as const).map(([id, label]) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      <div className="panels" data-tab={tab}>
        <section className="panel p-bids" id="panel-bids" aria-label="Recent bids"><h2>Recent bids</h2><RecentBids g={g} ownerOf={ownerOf} /></section>
        <section className="panel p-lots" id="panel-lots" aria-label="Lots"><Lots a={a} d={g.dynasty} /></section>
        <section className="panel p-squad" id="panel-squad" aria-label="My squad">
          <h2>My squad</h2>{mine ? <><TeamFacts state={mine} limits={a.limits} /><StrengthLine s={st.strengths[mine.id]!} rank={st.ranks[mine.id]!} of={nTeams} /><Roster state={mine} /></> : <p>You are watching without a franchise.</p>}
        </section>
        <section className="panel p-teams" id="panel-teams" aria-label="Teams">
          <h2>Team overalls</h2>
          <StrengthBoard st={st} me={g.me} onTeam={setInspect} name={(id) => data.player(id).name} />
          <h2>Purses &amp; needs</h2>
          <ul className="team-rows">
            {Object.keys(a.teams).sort((x, y) => a.teams[y]!.purse - a.teams[x]!.purse).map((id) => (
              <li key={id}><TeamLink id={id} target="_self" onClick={() => setInspect(id)} className={id === g.me ? 'mine' : ''}>
                <Paddle id={id} size="s" />
                <span className="tr-text">{ownerOf(id)}{g.away.includes(id) && ' (away)'}<small>{a.teams[id]!.squadCount} in squad, {a.teams[id]!.overseasCount} overseas{a.rights && ` · ${a.rights.cards[id] ?? 0} RTM`}</small><small>{needs(id)}</small></span>
                <span className="tr-purse">{formatCr(a.teams[id]!.purse)}</span>
              </TeamLink></li>
            ))}
          </ul>
        </section>
      </div>

      {inspect && (
        <Dialog wide title={<TeamLink id={inspect}>{brand(inspect).name}</TeamLink>} onClose={() => setInspect(null)}>
          <p className="muted">{g.owners[inspect] ? `Run by ${g.owners[inspect] === 'You' ? 'you' : g.owners[inspect]}` : `AI: ${data.ownerNote(inspect)}`}</p>
          <TeamFacts state={a.teams[inspect]!} limits={a.limits} /><StrengthLine s={st.strengths[inspect]!} rank={st.ranks[inspect]!} of={nTeams} /><Roster state={a.teams[inspect]!} />
        </Dialog>
      )}
      {leaving && (
        <Dialog title="Leave this auction?" onClose={() => setLeaving(false)}>
          <p>{leaveText}</p>
          <div className="row"><button className="btn btn-line" autoFocus onClick={() => setLeaving(false)}>Stay</button><button className="btn btn-danger" onClick={g.leave}>Leave auction</button></div>
        </Dialog>
      )}
    </div>
  );
}

function Stage({ g, onInspect, shortcuts, st }: { g: GameView; onInspect: (id: TeamId) => void; shortcuts: boolean; st: Strengths }) {
  const a = g.auction;
  const lot = a.lot!;
  const data = useGameData();
  const p = data.player(lot.playerId);
  const lead = leadingBid(lot);
  const ms = useRemaining(g);
  const amount = nextBid(lot);
  const open = lot.status === 'open';
  const call: Call = a.pausedRemaining !== null ? 'paused'
    : !open ? lot.status as 'sold' | 'unsold'
      : ms <= 0 ? 'closing' : ms <= RULES.goingTwiceMs ? 'twice' : ms <= RULES.goingOnceMs ? 'once' : 'open';
  const callText: Record<Call, string> = {
    open: lead ? 'Bidding open' : 'Open for bids', once: 'Going once', twice: 'Going twice', closing: 'Closing', paused: 'Paused',
    sold: `Sold to ${lead?.teamId === g.me ? 'you' : lead?.teamId}`, unsold: 'Unsold',
  };
  // Clock length for the pips: the longest the clock has been since the last change.
  const span = Math.max(1, Math.ceil((RULES.paces[a.pace].openMs) / 1000));
  const secs = Math.ceil(ms / 1000);

  const iLead = !!lead && lead.teamId === g.me;
  const passed = !!g.me && lot.passes.includes(g.me);
  const block = g.me ? teamBlock(a as AuctionState, g.me) : null;
  const canBid = !!g.me && open && ms > 0 && a.pausedRemaining === null && !iLead && !block && !g.bidPending && g.online;
  const why = !g.me ? 'You are watching without a franchise.'
    : a.pausedRemaining !== null ? 'The clock is stopped.'
      : !open ? (lot.status === 'sold' ? 'Next player coming up.' : 'No bids. Next player coming up.')
        : iLead ? 'You have the highest bid.'
          : block ? block.message
            : passed ? 'You are sitting this one out. You can still bid.'
              : lot.fast ? '' : lead ? `${lead.teamId} has the highest bid.` : lot.quiet ? 'No rival wants this player. Bid to stop the clock running out.' : 'No bids yet.';

  const [ending, setEnding] = useState(false);
  // Show a rejection for a few seconds, then return to the normal status line.
  const [shown, setShown] = useState(g.notice);
  useEffect(() => { setShown(g.notice); if (!g.notice) return; const t = setTimeout(() => setShown(null), 4500); return () => clearTimeout(t); }, [g.notice]);

  const keys = useRef({ canBid, amount, g, open, passed, iLead, shortcuts });
  keys.current = { canBid, amount, g, open, passed, iLead, shortcuts };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (!k.shortcuts || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select,dialog')) return;
      const key = e.key.toLowerCase();
      if (key === 'b' && k.canBid) k.g.bid(k.amount);
      else if (key === 's' && k.open && k.g.me && !k.passed && !k.iLead) k.g.pass();
      else if (key === 'p') k.g.togglePause?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className={`stage call-${call}`} data-lot={lot.id} data-status={lot.status}>
      <div className="lot-line"><span>{data.setName(lot.setId)}</span><span>Lot {lot.index + 1} of {a.order.length}</span></div>

      <div className="player" key={lot.id}>
        <h1><PlayerLink id={p.id}>{p.name}</PlayerLink></h1>
        {lot.status === 'sold' && a.history.at(-1)?.matched && <strong>Right to Match · <Mentions>{a.history.at(-1)?.teamId}</Mentions></strong>}
        {lot.status === 'open' && g.me && a.rights?.options[p.id]?.teamId === g.me && canMatch(a,p.id) && <span>RTM · {a.rights.options[p.id]!.limit ? formatCr(a.rights.options[p.id]!.limit) : 'Off'} · {a.rights.cards[g.me]} left</span>}
        <p className="player-tags"><span className="tag tag-role">{ROLE_LABEL[p.role]}</span><Origin p={p} />{p.tags.map((t) => <span key={t} className="tag">{t}</span>)}
          {g.dynasty && <button className="star" aria-pressed={g.dynasty.watch.has(p.id)} onClick={() => g.dynasty!.toggleWatch(p.id)}>{g.dynasty.watch.has(p.id) ? '★ Target' : '☆ Add target'}</button>}</p>
        <dl className="player-facts">
          <div><dt>Rating</dt><dd>{p.rating}</dd></div>
          <div><dt>Base price</dt><dd>{formatCr(lot.basePrice)}</dd></div>
          {p.facts.map(([k, v]) => <div key={k} className="pf-wide"><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </div>

      <div className="board" style={lead ? teamStyle(lead.teamId) : undefined}>
        <div className="price">
          <span className="price-label">{lot.status === 'sold' ? 'Sold for' : lead ? 'Last bid' : 'Base price'}</span>
          <span className="price-num" data-testid="price"><Cr v={lead?.amount ?? lot.basePrice} /></span>
          <span className="price-lead">{lead ? <><TeamLink id={lead.teamId} className="club-badge"><Paddle id={lead.teamId} size="s" /></TeamLink><span><TeamLink id={lead.teamId}>{brand(lead.teamId).name}</TeamLink>{g.owners[lead.teamId] ? ` (${g.owners[lead.teamId]})` : ''}</span></> : lot.status === 'unsold' ? 'Nobody bid' : 'Waiting for the first paddle'}</span>
        </div>
        <div className="clock">
          <span className="call" role="status">{callText[call]}</span>
          <span className="clock-num" role="timer" aria-live="off" aria-label={open ? `${secs} seconds left` : undefined}>
            {open ? secs : call === 'sold' ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 13 5 5L20 6" fill="none" stroke="currentColor" strokeWidth="3.5" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" strokeWidth="3.5" /></svg>}
          </span>
          <span className="pips" aria-hidden="true">{Array.from({ length: span }, (_, i) => <i key={i} className={open && i < secs ? 'on' : ''} />)}</span>
        </div>
      </div>

      {lot.status === 'sold' && st.last?.playerId === lot.playerId && <SaleNote e={st.last} name={p.name} />}

      <ul className="floor" data-teams={Object.keys(a.teams).length} aria-label="Franchise paddles">
        {Object.keys(a.teams).map((id) => {
          const up = lead?.teamId === id;
          const out = open && !up && teamBlock(a as AuctionState, id) !== null;
          return (
            <li key={id} className={up ? 'up' : out ? 'out' : ''}>
              <TeamLink id={id} target="_self" onClick={() => onInspect(id)} className="floor-team" aria-label={`${brand(id).name}, ${formatCr(a.teams[id]!.purse)} left${up ? ', highest bid' : out ? ', cannot bid' : ''}${id === g.me ? ', your franchise' : ''}`}>
                <Paddle id={id} size="m" />
                <span className="floor-note">{id === g.me ? 'You' : g.owners[id] ? g.owners[id]!.slice(0, 6) : croreDigits(a.teams[id]!.purse)}</span>
              </TeamLink>
            </li>
          );
        })}
      </ul>

      {g.dynasty && (
        <div className="skip">
          {g.dynasty.reason && <p className="skip-why">{g.dynasty.reason}</p>}
          <div className="skip-row" role="group" aria-label="Skip ahead">
            <button className="btn btn-line" disabled={!g.dynasty.targetsLeft} onClick={() => g.dynasty!.skip('target')}>Next target ({g.dynasty.targetsLeft})</button>
            <button className="btn btn-line" onClick={() => g.dynasty!.skip('set')}>Next set</button>
            <button className="btn btn-line" onClick={() => setEnding(true)}>To the end</button>
          </div>
        </div>
      )}
      {ending && (
        <Dialog title="Skip to the end?" onClose={() => setEnding(false)}>
          <p>The AI can bid for you with your purse, judging players the way rival owners do. Or sit out: you keep who you have, and if you are short of {a.limits.minSquad} players the gaps are filled at base price.</p>
          <div className="menu"><button className="btn btn-main" autoFocus onClick={() => { setEnding(false); g.dynasty!.skip('auto'); }}>Let the AI bid for me</button><button className="btn btn-line" onClick={() => { setEnding(false); g.dynasty!.skip('end'); }}>Sit out the rest</button><button className="btn btn-quiet" onClick={() => setEnding(false)}>Keep bidding</button></div>
        </Dialog>
      )}

      <div className="bidbar">
        <p className={shown ? 'bid-why bad' : 'bid-why'} role="status">{shown ? shown.text : why}</p>
        {g.me && <p className="bid-budget"><strong>{formatCr(a.teams[g.me]!.purse)}</strong> left<span>{a.teams[g.me]!.squadCount}/{a.limits.maxSquad} squad</span><span>{a.teams[g.me]!.overseasCount}/{a.limits.maxOverseas} overseas</span></p>}
        <div className="bid-actions">
          <button className="btn btn-bid" aria-disabled={!canBid} onClick={() => { if (canBid) g.bid(amount); }} data-testid="bid">
            {g.bidPending ? 'Sending bid' : !open ? 'Bidding closed' : iLead ? 'You lead' : <>Bid {formatCr(amount)}</>}<kbd>B</kbd>
          </button>
          <button className="btn btn-line btn-pass" disabled={!open || iLead || passed || !g.me || !!block} onClick={g.pass}>{passed ? 'Sitting out' : 'Sit out'}<kbd>S</kbd></button>
        </div>
      </div>
    </main>
  );
}

function RecentBids({ g, ownerOf }: { g: GameView; ownerOf: (id: TeamId) => string }) {
  const bids = g.auction.phase === 'break' ? [] : [...(g.auction.lot?.bids ?? [])].reverse();
  if (!bids.length) return <p className="muted">{g.auction.phase === 'break' ? 'Bids show here when the next set starts.' : g.auction.lot?.status === 'unsold' ? 'Nobody bid on this player.' : 'No bids on this player yet.'}</p>;
  return (
    <ol className="bids" data-testid="bids">
      {bids.slice(0, 12).map((b, i) => (
        <li key={b.amount} className={i === 0 ? 'top' : ''}><TeamLink id={b.teamId} className="club-badge"><Paddle id={b.teamId} size="s" /></TeamLink><span><TeamLink id={b.teamId}>{ownerOf(b.teamId)}</TeamLink></span><strong>{formatCr(b.amount)}</strong></li>
      ))}
    </ol>
  );
}

function Lots({ a, d }: { a: GameView['auction']; d: GameView['dynasty'] }) {
  const { player, setName } = useGameData();
  const Star = ({ id }: { id: string }) => (d ? <button className="star star-s" aria-pressed={d.watch.has(id)} aria-label={`Target ${player(id).name}`} onClick={() => d.toggleWatch(id)}>{d.watch.has(id) ? '★' : '☆'}</button> : null);
  const [view, setView] = useState<'next' | 'sold' | 'unsold'>('next');
  const at = a.lot?.index ?? -1;
  const upcoming = a.order.slice(at + 1);
  const sold = a.history.filter((h) => h.status === 'sold').reverse();
  // A player called back in the accelerated round shows once, with his latest result.
  const gone = new Set([...sold.map((h) => h.playerId), ...upcoming.map((o) => o.playerId)]);
  const unsold = a.history.filter((h) => h.status === 'unsold').reverse().filter((h) => !gone.has(h.playerId) && gone.add(h.playerId));
  return (
    <>
      <div className="mini-tabs" role="group" aria-label="Show lots">
        <button aria-pressed={view === 'next'} onClick={() => setView('next')}>Next {upcoming.length}</button>
        <button aria-pressed={view === 'sold'} onClick={() => setView('sold')}>Sold {sold.length}</button>
        <button aria-pressed={view === 'unsold'} onClick={() => setView('unsold')}>Unsold {unsold.length}</button>
      </div>
      {view === 'next' ? (
        <ol className="lots">
          {upcoming.slice(0, 24).map((o, i) => {
            const p = player(o.playerId);
            const first = i === 0 || upcoming[i - 1]!.setId !== o.setId;
            return (
              <li key={o.playerId} className={first ? 'set-first' : ''}>
                {first && <h3>{setName(o.setId)}</h3>}
                <div><span className="r-rating">{p.rating}</span><span className="r-name"><PlayerLink id={p.id}>{p.name}</PlayerLink>{p.overseas && <abbr title={`Overseas, ${p.country}`}>OS</abbr>}</span><span className="r-price muted">{formatCr(o.basePrice)}</span><Star id={p.id} /></div>
              </li>
            );
          })}
          {!upcoming.length && <li className="muted">This is the last player.</li>}
        </ol>
      ) : (
        <ol className="lots">
          {(view === 'sold' ? sold : unsold).map((h) => {
            const p = player(h.playerId);
            return <li key={h.playerId}><div><span className="r-rating">{p.rating}</span><span className="r-name"><PlayerLink id={p.id}>{p.name}</PlayerLink>{p.overseas && <abbr title={`Overseas, ${p.country}`}>OS</abbr>}</span><span className="r-price">{h.teamId ? `${h.teamId} ${formatCr(h.price!)}` : 'Unsold'}</span></div></li>;
          })}
          {!(view === 'sold' ? sold : unsold).length && <li className="muted">None so far.</li>}
        </ol>
      )}
    </>
  );
}

function SetBreak({ g, onInspect, st }: { g: GameView; onInspect: (id: TeamId) => void; st: Strengths }) {
  const a = g.auction;
  const { player, setName, roster, targets } = useGameData();
  const done = a.lot!.setId;
  const next = a.order[a.lot!.index + 1]!;
  const results = a.history.filter((h) => h.setId === done);
  const mine = g.me ? a.teams[g.me]! : null;
  const bought = results.filter((h) => h.teamId === g.me);
  return (
    <main className="stage set-break" data-status="break">
      <div className="lot-line"><span>Set break</span><span>{a.history.length} of {a.order.length} lots done</span></div>
      <h1>{setName(done)} done</h1>
      <p className="lede">{results.filter((h) => h.status === 'sold').length} sold, {results.filter((h) => h.status === 'unsold').length} unsold. {g.me ? (bought.length ? `You won ${bought.map((h) => `${player(h.playerId).name} for ${formatCr(h.price!)}`).join(', ')}.` : 'You did not buy anyone in this set.') : ''}</p>
      {mine && (
        <>
          <TeamFacts state={mine} limits={a.limits} />
          <StrengthLine s={st.strengths[mine.id]!} rank={st.ranks[mine.id]!} of={Object.keys(a.teams).length} />
          <ul className="need">{ROLES.map((r) => {
            const have = roster(mine).filter((x) => player(x.playerId).role === r).length;
            const want = targets[r];
            return <li key={r}><strong>{have}</strong> {ROLE_PLURAL[r].toLowerCase()}<small>{have >= want ? 'Target met' : `${want - have} short of target`}</small></li>;
          })}</ul>
          <button className="btn btn-line" onClick={() => onInspect(mine.id)}>See full squad</button>
        </>
      )}
      <div className="break-go">
        {g.isHost
          ? <button className="btn btn-main" autoFocus onClick={g.resume}>Start {setName(next.setId).toLowerCase()}</button>
          : <p>{g.hostName} will start {setName(next.setId).toLowerCase()}.</p>}
      </div>
    </main>
  );
}
