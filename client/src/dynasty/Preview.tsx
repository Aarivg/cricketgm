import { TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { useMemo } from 'react';
import { forecasts } from '../../../shared/dynasty/analytics.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { PName } from './parts.tsx';

export function Preview({l,onTeam,onPlayer}:{l:League;onTeam:(id:string)=>void;onPlayer:(id:string)=>void}){
  const [year,setYear]=usePageState('Preview.year', l.season);
  const preview=l.previews?.find(p=>p.season===year);
  const end=l.history.find(h=>h.season===year);
  const live=useMemo(()=>year===l.season && !end && l.fixtures.length ? forecasts(l,1000):[],[l,year,end]);
  const rows=preview?.rows??live.map(r=>({team:r.teamId,wins:r.expected,top:r.top,low:r.low,high:r.high,title:r.title,meanRank:r.meanRank})).sort((a,b)=>a.meanRank-b.meanRank);
  const seasons=[...new Set([l.season,...(l.previews??[]).map(p=>p.season)])].sort((a,b)=>b-a);
  return <>
    <div className="gm-filters"><h2>{preview?'Preseason predictions':'Season outlook'}</h2>
      <select aria-label="Prediction year" value={year} onChange={e=>setYear(+e.target.value)}>
        {seasons.map(s=><option key={s}>{s}</option>)}
      </select>
    </div>
    {!rows.length?<p>Predictions are saved after each auction. Earlier seasons without a snapshot are left blank.</p>:<>
      <p className="muted">{preview?'Frozen at the end of the auction.':'This save predates the preseason snapshot. Showing live estimates.'} 1,000 simulations use legal XIs, depth, availability, home advantage and the playoff format. Teams are ordered by average finish. The range covers the middle 80% of simulated wins.</p>
      <div className="gm-data gm-scroll prediction-table"><table className="stats"><thead><tr>
        {['Rank','Team','Wins','Range','Playoffs','Title',...(end?['Finish','Actual W']:preview?['Live title']:[])].map(k=><th key={k}>{k}</th>)}
      </tr></thead><tbody>{rows.map((r,i)=>{
        const actual=end?.table.find(t=>t.teamId===r.team);
        return <tr key={r.team} className={r.team===l.userTeam?'mine':''}><td>{i+1}</td>
          <td><TeamLink id={r.team} className="linkish" onClick={()=>onTeam(r.team)}>{r.team}</TeamLink></td>
          <td>{r.wins.toFixed(1)}</td><td>{r.low}–{r.high}</td><td>{r.top.toFixed(1)}%</td>
          <td><b>{r.title.toFixed(1)}%</b></td>
          {end?<><td>{end.champion===r.team?'Champions':'#'+actual?.rank}</td><td>{actual?.wins}</td></>:preview&&<td>{live.find(x=>x.teamId===r.team)?.title.toFixed(1)}%</td>}
        </tr>;
      })}</tbody></table></div>
      {!!preview?.picks.length&&<section><h2>Breakout watch</h2>
        <p className="muted">One candidate per club where a player aged 25 or younger has projected upside. Likely starters get priority.</p>
        {preview.picks.map(x=>{
          const p=l.players[x.id]!,review=p.progress.find(c=>c.season===year);
          const stats=p.seasons.find(s=>s.season===year);
          return <div className="office-line" key={x.id}>
            <div><b><TeamLink id={x.team}>{x.team}</TeamLink></b> · <PName p={p} onOpen={onPlayer}/><div className="muted">{p.role} · {x.starter?'Projected XI':'Rotation'} · {x.ovr} OVR · {x.pot} POT</div></div>
            <span>{stats?stats.m+' games · '+stats.runs+' runs · '+stats.wkts+' wkts':'No appearances'}{review?' · '+review.to+' OVR':''}</span>
          </div>;
        })}
      </section>}
    </>}
  </>;
}
