import { Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { nation } from '../../../shared/dynasty/international.ts';
import { worldSource,worldYouth } from '../../../shared/dynasty/worldPlayers.ts';
import { AuctionReview } from './AuctionReview.tsx';
import { auctionReport } from '../../../shared/dynasty/auctionReport.ts';
import { strategy } from '../../../shared/dynasty/market.ts';
import { archetype, circuitForm } from '../../../shared/dynasty/development.ts';
import { leadingBid, teamBlock } from '../../../shared/engine.ts';
import { useMemo, useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { explainSale, needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL, type PaceId, type Role } from '../../../shared/types.ts';
import { GameSettings, Paddle, TeamFacts } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { PName, Src, niceDate } from './parts.tsx';

export function MatchCard({ game, view }: { game: DynastyGame; view: DynastyView }) {
  const s = view.live!, lot = s.lot!, win = leadingBid(lot)!, l = view.league;
  const owner = s.rights!.options[lot.playerId]!.teamId;
  const [amount,setAmount] = useState(String(win.amount));
  const blocked = teamBlock(s,l.userTeam,s.rtm === 'raise' ? Number(amount) : win.amount);
  return <main className="dyn-page"><section className="club-card">
    <h2>Right to Match · <PlayerLink id={lot.playerId}>{l.players[lot.playerId]!.name}</PlayerLink></h2>
    <p><TeamLink id={win.teamId}>{win.teamId}</TeamLink> lead at {formatCr(win.amount)}. <TeamLink id={owner}/> have {s.rights!.cards[owner]} cards left.</p>
    {s.rtm === 'raise' ? <>
      <p>{owner} want to match. Your final price is binding if they walk away.</p>
      <label className="field">Final price (₹ lakh)<input type="number" min={win.amount} value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <button className="btn btn-main" disabled={!!blocked || !Number.isSafeInteger(+amount) || +amount < win.amount} onClick={() => game.match(+amount)}>Submit final price</button>
    </> : <>
      <p>{s.rtm === 'offer' ? 'Signal interest to give the bidder one final raise. You decide after that.' : 'This is the final price. Matching spends one card.'}</p>
      <button className="btn btn-main" disabled={!!blocked} onClick={() => game.match(true)}>{s.rtm === 'offer' ? 'Request final bid' : 'Match ' + formatCr(win.amount)}</button>
      <button className="btn btn-line" onClick={() => game.match(false)}>Walk away</button>
    </>}
    {blocked && <p role="alert">{blocked.message}</p>}
  </section></main>;
}

export interface AuctionOptions { pace: PaceId; breaks: boolean }
export function PreAuction({ game, view, onPlayer, options, setOptions }: {
  game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void;
  options: AuctionOptions; setOptions: (o: AuctionOptions) => void;
}) {
  const l = view.league, plan = l.auction!;
  const me = l.teams[l.userTeam]!, squad = squadOf(l, l.userTeam);
  const { pace, breaks } = options;
  const [role, setRole] = usePageState<Role | 'ALL'>('AuctionParts.role', 'ALL');
  const [q, setQ] = usePageState('AuctionParts.q', '');
  const [shortlisted, setShortlisted] = usePageState('AuctionParts.shortlisted', false);
  const [debut,setDebut] = usePageState('AuctionParts.debut', false);
  const [country,setCountry]=usePageState('AuctionParts.country', '');
  const [worldOnly,setWorldOnly]=usePageState('AuctionParts.worldOnly', false);
  const [circuit,setCircuit] = usePageState('AuctionParts.circuit', false);
  const [show, setShow] = usePageState('AuctionParts.show', 40);
  const pool = useMemo(() => plan.setup.order.map((o) => ({ o, p: l.players[o.playerId]! })).sort((a, b) => overall(b.p) - overall(a.p)), [plan, l.players]);
  const additions=pool.filter(({p})=>worldSource(p.id));
  const countries=[...new Set(pool.map(({p})=>nation(p)).filter((c):c is string=>!!c))].sort();
  const list = (circuit ? pool.filter(x => x.p.domestic?.length).sort((a,b) => circuitForm(b.p.domestic!) - circuitForm(a.p.domestic!)) : pool).filter(({ p }) =>
    (!country || nation(p)===country) && (!worldOnly || worldSource(p.id)) && (!shortlisted || l.shortlist?.includes(p.id)) && (!debut || p.joined===l.season) && (role === 'ALL' || p.role === role) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const watch = new Set(l.watch);
  const { limits, rights } = plan.setup;
  const eligible = Object.entries(rights?.options ?? {}).filter(([, option]) => option.teamId === l.userTeam);
  const short = Math.max(0, limits.minSquad - squad.length);

  return (
    <div className="dyn-page">
      <h1>{l.season} {plan.kind === 'mega' ? 'mega auction' : 'mini-auction'}</h1>
      <p className="lede">{!l.rules.format && l.season === 2027
        ? <>Opening purses and retentions come from the 2027 file. {additions.length>0 && <>The pool includes {additions.length} extra real cricketers with simulated entries and base prices.</>}</>
        : <>{plan.kind === 'mega' ? 'Almost everyone is back in the pool.' : 'Released, expired and unsigned players, plus this year’s new names.'} <Src kind="sim" /></>}</p>
      <div className="pre auction-prep">
        <section>
          <TeamFacts state={{ purse: me.purse, squadCount: squad.length, overseasCount: squad.filter((p) => p.overseas).length }} limits={limits} />
          <p className="muted">{needsSummary(squad)}.{short ? ` You must reach ${limits.minSquad} players, so ${formatCr(short * limits.minFillCost)} of your purse is held for that.` : ''}</p>
          {rights && eligible.length > 0 && <details className="adv">
            <summary>Right to Match · {rights.cards[me.id]} cards</summary>
            <p>In live play you decide after the winning bidder’s final offer. During skips these ceilings automate your decisions. Zero passes.</p>
            <ul className="rows">{eligible.map(([id, option]) => <li key={id}>
              <span className="r-name"><PName p={l.players[id]!} onOpen={onPlayer} /><small>{l.players[id]!.role} · {overall(l.players[id]!)}</small></span>
              <label className="field"><span>Limit (₹ lakh)</span>
                <input type="number" min="0" max={me.purse} step="1" placeholder="Off" aria-label={`Match limit for ${l.players[id]!.name}`} value={option.limit || ''} onChange={e => game.matchLimit(id, Number(e.target.value))} />
              </label>
            </li>)}</ul>
          </details>}
          <details className="adv"><summary>Franchise plans &amp; availability</summary>
            {Object.keys(l.teams).map(id => <p key={id}><strong><TeamLink id={id}>{id}</TeamLink></strong> · {formatCr(l.teams[id]!.purse)} · {strategy(l,id).label}<br/>{needsSummary(squadOf(l,id))}</p>)}
            <p>Withdrawn this season · <Mentions>{Object.values(l.players).filter(p => p.availableAfter === l.season+'-12-31').map(p => p.name).join(', ') || 'None'}</Mentions></p>
          </details>
          <GameSettings pace={pace} breaks={breaks} onChange={(pace, breaks) => setOptions({ pace, breaks })} />
          <button className="btn btn-main btn-wide" onClick={() => game.openAuction(pace, breaks)}>Enter the auction</button>
          {watch.size > 0 && <><h2>My targets <span className="count">{watch.size}</span></h2>
            <ul className="rows">{pool.filter(({p}) => watch.has(p.id)).map(({p,o}) => <li key={p.id}>
              <span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{ROLE_LABEL[p.role]} · {plan.setNames[o.setId]}</small></span>
              <span className="r-price">{formatCr(o.basePrice)}</span><button className="star star-s" aria-label={'Remove target '+p.name} aria-pressed="true" onClick={()=>game.toggleWatch(p.id)}>★</button>
            </li>)}</ul></>}
          {l.notes.length > 0 && <><h2>What rivals did</h2><ul className="notes">{l.notes.map((n, i) => <li key={i}><TeamLink id={n.teamId} className="club-badge"><Paddle id={n.teamId} size="s" /></TeamLink><span><strong>{l.rules.styles[l.teams[n.teamId]!.style].label}</strong> {n.text}</span></li>)}</ul></>}
        </section>
        <section>
          <h2>Pool <span className="count">{list.length===pool.length?pool.length:list.length+' / '+pool.length}</span></h2>
          <p className="muted">Star the players you want. In the room you can skip straight to your next target.</p>
          <div className="filters">
            <label className="field"><span>Find a player</span><input value={q} onChange={(e) => { setQ(e.target.value); setShow(40); }} /></label>
            <label className="field"><span>Role</span><select value={role} onChange={(e) => { setRole(e.target.value as Role | 'ALL'); setShow(40); }}><option value="ALL">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_PLURAL[r]}</option>)}</select></label>
            <label className="field"><span>Country</span><select value={country} onChange={e=>{setCountry(e.target.value);setShow(40);}}>
              <option value="">All countries</option>
              {countries.map(c=><option key={c}>{c}</option>)}
            </select></label>
            {!!additions.length && <label className="check"><input type="checkbox" checked={worldOnly} onChange={e=>{setWorldOnly(e.target.checked);setShow(40);}}/>
              <span>World additions ({additions.length})<small>Show only the expanded pool</small></span></label>}
          </div>
          {!!l.shortlist?.length && <label className="check"><input type="checkbox" checked={shortlisted} onChange={e=>setShortlisted(e.target.checked)}/><span>Career shortlist only<small>Star a player here to target him in this auction.</small></span></label>}
          {l.season > 2027 && <label className="check"><input type="checkbox" checked={debut} onChange={e=>setDebut(e.target.checked)} /><span>First auction only<small>{pool.filter(x=>x.p.joined===l.season).length} new names, including {pool.filter(x=>x.p.joined===l.season && (x.p.id.startsWith('youth-') || worldYouth(x.p.id))).length} from published U19 squads</small></span></label>}
          {l.season > 2027 && <label className="check"><input type="checkbox" checked={circuit} onChange={e=>setCircuit(e.target.checked)} /><span>Domestic scouting board<small>Rank by simulated domestic form. Open a name for competition stats.</small></span></label>}
          <p className="muted">The 10 highest-rated unsold players with an eligible bidder return once at their base price. Nominations break ties.</p>
          <ul className="rows auction-list">
            {list.slice(0, show).map(({ o, p }) => (
              <li key={p.id}><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{nation(p)??(p.overseas ? 'Overseas' : 'India')} · {ROLE_LABEL[p.role]}, {p.age} · {archetype(p)} · {plan.setNames[o.setId]}{p.availableAfter && `, out until after ${niceDate(p.availableAfter)}`}</small></span><span className="r-price">{formatCr(o.basePrice)}</span>
                <button className="btn btn-line recall-btn" aria-label={'Nominate ' + p.name + ' for recall'} disabled={plan.setup.recall?.[0] === p.id} onClick={() => game.nominate(p.id)}>{plan.setup.recall?.[0] === p.id ? 'Priority' : 'Recall'}</button>
                <button className="star star-s" aria-pressed={watch.has(p.id)} aria-label={`Target ${p.name}`} onClick={() => game.toggleWatch(p.id)}>{watch.has(p.id) ? '★' : '☆'}</button></li>
            ))}
            {!list.length && <li className="muted">Nobody in the pool matches.</li>}
          </ul>
          {list.length > show && <button className="btn btn-line btn-wide" onClick={() => setShow(show + 60)}>Show more ({list.length - show})</button>}
        </section>
      </div>
    </div>
  );
}

