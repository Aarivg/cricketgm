import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { useMemo } from 'react';
import { tradeReviews } from '../../../shared/dynasty/audit.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { PName } from './parts.tsx';

export function Audit({l,onPlayer}:{l:League;onPlayer:(id:string)=>void}){
  const [team,select]=usePageState('Audit.team', ''),[year,choose]=usePageState('Audit.year', '');
  const deals=useMemo(()=>tradeReviews(l),[l]);
  const rows=deals.filter(d=>(!team||d.sides.some(s=>s.team===team))&&(!year||String(d.season)===year));
  return <>
    <div className="gm-filters">
      <select aria-label="Trade team" value={team} onChange={e=>select(e.target.value)}>
        <option value="">All teams</option>{Object.keys(l.teams).map(id=><option key={id}>{id}</option>)}
      </select>
      <select aria-label="Trade season" value={year} onChange={e=>choose(e.target.value)}>
        <option value="">All seasons</option>{[...new Set(deals.map(d=>d.season))].map(y=><option key={y}>{y}</option>)}
      </select>
      <small>{rows.length} deals</small>
    </div>
    <details className="adv"><summary>How deals are graded</summary>
      <p>Only games for the acquiring team count, through the player’s first uninterrupted stint. Impact estimates runs above a replacement player, set 0.12 runs per ball below that season’s league average. Each wicket is worth seven runs.</p>
      <p>For the verdict, ₹1 Cr in fees or wages counts as seven runs. A gap under 15 runs is close. We wait for eight player appearances. These are estimates and exclude fielding and the future value of contracts.</p>
      <p>Older saves include regular-season trades. Offseason deals are tracked from this update onward.</p>
    </details>
    {!rows.length&&<p>No completed trades match these filters.</p>}
    {rows.map((d,i)=><section className="club-card" key={i}>
      <div className="trade-bar deal-heading"><h2>{d.date||d.season+' offseason'} · <Mentions>{d.sides.map(s=>s.team).join(' / ')}</Mentions></h2><strong>{d.verdict}</strong></div>
      <div className="gm-data gm-scroll"><table className="stats"><thead><tr>
        {['Club','Received','Games','Runs','Wkts','Impact','Cash ±','Wages'].map(k=><th key={k}>{k}</th>)}
      </tr></thead><tbody>{d.sides.map(s=><tr key={s.team} className={s.team===l.userTeam?'mine':''}>
        <td><TeamLink id={s.team}>{s.team}</TeamLink></td><td>{s.arrivals.length?s.arrivals.map(id=><div key={id}><PName p={l.players[id]!} onOpen={onPlayer}/></div>):'Cash only'}</td>
        <td>{s.matches}</td><td>{s.runs}</td><td>{s.wickets}</td><td><b>{s.impact}</b></td>
        <td>{s.cash<0?'−':s.cash>0?'+':''}{formatCr(Math.abs(s.cash))}</td><td>{formatCr(s.cost)}</td>
      </tr>)}</tbody></table></div>
    </section>)}
  </>;
}
