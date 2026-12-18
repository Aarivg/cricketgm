import { useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { academyPrice, agentTerms, finances, hallOfFame, seasonAwards, windowPlayers } from '../../../shared/dynasty/career.ts';
import { leaders } from '../../../shared/dynasty/league.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import { nextMegaAfter } from '../../../shared/dynasty/rules.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { PName } from './parts.tsx';

interface Props { l: League; onPlayer: (id: string) => void }

export function Club({ l, game }: { l: League; game: DynastyGame }) {
  const c = l.career, books = finances(l);
  const price = academyPrice(c.academy);
  return <div className="pre">
    <section className="club-card">
      <h2>Board objectives</h2>
      <dl className="kv">
        <div><dt>Make playoffs</dt><dd>{books.playoffs || l.fixtures.some(f => f.stage !== 'league' && [f.home, f.away].includes(l.userTeam)) ? 'Qualified' : l.phase === 'playoffs' ? 'Missed' : 'Finish in the top four'}</dd></div>
        <div><dt>Turn a profit</dt><dd>{formatCr(books.profit)} so far</dd></div>
        <div><dt>Fan support</dt><dd>{c.fans} / 100</dd></div>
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
  </div>;
}

export function TransferWindow({ l, game, onPlayer }: Props & { game: DynastyGame }) {
  const players = windowPlayers(l);
  const [choice, setChoice] = useState('');
  const [amount, setAmount] = useState('');
  const p = players.find(q => q.id === choice) ?? players[0];
  if (!p) return null;
  const { counter, fee, prior } = agentTerms(l, p);
  const salary = Math.round(Number(amount) * 100);
  const until = Math.min(l.season + 1, nextMegaAfter(l.rules, l.season) - 1, l.rules.finalSeason);
  return <details className="adv transfer">
    <summary>Transfer window &amp; contract renewals</summary>
    <p>Approach a rival’s available players or re-sign yours before the auction. Fees come from your {formatCr(l.career.budget)} club budget. Salaries count against the purse.</p>
    <label className="field"><span>Available players</span>
      <select value={p.id} onChange={e => { setChoice(e.target.value); setAmount(''); }}>
        {players.map(q => <option key={q.id} value={q.id}>{q.contract?.teamId ?? 'Renew'} · {q.name} · {q.role} {overall(q)}</option>)}
      </select>
    </label>
    <p><PName p={p} onOpen={onPlayer} /> · Age {p.age} · Deal through {until} · Transfer fee {formatCr(fee)}</p>
    <p>{prior ? `Your ${formatCr(prior)} offer was declined. The agent counters at` : 'The agent asks for'} <strong>{formatCr(counter)}</strong> per season.</p>
    <div className="filters">
      <label className="field"><span>Annual salary (₹ Cr)</span><input min="0.01" step="0.01" type="number" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <button className="btn btn-main" disabled={salary <= prior || fee > l.career.budget} onClick={() => {
        game.offer(p.id, salary);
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
      {bat && <article><strong>Orange Cap</strong><PName p={bat.p} onOpen={onPlayer} /><span>{bat.s.runs} runs · {bat.s.teamId}</span></article>}
      {bowl && <article className="purple"><strong>Purple Cap</strong><PName p={bowl.p} onOpen={onPlayer} /><span>{bowl.s.wkts} wickets · {bowl.s.teamId}</span></article>}
      {final && mvp && <article><strong>Player of the season</strong><PName p={mvp.p} onOpen={onPlayer} /><span>{mvp.points} points · {mvp.s.teamId}</span></article>}
      {final && emerging && <article><strong>Emerging player · U24</strong><PName p={emerging.p} onOpen={onPlayer} /><span>{emerging.points} points · {emerging.s.teamId}</span></article>}
    </div>
    {final && <p className="muted">Each run earns one point and each wicket earns 22.</p>}
  </section>;
}

export function Hall({ l, onPlayer }: Props) {
  if (!l.history.length) return null;
  return <section><h2>Hall of Fame</h2>
    <p className="muted">Top ten across completed seasons. Each run earns one point, each wicket 22, and each cap or player of the season award 200.</p>
    <div className="scroll"><table className="stats card"><thead><tr><th>Player</th><th>Runs</th><th>Wkts</th><th>Honours</th><th>Points</th></tr></thead>
      <tbody>{hallOfFame(l).map(x => <tr key={x.p.id}><td><PName p={x.p} onOpen={onPlayer} /></td><td>{x.runs}</td><td>{x.wickets}</td><td>{x.honours}</td><td><strong>{x.points}</strong></td></tr>)}</tbody>
    </table></div>
  </section>;
}
