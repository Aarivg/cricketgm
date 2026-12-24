import { Mentions, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import {motivations} from '../../../shared/dynasty/morale.ts';
import { worldSource } from '../../../shared/dynasty/worldPlayers.ts';
import { clubSeason, salaryAt } from '../../../shared/dynasty/clubStats.ts';
import { raceBounds, raceStatus, clinchScenario } from '../../../shared/dynasty/race.ts';
import { playoffPlaces } from '../../../shared/dynasty/season.ts';
import { useMemo, useState } from 'react';
import { forecasts, legends, projectedNRR } from '../../../shared/dynasty/analytics.ts';
import { attributes, archetype } from '../../../shared/dynasty/development.ts';
import { bestStand } from '../../../shared/dynasty/splits.ts';
import { YOUTH } from '../../../shared/dynasty/newcomers.ts';
import { capped } from '../../../shared/dynasty/market.ts';
import { formatCr } from '../../../shared/money.ts';
import type { DPlayer, League } from '../../../shared/dynasty/types.ts';
import { PName } from './parts.tsx';

interface Props { l:League; onPlayer:(id:string)=>void }
export function PlayerInsights({p}:{p:DPlayer}) {
  const source = worldSource(p.id) ?? YOUTH.find(x => x.id === p.id)?.source;
  return <>
    <h3>{archetype(p)} · {capped(p) ? 'Capped' : 'Uncapped'}</h3>
    {source && <p className="muted">Squad source · <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>. Age, role, cap status, auction entry, price and performance are game estimates.</p>}
    {p.load&&<p>Workload after {p.load.date} · {Math.round(p.load.stress)}/100</p>}{p.promise&&<p>Guaranteed {p.promise.games} games in {p.promise.year} · {p.promise.broken?'Broken':p.promise.release?'Release option':'Compensation'}</p>}{p.positions&&<p>Innings by role · Top {p.positions[0]} · Middle {p.positions[1]} · Finish {p.positions[2]}</p>}<details className="adv"><summary>Full attribute report</summary>
      <div className="skill-grid">{Object.entries({...attributes(p),...motivations(p)}).map(([key,n]) => <div key={key}>
        <span>{key[0]!.toUpperCase()+key.slice(1)}</span><strong>{n||'—'}</strong><meter min={0} max={100} value={n} aria-label={key}/>
      </div>)}</div>
    </details>
    {!!p.domestic?.length && <details className="adv"><summary>Domestic season · simulated</summary>
      <div className="scroll"><table className="stats card"><thead><tr><th>Competition</th><th>M</th><th>Runs</th><th>SR</th><th>W</th><th>Econ</th></tr></thead>
        <tbody>{p.domestic.map(d=><tr key={d.event}><td>{d.event}</td><td>{d.games}</td><td>{d.runs}</td><td>{d.rate}</td><td>{d.wickets}</td><td>{d.economy||'—'}</td></tr>)}</tbody></table></div>
    </details>}
    {[...p.seasons].reverse().map(s=>s.splits && <details className="adv" key={s.season}><summary>{s.season} splits · {s.catches} catches · {formatCr(s.salary ?? 0)}</summary>
      <div className="scroll"><table className="stats card"><thead><tr><th>Situation</th><th>Balls</th><th>Runs</th><th>Outs</th><th>SR / Econ</th><th>Dot %</th><th>Boundary %</th></tr></thead>
        <tbody>{Object.entries(s.splits).sort().map(([key,[balls,runs,outs,dots,bounds]])=><tr key={key}>
          <td>{key}</td><td>{balls}</td><td>{runs}</td><td>{outs}</td><td>{balls ? (runs*(key.startsWith('Bat')?100:6)/balls).toFixed(1):'—'}</td>
          <td>{balls ? (dots*100/balls).toFixed(1):'—'}</td><td>{balls ? (bounds*100/balls).toFixed(1):'—'}</td>
        </tr>)}</tbody></table></div>
    </details>)}
  </>;
}

export function Odds({l}:{l:League}) {
  const projections = useMemo(()=>forecasts(l),[l]);
  const open = l.fixtures.filter(f=>!f.result && f.stage==='league');
  const bounds = raceBounds(projections,open);
  const scenario = clinchScenario(projections,open,l.userTeam,playoffPlaces(l));
  const [chosen,setChosen] = usePageState('Insights.chosen', l.userTeam);
  const mine = projections.find(x=>x.teamId===l.userTeam)!;
  const [runs,setRuns] = useState(185), [against,setAgainst] = useState(160);
  return <details className="adv"><summary>Playoff race · {mine.top.toFixed(1)}% to qualify · {mine.title.toFixed(1)}% to win</summary>
    <p className="muted">500 simulations using XI strength, remaining fixtures and current net run rate with estimated tie breaks. The wins column shows extra wins with at least a 75% qualification rate in five or more trials.</p>
    <p className="scout-note"><Mentions>{scenario || raceStatus(bounds.find(b=>b.id===l.userTeam)!,playoffPlaces(l))}</Mentions></p>
    <div className="scroll"><table className="stats card"><thead><tr><th>Team</th><th>Left</th><th>Wins</th><th>Top {playoffPlaces(l)}</th><th>Top 2</th><th>Title</th><th>Status</th></tr></thead>
      <tbody>{projections.map((r,i)=><tr key={r.teamId}><td><TeamLink id={r.teamId}/> <button className="linkish" aria-label={"Remaining games for "+r.teamId} onClick={()=>setChosen(r.teamId)}>▾</button></td><td>{r.left}</td><td>{r.target??'—'}</td><td>{r.top.toFixed(1)}%</td><td>{r.topTwo.toFixed(1)}%</td><td>{r.title.toFixed(1)}%</td><td>{raceStatus(bounds[i]!,playoffPlaces(l))}</td></tr>)}</tbody></table></div>
    <h3><TeamLink id={chosen}/> · Remaining schedule</h3>
    <p><Mentions>{open.filter(f=>f.home===chosen || f.away===chosen).map(f=>f.date.slice(5)+' '+(f.home===chosen?'vs '+f.away:'at '+f.home)).join(' · ') || 'League schedule complete'}</Mentions></p>
    <small>Select any team above. Status allows for unfavourable tiebreaks. Odds are estimates, including 0% and 100%.</small>
    {!!mine.left && <><h3>Next match · two full innings</h3><div className="filters">
      <label className="field">Runs for<input type="number" value={runs} min="0" onChange={e=>setRuns(Math.max(0,+e.target.value))}/></label>
      <label className="field">Runs against<input type="number" value={against} min="0" onChange={e=>setAgainst(Math.max(0,+e.target.value))}/></label>
      <strong>Projected NRR {projectedNRR(mine,runs,against,l.rules.season.maxOvers*6).toFixed(3)}</strong>
    </div></>}
  </details>;
}

export function FranchiseReport({l,year,onPlayer}:Props & {year:number}) {
  const [team,setTeam] = usePageState('Insights.team', l.userTeam);
  const games = l.history.flatMap(h=>h.games??[]);
  if (l.phase !== 'recap') for (const f of l.fixtures) if (f.result) games.push([f.home,f.away,f.result.winner]);
  const matches = games.filter(([a,b])=>a===team || b===team);
  const wins = matches.filter(x=>x[2]===team).length;
  const stand = l.history.find(h=>h.season===year)?.stand ?? (year===l.season ? bestStand(l.fixtures) : undefined);
  const rows = Object.values(l.players).flatMap(p=>{
    const s=clubSeason(p,year,team);
    const salary=salaryAt(l,p.id,year,team);
    if (!salary) return [];
    const points=(s?.runs??0)+22*(s?.wkts??0);
    return [{p,points,salary,efficiency:100*points/salary}];
  }).sort((a,b)=>b.efficiency-a.efficiency);
  const spent=rows.reduce((n,x)=>n+x.salary,0);
  return <details className="adv"><summary>Franchise analytics · value and head-to-head</summary>
    {stand && <p>{year} best stand · {stand.runs} for <TeamLink id={stand.teamId}>{stand.teamId}</TeamLink> by <Mentions>{stand.pair.map(id=>l.players[id]?.name).join(' & ')}</Mentions></p>}
    <label className="field">Franchise<select value={team} onChange={e=>setTeam(e.target.value)}>{Object.keys(l.teams).map(id=><option key={id}>{id}</option>)}</select></label>
    <p>Career · {wins} wins from {matches.length} games ({(wins*100/Math.max(1,matches.length)).toFixed(1)}%)</p>
    <div className="skill-grid">{Object.keys(l.teams).filter(id=>id!==team).map(id=>{
      const h=matches.filter(([a,b])=>a===id||b===id), w=h.filter(x=>x[2]===team).length;
      return <div key={id}><span>vs <TeamLink id={id}/></span><strong>{w}–{h.length-w}</strong></div>;
    })}</div>
    <p>{year} · {formatCr(spent)} tracked salaries · {spent ? (rows.reduce((n,x)=>n+x.points,0)*100/spent).toFixed(1) : '—'} points per crore</p>
    <p className="muted">Best to worst value by runs plus 22 per wicket. Historic splits and salary tracking start with this update.</p>
    <ul className="rows">{rows.map(({p,efficiency,salary})=><li key={p.id}><span className="r-name"><PName p={p} onOpen={onPlayer}/></span><span>{formatCr(salary)}</span><strong>{efficiency.toFixed(1)} / Cr</strong></li>)}</ul>
  </details>;
}

export function Legacy({l,onPlayer}:Props) {
  const xi = useMemo(()=>legends(l),[l]);
  const retired = Object.values(l.players).filter(p=>p.retired===l.season && p.seasons.length);
  if (!xi.length) return null;
  return <details className="adv"><summary>All-time XI &amp; farewells</summary>
    <p className="muted">Completed seasons only. Selected by career points with a keeper, five bowling options and the current overseas limit.</p>
    <ul className="rows">{xi.map((id,i)=><li key={id}>{i+1}<span className="r-name"><PName p={l.players[id]!} onOpen={onPlayer}/></span>{l.players[id]!.role}</li>)}</ul>
    {retired.length>0 && <h3>{l.season} farewells</h3>}
    {retired.map(p=><p key={p.id}><PName p={p} onOpen={onPlayer}/> · {p.seasons.reduce((n,s)=>n+s.runs,0)} runs · {p.seasons.reduce((n,s)=>n+s.wkts,0)} wickets</p>)}
  </details>;
}
