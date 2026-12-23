import { usePageState } from './useLeaguePage.ts';
import { projection } from '../../../shared/dynasty/potential.ts';
import type { DPlayer, GradeChange, League } from '../../../shared/dynasty/types.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';

function Delta({value}:{value:number}) {
  const n=Math.round(value*10)/10;
  return <span className={n>0?'gain':n<0?'loss':'muted'}>{n>0?'+':''}{n.toFixed(1)}</span>;
}

function Grade({name,grade,balls}:{name:string;grade:GradeChange;balls:number}) {
  const {from,to,development,coaching}=grade;
  return <section className="grade-detail">
    <h3>{name} <span>{from.toFixed(1)} → {to.toFixed(1)}</span></h3>
    <small>{balls} IPL balls {name==='Batting'?'faced':'bowled'}</small>
    <dl className="kv">
      <div><dt>Age &amp; training</dt><dd><Delta value={development}/></dd></div>
      <div><dt>Academy</dt><dd><Delta value={coaching}/></dd></div>
      <div><dt>Reassessment</dt><dd><Delta value={to-from-development-coaching}/></dd></div>
      <div><dt>Total change</dt><dd><strong><Delta value={to-from}/></strong></dd></div>
    </dl>
  </section>;
}

export function Development({l,p}:{l:League;p:DPlayer}) {
  const outlook = projection(l,p);
  const history = [...p.progress].reverse();
  const [year,setYear] = usePageState('Development.year', history[0]?.season);
  const row = history.find(c=>c.season===year) ?? history[0];
  const latest = p.seasons.find(s=>s.season===l.season);
  const stats = p.seasons.find(s=>s.season===row?.season);
  const peak = Math.max(overall(p),...history.flatMap(c=>[c.from,c.to]));
  const injuries = p.profile.injuries.filter(i=>i.kind==='long' && i.since.startsWith(String(row?.season)));
  return <div className="player-development">
    <div className="grade-summary">
      <div>Overall<strong>{overall(p)}</strong></div>
      <div>Career high<strong>{peak}</strong></div>
      <div>Last review<strong>{history[0] ? <Delta value={history[0].to-history[0].from}/> : '—'}</strong></div>
    </div>
    {outlook.years>0 && <section className="grade-detail">
      <h3>Potential <span>{outlook.pot} POT</span></h3>
      <p>Median peak <b>{outlook.median}</b> · Middle 80% <b>{outlook.low}–{outlook.high}</b></p>
      <small>256 career paths over up to {outlook.years} seasons. POT is the 75th percentile of peak overall, including today. {l.career.scouts.includes(p.id)?'Scouted':'Standard estimate'} · Updated with workload, development and injuries.</small>
    </section>}
    {!p.retired && l.developed<l.season && <p className="muted">{l.season} so far · {latest?.m??0} matches · {latest?.balls??0} balls faced · {latest?.bowlBalls??0} bowled. Ratings update after the final.</p>}
    {row && <>
      <div className="grade-heading"><h3>Season review</h3>
        <select aria-label="Review season" value={row.season} onChange={e=>setYear(+e.target.value)}>
          {history.map(c=><option key={c.season}>{c.season}</option>)}
        </select>
      </div>
      <p><strong>OVR {row.from} → {row.to}</strong> · {row.why}</p>
      {injuries.length>0 && <p className="muted">The starting grade already reflects the injury penalty for {injuries.map(i=>i.what).join(', ')}.</p>}
      {row.bat || row.bowl ? <>
        <div className="grade-cards">
          {row.bat && <Grade name="Batting" grade={row.bat} balls={stats?.balls??0}/>}
          {row.bowl && <Grade name="Bowling" grade={row.bowl} balls={stats?.bowlBalls??0}/>}
        </div>
        <p className="muted">Reassessment reflects results, scouting adjustments and season limits. Short spells and brief innings carry less weight.</p>
      </> : <p className="muted">This season predates the skill breakdown. Its original overall change is preserved.</p>}
      {history.length>1 && <>
        <h3>Overall by season</h3>
        {history.map(c=><button key={c.season} className="grade-year" aria-pressed={row.season===c.season} onClick={()=>setYear(c.season)}>
          <span>{c.season}</span><span className="grade-track"><span style={{width:c.to+'%'}}/></span>
          <b>{c.to}</b><Delta value={c.to-c.from}/>
        </button>)}
      </>}
    </>}
    {!row && <p>Batting and bowling develop separately. Playing time and training help young players improve. The first review will appear here after a completed season.</p>}
  </div>;
}
