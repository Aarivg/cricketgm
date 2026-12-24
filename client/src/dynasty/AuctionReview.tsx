import { TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { reasons, type AuctionReport } from '../../../shared/dynasty/auctionReport.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { PName } from './parts.tsx';

type Props={l:League;onPlayer:(id:string)=>void};

export function AuctionArchive({l,onPlayer}:Props) {
  const reports=l.auctionReports??[];
  const [season,setSeason]=usePageState('AuctionReview.season', reports.at(-1)?.season);
  const report=reports.find(r=>r.season===season);
  if (!report) return null;
  return <section>
    <div className="gm-filters"><h2>Auction reports</h2>
      <select aria-label="Auction report season" value={season} onChange={e=>setSeason(Number(e.target.value))}>
        {[...reports].reverse().map(r=><option key={r.season}>{r.season}</option>)}
      </select>
    </div>
    <AuctionReview key={season} l={l} report={report} onPlayer={onPlayer}/>
  </section>;
}

export function AuctionReview({l,report,onPlayer}:Props & {report:AuctionReport}) {
  const [search,setSearch]=usePageState('AuctionReview.search', '');
  const [reason,setReason]=usePageState('AuctionReview.reason', '');
  const rows=report.unsold.filter(r=>{
    const p=l.players[r.id];
    return p && (!reason || r.reason===reason) && (p.name+' '+p.role).toLowerCase().includes(search.trim().toLowerCase());
  });
  const mine=report.grades.find(t=>t.team===l.userTeam);
  return <>
    <details className="adv">
      <summary>Auction grades · <TeamLink id={mine?.team}/> {mine?.grade}</summary>
      <p className="muted">Grades reward filling a role or upgrading depth by 5+ OVR, and buying below comparable sales. A dash means no purchases.</p>
      <div className="gm-scroll gm-data"><table className="stats">
        <thead><tr><th>Club</th><th>Grade</th><th>Buys</th><th>Needs met</th><th>Spent</th><th>Purse used</th><th>Est. savings</th></tr></thead>
        <tbody>{report.grades.map(t=><tr key={t.team} className={t.team===l.userTeam?'mine':''}>
          <td><TeamLink id={t.team}>{t.team}</TeamLink></td><td><strong>{t.grade}</strong></td><td>{t.buys}</td><td>{t.needs}</td>
          <td>{formatCr(t.spent)}</td><td>{t.budget?Math.round(100*t.spent/t.budget)+'%':'—'}</td>
          <td>{t.value<0?'−':''}{formatCr(Math.abs(t.value))}</td>
        </tr>)}</tbody>
      </table></div>
    </details>
    <details className="adv">
      <summary>Biggest bargains ({report.bargains.length})</summary>
      <p className="muted">Estimated from this auction’s sales within 3 OVR, favoring the same role and overseas status, with adjustments for form, age and availability.</p>
      {report.bargains.length ? <div className="gm-scroll gm-data"><table className="stats">
        <thead><tr><th>Player</th><th>Club</th><th>OVR</th><th>Paid</th><th>Estimate</th><th>Saved</th></tr></thead>
        <tbody>{report.bargains.map(d=><tr key={d.id} className={d.team===l.userTeam?'mine':''}>
          <td>{l.players[d.id]?<PName p={l.players[d.id]!} onOpen={onPlayer}/>:d.id}</td>
          <td><TeamLink id={d.team}>{d.team}</TeamLink></td><td>{d.ovr}</td><td>{formatCr(d.price)}</td><td>{formatCr(d.estimate)}</td>
          <td><strong>{formatCr(d.estimate-d.price)}</strong></td>
        </tr>)}</tbody>
      </table></div>:<p>No discounted signings with enough comparable sales.</p>}
    </details>
    <details className="adv">
      <summary>Unsold players ({report.unsold.length})</summary>
      <p className="muted">Eligibility includes squad space, overseas slots and cash after the minimum squad reserve. Each player appears at his final call.</p>
      <div className="gm-filters">
        <input type="search" aria-label="Find unsold players" placeholder="Player or role" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select style={{maxWidth:'100%'}} aria-label="Filter unsold players" value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="">All reasons</option>
          {Object.entries(reasons).filter(([key])=>report.unsold.some(r=>r.reason===key)).map(([key,text])=><option key={key} value={key}>{key==='competition'?'Overseas competition':text}</option>)}
        </select>
      </div>
      {rows.length ? <div className="gm-scroll gm-data"><table className="stats">
        <thead><tr><th>Player</th><th>OVR</th><th>Why unsold</th><th>Role</th><th>Base</th><th>Eligible clubs</th></tr></thead>
        <tbody>{rows.map(row=>{
          const p=l.players[row.id]!;
          return <tr key={row.id}><td><PName p={p} onOpen={onPlayer}/></td><td>{row.ovr}</td>
            <td className="auction-reason">{reasons[row.reason]}{row.recalled?' · Accelerated':''}</td>
            <td>{p.role}</td><td>{formatCr(row.base)}</td><td>{row.eligible}</td></tr>;
        })}</tbody>
      </table></div> : <p>No unsold players match.</p>}
    </details>
  </>;
}
