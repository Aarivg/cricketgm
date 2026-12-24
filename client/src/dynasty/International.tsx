import { PlayerLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { nation, worldEvent } from '../../../shared/dynasty/international.ts';
import type { League, DPlayer } from '../../../shared/dynasty/types.ts';
import { PName } from './parts.tsx';

export function NationalRecord({p}:{p:DPlayer}) {
  if (!p.international?.length && !p.nationalEnd) return null;
  return <details className="adv"><summary>{nation(p)} · International career · simulated</summary>
    {p.nationalEnd && <p>Retired from international cricket in {p.nationalEnd}</p>}
    {p.international?.map(s=><p key={s.season}><strong>{s.season}{s.debut?' · Debut':''}{s.captain?' · Captain':''}</strong>
      {' · '}{s.games} matches · {s.runs} runs · {s.hundreds} hundreds · {s.wickets} wickets
      {s.cup && <small> · {s.cup} contribution · {s.cupRuns} runs, {s.cupWickets} wickets</small>}</p>)}
  </details>;
}

export function International({l,onPlayer}:{l:League;onPlayer:(id:string)=>void}) {
  const [country,setCountry] = usePageState('International.country', 'India');
  const [year,setYear] = usePageState('International.year', l.developed);
  const players = Object.values(l.players).filter(p=>nation(p)===country);
  const rows = players.flatMap(p=>(p.international??[]).filter(s=>s.season===year).map(s=>({p,s})))
    .sort((a,b)=>b.s.runs+22*b.s.wickets-a.s.runs-22*a.s.wickets);
  const nations = new Set(Object.values(l.players).flatMap(p=>nation(p) ? [nation(p)!] : []));
  return <details className="adv"><summary>International cricket · National selections and World Cups</summary>
    <p>Simulated after each season. Only cricketers in this career appear. Open a player for international records.</p>
    <div className="filters">
      <label className="field">Country<select value={country} onChange={e=>setCountry(e.target.value)}>
        {[...nations].sort().map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label className="field">Year<select value={year} onChange={e=>setYear(Number(e.target.value))}>
        {l.history.map(h=><option key={h.season} value={h.season}>{h.season} {worldEvent(h.season)}</option>)}
      </select></label>
    </div>
    {!rows.length && <p>No selections recorded for this country and year.</p>}
    <ul className="rows">{rows.map(({p,s})=><li key={p.id}><span className="r-name">
      <PName p={p} onOpen={onPlayer}/>{s.captain?' · Captain':''}{s.debut?' · Debut':''}
      <small>{s.games} matches · {s.runs} runs · {s.hundreds} hundreds · {s.wickets} wickets</small>
      {s.cup && <small>{s.cup} · {s.cupRuns} runs · {s.cupWickets} wickets</small>}
    </span></li>)}</ul>
    {players.filter(p=>p.nationalEnd===year).map(p=><p key={p.id}><PlayerLink id={p.id}>{p.name}</PlayerLink> retires from international duty.</p>)}
  </details>;
}