export function AuctionSummary({ game, view, onPlayer }: { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void }) {
  const l = view.league, s = view.live!;
  const mine = s.teams[l.userTeam]!;
  const report = useMemo(()=>auctionReport(l,s),[l,s]);
  const sold = s.history.filter((h) => h.status === 'sold');
  const top = useMemo(() => [...sold].sort((a, b) => b.price! - a.price!).slice(0, 12).map((h) => ({ h, why: h.teamId === l.userTeam ? 'Your signing.' : explainSale(l, s, h) })), [s, l]);
  const short = s.limits.minSquad - mine.squadCount;
  return (
    <div className="dyn-page">
      <h1>The hammer is down</h1>
      {view.live!.history.some(h => h.matched) && <details className="adv"><summary>Right to Match sales</summary>
        <ul className="plain">{view.live!.history.filter(h => h.matched).map(h => <li key={h.playerId}><TeamLink id={h.teamId}>{h.teamId}</TeamLink> matched {formatCr(h.price!)} for <PName p={l.players[h.playerId]!} onOpen={onPlayer} /></li>)}</ul>
      </details>}
      <p className="lede">{sold.length} sold for {formatCr(sold.reduce((n, h) => n + h.price!, 0))} across the league. <Src kind="sim" /></p>
      <AuctionReview l={l} report={report} onPlayer={onPlayer}/>
      <div className="pre">
        <section>
          <h2>Your signings <span className="count">{mine.bought.length}</span></h2>
          <TeamFacts state={mine} limits={s.limits} />
          <ul className="rows">{mine.bought.map((b) => <li key={b.playerId}><span className="r-rating">{overall(l.players[b.playerId]!)}</span><span className="r-name"><PName p={l.players[b.playerId]!} onOpen={onPlayer} /></span><span className="r-price">{formatCr(b.price)}</span></li>)}{!mine.bought.length && <li className="muted">You bought nobody.</li>}</ul>
          {short > 0 && <p className="dock-hint">You are {short} short of the minimum squad. The best available players will join at base price.</p>}
          <button className="btn btn-main btn-wide" onClick={() => game.closeAuction()}>Start the {l.season} season</button>
        </section>
        <section>
          <h2>Biggest sales</h2>
          <ul className="notes">{top.map(({ h, why }) => <li key={h.playerId}><TeamLink id={h.teamId!} className="club-badge"><Paddle id={h.teamId!} size="s" /></TeamLink><span><strong><PlayerLink id={h.playerId}>{l.players[h.playerId]!.name}</PlayerLink>, {formatCr(h.price!)}</strong> {why}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
