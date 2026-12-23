import { usePageState } from './useLeaguePage.ts';
import {Tour} from './Tour.tsx'
import { seasonProgress } from '../../../shared/dynasty/season.ts';
import { useMemo } from 'react';
import { competitions, domestic, circuitForm } from '../../../shared/dynasty/development.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { PName } from './parts.tsx';

export function Circuit({l,onPlayer}:{l:League;onPlayer:(id:string)=>void}) {
  const [event,setEvent] = usePageState('Circuit.event', competitions[0]!);
  const [sort,setSort] = usePageState<'runs'|'wickets'>('Circuit.sort', 'runs');
  const [young,setYoung] = usePageState('Circuit.young', false);
  const { completed, total } = seasonProgress(l.fixtures);
  const current = l.phase==='season' || l.phase==='playoffs';
  const rows = useMemo(()=>Object.values(l.players).flatMap(p=>{
    if (p.retired || p.origin==='prospect' || (young && p.age>23) || (current && p.contract)) return [];
    const lines = current ? domestic(p,l.season,l.seed,completed,total,l.affiliate) : p.domestic ?? [];
    const line = lines.find(d=>d.event===event);
    return line ? [{p,line,form:circuitForm(lines)}] : [];
  }).sort((a,b)=>b.line[sort]-a.line[sort]),[l,completed,total,event,sort,young,current]);
  return <section>
    <h2>Domestic circuit · {current ? l.season : l.developed}</h2>
    <p className="muted">Simulated results for real players outside IPL squads. Each completed league round updates the reports. Open a name to scout a player before the auction.</p>
    <div className="filters">
      <label className="field">Competition<select aria-label="Competition" value={event} onChange={e=>setEvent(e.target.value)}>
        {competitions.map(name=><option key={name}>{name}</option>)}
      </select></label>
      <label className="field">Leaders<select value={sort} onChange={e=>setSort(e.target.value==='runs'?'runs':'wickets')}>
        <option value="runs">Runs</option><option value="wickets">Wickets</option>
      </select></label>
      <label className="check"><input type="checkbox" checked={young} onChange={()=>setYoung(!young)}/>Age 23 or younger</label>
    </div>
    <Tour affiliate={l.affiliate} key={event} event={event} seed={l.seed} year={current?l.season:l.developed} fraction={current?completed/Math.max(1,total):1}/>
    {!rows.length ? <p>{current && completed===0?'Complete the first round to see performances.':'No eligible players for this filter.'}</p> :
      <div className="scroll"><table className="stats card"><thead><tr>
        {['Player','Age','M','Runs','SR','W','Econ','Circuit form'].map(h=><th key={h}>{h}</th>)}
      </tr></thead><tbody>{rows.slice(0,30).map(({p,line,form})=><tr key={p.id}>
        <td><PName p={p} onOpen={onPlayer}/></td><td>{p.age}</td><td>{line.games}</td><td>{line.runs}</td>
        <td>{line.rate}</td><td>{line.wickets}</td><td>{line.economy || '—'}</td><td>{form>.45?'Hot':form<-.3?'Cold':'Steady'}</td>
      </tr>)}</tbody></table></div>}
  </section>;
}
