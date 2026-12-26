import { PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { salaryAt } from '../../../shared/dynasty/clubStats.ts';
import { playoffPlaces, standings } from '../../../shared/dynasty/season.ts';
import { sellerPrice, thirdClubOptions, tradeGrade } from '../../../shared/dynasty/management.ts';
import { tradeList, requestsMove } from '../../../shared/dynasty/career.ts';
import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import {
  academyPrice,
  agentTerms,
  finances,
  ballot,
  hallOfFame,
  seasonAwards,
  windowPlayers,
} from '../../../shared/dynasty/career.ts';
import { leaders } from '../../../shared/dynasty/league.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { nextMegaAfter } from '../../../shared/dynasty/rules.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { PName } from './parts.tsx';

interface Props { l: League; onPlayer: (id: string) => void }

export function Club({ l, game, onPlayer }: Props & { game: DynastyGame }) {
  const c = l.career, books = finances(l);
  const price = academyPrice(c.academy);
  const payroll = Object.values(l.players).map(p => ({p, salary:salaryAt(l,p.id,l.season,l.userTeam)}))
    .filter(r => r.salary > 0).sort((a,b) => b.salary-a.salary);
  const years = l.history.filter(h => h.board && (h.user.team??l.userTeam)===l.userTeam).slice().reverse();
  return <>
    <div className="roster-overview">
      <strong><TeamLink id={l.userTeam}>{l.userTeam}</TeamLink> · {l.season}</strong>
      <span>Revenue <b>{formatCr(books.revenue)}</b></span>
      <span>Expenses <b>{formatCr(books.payroll + c.spent)}</b></span>
      <span>Net <b className={books.profit < 0 ? 'trade-error' : 'trade-ready'}>{formatCr(books.profit)}</b></span>
      <span>Salary room <b>{formatCr(l.teams[l.userTeam]!.purse)}</b></span>
    </div>
    <div className="pre finances">
    <section className="club-card">
      <h2>Board objectives</h2>
      <dl className="kv">
        <div><dt>Make playoffs</dt><dd>{l.phase === 'playoffs' ? (standings(Object.keys(l.teams), l.fixtures, l.rules).find(r => r.teamId === l.userTeam)!.rank <= playoffPlaces(l) ? 'Qualified' : 'Missed') : 'Finish in the top ' + playoffPlaces(l)}</dd></div>
        <div><dt>Turn a profit</dt><dd>{formatCr(books.profit)} so far</dd></div>
        <div><dt>Fan support</dt><dd>{c.fans} / 100</dd></div>
        <div><dt>Rivalry gate bonus</dt><dd>{formatCr(books.gates)}</dd></div>
        {books.sales > 0 && <div><dt>Trade income</dt><dd>{formatCr(books.sales)}</dd></div>}
        <div><dt>Revenue</dt><dd>{formatCr(books.revenue)}</dd></div>
        <div><dt>Payroll</dt><dd>{formatCr(books.payroll)}</dd></div>
        <div><dt>Club spending</dt><dd>{formatCr(c.spent)}</dd></div>
      </dl>
      <p className="muted">Wins and fan support bring in revenue. At season end, profit or loss adjusts your club budget. The board adds ₹3 Cr for making the playoffs and ₹2 Cr for turning a profit.</p>
    </section>
    <section className="club-card">
      <h2>Academy · Level {c.academy}</h2>
      <strong className="big">{formatCr(c.budget)}</strong> club budget
      <p>Players aged 25 and under with room to grow develop faster with each level. Ten appearances give them the full training benefit.</p>
      <p className="muted">Open a player to commission a scout report. Better facilities improve scouting accuracy. Reports expire each offseason.</p>
      {c.academy < 3 && l.phase === 'season' && <button className="btn btn-main" disabled={price > c.budget} onClick={game.academy}>Upgrade for {formatCr(price)}</button>}
      <p>Negotiate renewals and transfers during the offseason before each mini-auction.</p>
    </section>
  </div>
  <div className="pre">
    <section>
      <h2>Payroll · {l.season}</h2>
      <p className="muted">Traded players count for the portion of the season they spent here.</p>
      <div className="gm-data gm-scroll"><table className="stats">
        <thead><tr><th>Player</th><th>Role</th><th>Cost</th><th>Share</th></tr></thead>
        <tbody>{payroll.map(({p,salary}) => <tr key={p.id}>
          <td><PName p={p} onOpen={onPlayer}/></td><td>{p.role}</td><td>{formatCr(salary)}</td>
          <td>{(100*salary/books.payroll).toFixed(1)}%</td>
        </tr>)}</tbody>
      </table></div>
    </section>
    <section>
      <h2>Yearly results</h2>
      {years.length ? <div className="gm-data gm-scroll"><table className="stats">
        <thead><tr><th>Season</th><th>Rank</th><th>Fans</th><th>Profit</th><th>Bonus</th></tr></thead>
        <tbody>{years.map(h => <tr key={h.season}>
          <td>{h.season}</td><td>#{h.user.rank}</td><td>{h.board!.fans}%</td>
          <td className={h.board!.profit < 0 ? 'trade-error' : 'trade-ready'}>{formatCr(h.board!.profit)}</td>
          <td>{formatCr(h.board!.bonus)}</td>
        </tr>)}</tbody>
      </table></div> : <p className="muted">The board posts its first annual results after the final.</p>}
      <h2>Where the money goes</h2>
      {([['Payroll',books.payroll], ['Club spending',c.spent], ['Revenue',books.revenue]] as const).map(([name,value]) =>
        <div className="money-bar" key={name}>
          <span>{name}</span><div><i style={{ width: (value / Math.max(1,books.revenue,books.payroll,c.spent) * 100) + '%' }}/></div>
          <b>{formatCr(value)}</b>
        </div>)}
    </section>
  </div></>;
}

export function TransferWindow({ l, game, onPlayer, expanded }: Props & { game: DynastyGame; expanded?: boolean }) {
  const players = windowPlayers(l);
  const [guarantee,G]=useState(0),[release,R]=useState(false);const [bridge,setBridge] = useState('');
  const [role,setRole] = usePageState('Career.role', 'All');
  const [send,setSend] = useState<string[]>([]);
  const [cash,setCash] = useState('');
  const [choice, setChoice] = useState('');
  const [amount, setAmount] = useState('');
  const p = players.find(q => q.id === choice) ?? players[0];
  if (!p) return expanded ? <p>No players are available for transfers.</p> : null;
  const { counter, prior } = agentTerms(l, p);
  const available = tradeList(l,l.userTeam).filter(q => !l.decisions.release.includes(q.id));
  const outgoing = p.contract ? send.filter(id => available.some(q => q.id === id)) : [];
  const block = available.filter(q => l.career.tradeBlock?.includes(q.id));
  const options = p.contract && outgoing.length === 1 ? thirdClubOptions(l,p,l.players[outgoing[0]!]!) : [];
  const third = options.find(q => q.id === bridge);
  const ask = sellerPrice(l,p,third ? [third.id] : outgoing);
  const select = (id:string, give:string[] = []) => {
    setChoice(id); setBridge(''); setSend(give); setCash(''); setAmount('');
  };
  const fee = cash && p.contract ? Number(cash) : ask;
  const salary = Math.round(Number(amount) * 100);
  const until = Math.min(l.season + 1, nextMegaAfter(l.rules, l.season) - 1, l.rules.finalSeason);
  return <details open={expanded} className="adv transfer">
    <summary>Transfer window &amp; contract renewals</summary>
    <p>The transfer deadline is the moment you confirm releases. Clubs protect their top eight. Listed players consent if you meet their terms. Fees come from your {formatCr(l.career.budget)} club budget. Salaries count against the purse.</p>
    <details open={expanded} className="adv"><summary>Trade finder · {block.length} on your block</summary>
      <p>List a consenting player to find one-for-one packages. Confirming releases closes the window.</p>
      <div className="filters">{available.map(q => <label className="check" key={q.id}>
        <input type="checkbox" checked={block.includes(q)} onChange={()=>game.listTrade(q.id)} />
        <span><PlayerLink id={q.id}>{q.name}</PlayerLink> · {q.role} {overall(q)}</span>
      </label>)}</div>
      <label className="field">Target role<select value={role} onChange={e=>setRole(e.target.value)}>
        {['All','WK','BAT','AR','PACE','SPIN'].map(r=><option key={r}>{r}</option>)}
      </select></label>
      {block.map(give => {
        const targets = players.filter(q => q.contract && (role==='All'||q.role===role) &&
          sellerPrice(l,q,[give.id]) <= l.career.budget && q.overseas === give.overseas)
          .sort((a,b)=>overall(b)-overall(a)).slice(0,4);
        return <div key={give.id}><h3>Offers for <PlayerLink id={give.id}>{give.name}</PlayerLink></h3>
          {targets.length === 0 && <p>No matches in budget.</p>}
          {targets.map(q=><button className="btn btn-line" key={q.id} onClick={()=>select(q.id,[give.id])}>
            {q.contract!.teamId} · {q.name} {overall(q)} · {formatCr(sellerPrice(l,q,[give.id]))} fee
          </button>)}
        </div>;
      })}
    </details>
    <label className="field"><span>Available players</span>
      <select value={p.id} onChange={e => select(e.target.value)}>
        {players.map(q => <option key={q.id} value={q.id}>{q.contract?.teamId ?? 'Renew'} · {q.name} · {q.role} {overall(q)}{q.contract && requestsMove(l,q) ? ' · requests move' : ''}</option>)}
      </select>
    </label>
    <p><PName p={p} onOpen={onPlayer} /> · Age {p.age} · Deal through {until}</p>
    {p.contract && <><p><TeamLink id={p.contract.teamId}>{p.contract.teamId}</TeamLink> ask for {formatCr(ask)} in cash after swaps. Send up to two consenting players at their current salary.</p>
      <div className="filters">{available.map(q => <label key={q.id} className="check">
        <input type="checkbox" checked={outgoing.includes(q.id)} disabled={outgoing.length>=2 && !outgoing.includes(q.id)}
          onChange={e=>{setBridge(''); setSend(e.target.checked ? [...outgoing,q.id] : outgoing.filter(x=>x!==q.id)); setCash('');}}/>
        <span><PlayerLink id={q.id}>{q.name}</PlayerLink> · {q.role} · {formatCr(q.contract!.salary)}</span>
      </label>)}</div>
      {outgoing.length===1 && <label className="field">Route through a third club
        <select value={third?.id ?? ''} onChange={e=>{setBridge(e.target.value);setCash('');}}>
          <option value="">Direct swap</option>
          {options.map(q=><option key={q.id} value={q.id}>{q.contract!.teamId} sends {q.name} ({overall(q)}) to {p.contract!.teamId}</option>)}
        </select>
      </label>}
      {third && <p><PlayerLink id={outgoing[0]!}>{l.players[outgoing[0]!]!.name}</PlayerLink> → <TeamLink id={third.contract!.teamId}>{third.contract!.teamId}</TeamLink> · <PlayerLink id={third.id}>{third.name}</PlayerLink> → <TeamLink id={p.contract.teamId}>{p.contract.teamId}</TeamLink> · <PlayerLink id={p.id}>{p.name}</PlayerLink> → <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink></p>}
      <label className="field"><span>Cash to club (₹ lakh)</span><input type="number" min="0" value={cash} placeholder={String(ask)} onChange={e=>setCash(e.target.value)} /></label>
    </>}
    {p.contract && <p className="scout-note">Trade grade {tradeGrade(l,p,outgoing,fee,salary||counter)} · Estimated value against salary, fee and players sent.
      {fee < ask && <button className="btn btn-line" onClick={()=>setCash(String(ask))}>Meet seller counter · {formatCr(ask)}</button>}</p>}
    <p>{prior ? `Your ${formatCr(prior)} offer was declined. The agent counters at` : 'The agent asks for'} <strong>{formatCr(counter)}</strong> per season.</p>
    <div className="filters">
      <label className="field"><span>Guaranteed games (0–14)</span><input type="number" min={0} max={14} value={guarantee} onChange={e=>G(+e.target.value)}/></label><label><input type="checkbox" checked={release} onChange={e=>R(e.target.checked)}/> Release if missed · 10% compensation, injury allowance</label><label className="field"><span>Annual salary (₹ Cr)</span><input min="0.01" step="0.01" type="number" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <button className="btn btn-main" disabled={salary <= prior || fee > l.career.budget} onClick={() => {
        game.offer(p.id, salary,outgoing,fee,third?.id,guarantee,release); setBridge('');
        setCash(''); setSend([]);
        setAmount('');
      }}>Make offer</button>
    </div>
    {fee > l.career.budget && <p className="muted">This transfer fee exceeds your club budget.</p>}
  </details>;
}

export function Awards({ l, year, onPlayer }: Props & { year: number }) {
  const bat = leaders(l, year, 'runs')[0], bowl = leaders(l, year, 'wkts')[0];
  const { mvp, emerging } = seasonAwards(l, year);
  const final = l.history.some(h => h.season === year);
  return <section>
    <h2>{year} {final ? 'season awards' : 'cap race'}</h2>
    <div className="honours">
      {bat && <article><strong>Orange Cap</strong><PName p={bat.p} onOpen={onPlayer} /><span>{bat.s.runs} runs · <TeamLink id={bat.s.teamId}>{bat.s.teamId}</TeamLink></span></article>}
      {bowl && <article className="purple"><strong>Purple Cap</strong><PName p={bowl.p} onOpen={onPlayer} /><span>{bowl.s.wkts} wickets · <TeamLink id={bowl.s.teamId}>{bowl.s.teamId}</TeamLink></span></article>}
      {final && mvp && <article><strong>Player of the season</strong><PName p={mvp.p} onOpen={onPlayer} /><span>{mvp.points} points · <TeamLink id={mvp.s.teamId}>{mvp.s.teamId}</TeamLink></span></article>}
      {final && emerging && <article><strong>Emerging player · U24</strong><PName p={emerging.p} onOpen={onPlayer} /><span>{emerging.points} points · <TeamLink id={emerging.s.teamId}>{emerging.s.teamId}</TeamLink></span></article>}
    </div>
    {final && <p className="muted">Each run earns one point and each wicket earns 22.</p>}
  </section>;
}

export function Hall({ l, onPlayer }: Props) {
  if (!l.history.length) return null;
  return <section><h2>Hall of Fame</h2><p>Annual ballot after retirement · 75% to enter · international performances count</p>{ballot(l).map(x=><p key={x.p.id}><PName p={x.p} onOpen={onPlayer}/> · {x.votes}% · {x.votes>=75?'Class of ':'Ballot '}{x.year}</p>)}<h3>Career points</h3>
    <p className="muted">Top ten across completed seasons. Each run earns one point, each wicket 22, and each cap or player of the season award 200.</p>
    <div className="scroll"><table className="stats card"><thead><tr><th>Player</th><th>Runs</th><th>Wkts</th><th>Honours</th><th>Points</th></tr></thead>
      <tbody>{hallOfFame(l).map(x => <tr key={x.p.id}><td><PName p={x.p} onOpen={onPlayer} /></td><td>{x.runs}</td><td>{x.wickets}</td><td>{x.honours}</td><td><strong>{x.points}</strong></td></tr>)}</tbody>
    </table></div>
  </section>;
}

export function RetainTalks({ l,game }:{l:League;game:DynastyGame}) {
  const [choice,setChoice] = useState('');
  const [offer,setOffer] = useState('');
  const ids = l.decisions.retain;
  const id = ids.includes(choice) ? choice : ids[0];
  if (!id) return null;
  const p = l.players[id]!, {prior,counter,adjustment,demand} = agentTerms(l,p);
  const deal = l.career.agreements?.[id];
  return <details className="adv"><summary>Negotiate retained salaries</summary>
    <p><PlayerLink id={p.id}>{p.name}</PlayerLink> · Agent priority — {demand}</p>{adjustment!==0 && <p>Happiness {adjustment>0?'premium':'discount'} · {Math.round(Math.abs(adjustment)*100)}% on the agent’s valuation before salary floors.</p>}
    <p>An accepted salary replaces the default retention amount on payroll and in your auction purse. Keep the player selected when you lock decisions.</p>
    <div className="filters">
      <label className="field">Player<select value={id} onChange={e=>{setChoice(e.target.value);setOffer('');}}>{ids.map(x => <option key={x} value={x}>{l.players[x]!.name}</option>)}</select></label>
      {deal ? <strong>Agreed · {formatCr(deal)}</strong> : <>
        <label className="field">{prior ? 'Agent counters' : 'Agent asks'} {formatCr(counter)} · offer (₹ lakh)
          <input type="number" min="1" value={offer} onChange={e=>setOffer(e.target.value)} />
        </label>
        <button className="btn btn-line" disabled={+offer<=prior} onClick={()=>{game.retainOffer(id,+offer);setOffer('');}}>Offer salary</button>
      </>}
    </div>
  </details>;
}
