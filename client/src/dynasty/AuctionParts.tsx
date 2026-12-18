import { useMemo, useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { explainSale, needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL, type PaceId, type Role } from '../../../shared/types.ts';
import { GameSettings, Paddle, TeamFacts } from '../ui.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { PName, Src, niceDate } from './parts.tsx';

export function PreAuction({ game, view, onPlayer }: { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void }) {
  const l = view.league, plan = l.auction!;
  const me = l.teams[l.userTeam]!, squad = squadOf(l, l.userTeam);
  const [pace, setPace] = useState<PaceId>('standard');
  const [breaks, setBreaks] = useState(false);
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [q, setQ] = useState('');
  const [show, setShow] = useState(40);
  const pool = useMemo(() => plan.setup.order.map((o) => ({ o, p: l.players[o.playerId]! })).sort((a, b) => overall(b.p) - overall(a.p)), [plan, l.players]);
  const list = pool.filter(({ p }) => (role === 'ALL' || p.role === role) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const watch = new Set(l.watch);
  const { limits, rights } = plan.setup;
  const eligible = Object.entries(rights?.options ?? {}).filter(([, option]) => option.teamId === l.userTeam);
  const short = Math.max(0, limits.minSquad - squad.length);

  return (
    <div className="dyn-page">
      <h1>{l.season} {plan.kind === 'mega' ? 'mega auction' : 'mini-auction'}</h1>
      <p className="lede">{l.season === 2027
        ? <>The real pool, purses and retentions from your data file. From the first bid on, everything is your own alternate history. <Src kind="real" /></>
        : <>{plan.kind === 'mega' ? 'Almost everyone is back in the pool.' : 'Released, expired and unsigned players, plus this year’s new names.'} <Src kind="sim" /></>}</p>
      <div className="pre">
        <section>
          <TeamFacts state={{ purse: me.purse, squadCount: squad.length, overseasCount: squad.filter((p) => p.overseas).length }} limits={limits} />
          <p className="muted">{needsSummary(squad)}.{short ? ` You must reach ${limits.minSquad} players, so ${formatCr(short * limits.minFillCost)} of your purse is held for that.` : ''}</p>
          {rights && eligible.length > 0 && <details className="adv">
            <summary>Right to Match · {rights.cards[me.id]} cards</summary>
            <p>Set a ceiling for each former player. When another team wins within that limit, you match the price automatically, including during skips. Cards go in auction order while squad and purse rules allow.</p>
            <ul className="rows">{eligible.map(([id, option]) => <li key={id}>
              <span className="r-name"><PName p={l.players[id]!} onOpen={onPlayer} /><small>{l.players[id]!.role} · {overall(l.players[id]!)}</small></span>
              <label className="field"><span>Limit (₹ lakh)</span>
                <input type="number" min="0" max={me.purse} step="1" placeholder="Off" aria-label={`Match limit for ${l.players[id]!.name}`} value={option.limit || ''} onChange={e => game.matchLimit(id, Number(e.target.value))} />
              </label>
            </li>)}</ul>
          </details>}
          <GameSettings pace={pace} breaks={breaks} onChange={(a, b) => { setPace(a); setBreaks(b); }} />
          <button className="btn btn-main btn-wide" onClick={() => game.openAuction(pace, breaks)}>Enter the auction</button>
          {l.notes.length > 0 && <><h2>What rivals did</h2><ul className="notes">{l.notes.map((n, i) => <li key={i}><Paddle id={n.teamId} size="s" /><span><strong>{l.rules.styles[l.teams[n.teamId]!.style].label}</strong> {n.text}</span></li>)}</ul></>}
        </section>
        <section>
          <h2>Pool <span className="count">{pool.length}</span></h2>
          <p className="muted">Star the players you want. In the room you can skip straight to your next target.</p>
          <div className="filters">
            <label className="field"><span>Find a player</span><input value={q} onChange={(e) => { setQ(e.target.value); setShow(40); }} /></label>
            <label className="field"><span>Role</span><select value={role} onChange={(e) => { setRole(e.target.value as Role | 'ALL'); setShow(40); }}><option value="ALL">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_PLURAL[r]}</option>)}</select></label>
          </div>
          <ul className="rows">
            {list.slice(0, show).map(({ o, p }) => (
              <li key={p.id}><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{ROLE_LABEL[p.role]}, {p.age}, {plan.setNames[o.setId]}{p.availableAfter && `, out until after ${niceDate(p.availableAfter)}`}</small></span><span className="r-price">{formatCr(o.basePrice)}</span>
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
  const sold = s.history.filter((h) => h.status === 'sold');
  const top = useMemo(() => [...sold].sort((a, b) => b.price! - a.price!).slice(0, 12).map((h) => ({ h, why: h.teamId === l.userTeam ? 'Your signing.' : explainSale(l, s, h) })), [s, l]);
  const short = s.limits.minSquad - mine.squadCount;
  return (
    <div className="dyn-page">
      <h1>The hammer is down</h1>
      {view.live!.history.some(h => h.matched) && <details className="adv"><summary>Right to Match sales</summary>
        <ul className="plain">{view.live!.history.filter(h => h.matched).map(h => <li key={h.playerId}>{h.teamId} matched {formatCr(h.price!)} for <PName p={l.players[h.playerId]!} onOpen={onPlayer} /></li>)}</ul>
      </details>}
      <p className="lede">{sold.length} sold for {formatCr(sold.reduce((n, h) => n + h.price!, 0))} across the league. <Src kind="sim" /></p>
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
          <ul className="notes">{top.map(({ h, why }) => <li key={h.playerId}><Paddle id={h.teamId!} size="s" /><span><strong>{l.players[h.playerId]!.name}, {formatCr(h.price!)}</strong> {why}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
