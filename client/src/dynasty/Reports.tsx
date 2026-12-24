import { LeagueLink, MatchLink, Mentions, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import {milestones} from '../../../shared/dynasty/milestones.ts'
import {seasonAwards} from '../../../shared/dynasty/career.ts';
import {tour} from '../../../shared/dynasty/tours.ts';
import {Odds} from './Odds.tsx'
import { archiveMatch } from '../../../shared/dynasty/rivalry.ts';
import { leaders, nextFixture, table } from '../../../shared/dynasty/league.ts';
import { awardRanks } from '../../../shared/dynasty/career.ts';
import type { League, Fixture, TableRow } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { forecast } from '../../../shared/dynasty/match.ts';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { venueFor } from '../../../shared/dynasty/season.ts';
import { Paddle } from '../ui.tsx';
import { inningsScore, niceDate, PName, stageName, teamName } from './parts.tsx';

type Props = {
  page: 'daily'|'log'|'leagueStats'|'injuries'|'gm'|'achievements'|'awards'|'playerGraph'|'teamGraph';
  l: League; onPlayer: (id:string)=>void; onTeam: (id:string)=>void; onMatch: (f:Pick<Fixture,'id'>, year?:number)=>void;
};

function Daily({l,onMatch,onTeam}:Props) {
  const dates = [...new Set(l.fixtures.map(f=>f.date))].sort();
  const [date,setDate] = usePageState('Reports.date.' + l.season, nextFixture(l)?.date ?? dates.at(-1)!);
  const i = dates.indexOf(date);
  const days = dates.slice(i,i+7);
  return <>
    <div className="gm-filters day-picker">
      <button className="btn btn-line" disabled={!i} onClick={()=>setDate(dates[i-1]!)}>Previous</button>
      <select aria-label="Match day" value={date} onChange={e=>setDate(e.target.value)}>
        {dates.map(d=><option key={d} value={d}>{niceDate(d)}</option>)}
      </select>
      <button className="btn btn-line" disabled={i===dates.length-1} onClick={()=>setDate(dates[i+1]!)}>Next</button>
    </div>
    {days.map((day,n)=><section className="match-day" key={day}>
      <h2>{niceDate(day)}{!n && ' · Selected day'}</h2>
      {l.fixtures.filter(f=>f.date===day).map(f=>{
        const venue=venueFor(l,f);
        const m=f.result;
        const side=(id:string)=>{
          const innings=m?.innings.find(inn=>inn.teamId===id);
          return <TeamLink id={id} className="linkish" onClick={()=>onTeam(id)}>
            <Paddle id={id} size="s"/>{teamName(id)}{innings && <strong>{inningsScore(innings)}</strong>}
          </TeamLink>;
        };
        return <div key={f.id} className="day-match">
          <div>{side(f.home)}{side(f.away)}</div>
          <div>{stageName(l,f)} · {ground(venue).name}<br/>
            {m?<MatchLink id={f.id} className="linkish" onClick={()=>onMatch(f)}>{m.winner==='NR'?'Points shared':m.winner+' won'} {m.winner==='NR'?null:m.superOver?'in a Super Over':'by '+m.margin} · Scorecard</MatchLink>:
              <MatchLink id={f.id} className="linkish" onClick={()=>onMatch(f)}>{forecast(l.seed+'|match|'+f.id,venue,l.rules).text}</MatchLink>}
          </div>
        </div>;
      })}
    </section>)}
  </>;
}

function Log({l,onMatch,onTeam,onPlayer,year}:Props & {year:number}) {
  const [team,setTeam] = usePageState('Reports.team', '');
  const current = year===l.season && l.fixtures.length>0;
  const matches = current ? l.fixtures.filter(f=>f.result).map(archiveMatch) : l.history.find(h=>h.season===year)?.matches ?? [];
  const rows = matches.filter(m=>!team || [m.home,m.away].includes(team)).reverse();
  return <>
    <div className="gm-filters"><select aria-label="Franchise" value={team} onChange={e=>setTeam(e.target.value)}>
      <option value="">All franchises</option>
      {[...new Set(matches.flatMap(m=>[m.home,m.away]))].sort().map(id=><option key={id} value={id}>{teamName(id)}</option>)}
    </select></div>
    {!rows.length && <p>No completed matches on file for this season.</p>}
    {rows.map(m=><div className="office-line" key={m.id}>
      <div><strong><MatchLink id={m.id} year={year}>{niceDate(m.date)} · {m.score}</MatchLink></strong>
        <div>{m.winner==='NR'?'Points shared':<TeamLink id={m.winner} className="linkish" onClick={()=>onTeam(m.winner)}>{teamName(m.winner)}</TeamLink>} <MatchLink id={m.id} year={year}>{m.winner==='NR'?'No result':m.superOver ? 'won in a Super Over' : 'won by '+m.margin}</MatchLink></div>
      </div>
      <div>Player of the match<br/><PName p={l.players[m.best]!} onOpen={onPlayer}/></div>
      {!current&&m.odds&&<details><summary>Win probability</summary><Odds points={m.odds} team={m.first}/></details>}
      <MatchLink id={m.id} year={year} className="btn btn-line" onClick={()=>onMatch(m, year)}>Scorecard</MatchLink>
    </div>)}
  </>;
}

function Injuries({l,onPlayer}:Props) {
  const players = Object.values(l.players);
  const active = players.filter(p=>p.injury).sort((a,b)=>b.injury!.left-a.injury!.left);
  const history = players.flatMap(p=>p.profile.injuries.map(i=>({p,i}))).sort((a,b)=>b.i.since.localeCompare(a.i.since));
  return <>
    <section><h2>Currently out · {active.length}</h2>
      {active.map(p=><div key={p.id} className="office-line"><span><PName p={p} onOpen={onPlayer}/> · <Mentions>{p.contract?.teamId}</Mentions></span>
        <span>{p.injury!.what}</span><strong>{p.injury!.left} match{p.injury!.left===1?'':'es'} left</strong></div>)}
      {!active.length && <p>No players are sidelined.</p>}
    </section>
    <section><h2>Injury history</h2>
      {!history.length && <p>No injuries recorded yet.</p>}
      {history.map(({p,i})=><div key={p.id+i.since} className="office-line"><span><PName p={p} onOpen={onPlayer}/></span>
        <span>{i.since} · {i.what}</span><span>{i.matches} match{i.matches===1?'':'es'}</span></div>)}
    </section>
  </>;
}

function Seasons({page,l,onTeam}:Props) {
  const years = [...l.history].reverse();
  const mine = l.userTeam;
  if (page==='achievements') {
    const first = (test:(h:League['history'][number])=>boolean)=>l.history.find(test)?.season;
    const records=milestones(l);const badges = [...records.rows,
      ['Win with an U21 regular',first(h=>h.champion===(h.user.team??mine)&&Object.values(l.players).some(p=>p.age-((p.retired??l.season)-h.season)<21&&p.seasons.some(s=>s.season===h.season&&s.teamId===h.champion&&s.m>=6)))],
      ['Develop an MVP',first(h=>seasonAwards(l,h.season).mvp?.p.seasons.some(s=>s.season===h.season&&s.teamId===(h.user.team??mine))??false)],
      ['Win the affiliate double',first(h=>!!l.affiliate&&h.season>=l.affiliate.joined&&h.champion===l.affiliate.owner&&h.champion===(h.user.team??mine)&&tour(l.affiliate.index,l.seed,h.season,1,l.affiliate).champion===l.affiliate.club)],
      ['Top of the table',first(h=>h.user.rank===1)],
      ['Reach a final',first(h=>h.champion===(h.user.team??mine) || h.runnerUp===(h.user.team??mine))],
      ['Lift the trophy',first(h=>h.champion===(h.user.team??mine))],
      ['Win back-to-back titles',first(h=>h.champion===(h.user.team??mine) && l.history.some(y=>y.season===h.season-1 && y.champion===(y.user.team??mine)))],
      ['Bring home the Orange Cap',first(h=>h.topBat?.teamId===(h.user.team??mine))],
      ['Bring home the Purple Cap',first(h=>h.topBowl?.teamId===(h.user.team??mine))],
      ['Finish in profit',first(h=>(h.board?.profit??0)>0)],
    ] as const;
    return <section><h2>GM achievements · {badges.filter(([,y])=>y).length} of {badges.length}</h2>
      {badges.map(([name,year])=><div key={name} className="office-line"><span>{name}</span><strong>{year??'Locked'}</strong></div>)}
      <p className="muted">Milestones update at the end of each season.</p><h3>Youngest champions · estimated ages</h3>{records.youngest.map((p,i)=><p key={i}>{p.season} · <Mentions>{p.name}</Mentions> · {p.age}</p>)}</section>;
  }
  if(page==='gm') return <>
    <h2>Career · {years.filter(h=>h.champion===(h.user.team??mine)).length} titles</h2>
    {!years.length && <p>Your first report arrives after the {l.season} final.</p>}
    {years.map(h=>{
      const r=h.table.find(t=>t.teamId===(h.user.team??mine));
      return <div key={h.season} className="office-line">
        <div><strong>{h.season} · <Mentions>{h.user.team??mine}</Mentions> · #{h.user.rank} · {r?.wins} W – {r?.losses} L</strong><p>{h.user.note}</p></div>
        {h.board && <span>Profit {h.board.profit<0?'−':''}{formatCr(Math.abs(h.board.profit))} · Fans {h.board.fans}</span>}
      </div>;
    })}
  </>;
  const seasons = years.map(h=>({year:h.season,rows:h.table,champion:h.champion}));
  if(l.fixtures.length && !years.some(h=>h.season===l.season)) seasons.unshift({year:l.season,rows:table(l),champion:''});
  if(!seasons.length) return <p>League totals will appear when the first schedule opens.</p>;
  return <><p className="muted">Regular-season totals across all franchises</p>
    <div className="gm-data gm-scroll"><table className="stats"><thead><tr>
      {['Season','Teams','Matches','Runs','Runs per over','Table leader','Champion'].map(k=><th key={k}>{k}</th>)}
    </tr></thead><tbody>
      {seasons.map(({year,rows,champion})=>{
        const sum=(k:'played'|'runsFor'|'ballsFor')=>rows.reduce((n,r)=>n+r[k],0);
        return <tr key={year}><td>{year}</td><td>{rows.length}</td><td>{sum('played')/2}</td><td>{sum('runsFor')}</td>
          <td>{sum('ballsFor')?(6*sum('runsFor')/sum('ballsFor')).toFixed(2):'—'}</td>
          {[sum('played')?rows[0]?.teamId:'',champion].map((id,i)=><td key={i}>{id?<TeamLink id={id} className="linkish" onClick={()=>onTeam(id)}>{id}</TeamLink>:'—'}</td>)}
        </tr>;
      })}
    </tbody></table></div></>;
}

const metrics = {points:'Points',wins:'Wins',runsFor:'Runs scored',runsAgainst:'Runs conceded'} as const;
function Graph({l,page,onTeam,onPlayer,year}: Props & {year:number}) {
  const players=page==='playerGraph';
  const [stat,setStat]=usePageState<'runs'|'wkts'>('Reports.stat', 'runs');
  const [metric,setMetric]=usePageState<keyof typeof metrics>('Reports.metric', 'points');
  const rows:TableRow[]=l.history.find(h=>h.season===year)?.table ?? (l.fixtures.length?table(l):[]);
  const data = players ? leaders(l,year,stat).slice(0,20).map(({p,s})=>({id:p.id,name:p.name,value:s[stat]})) :
    rows.map(r=>({id:r.teamId,name:teamName(r.teamId),value:r[metric]})).sort((a,b)=>b.value-a.value);
  const max=data[0]?.value;
  return <>
    <div className="gm-filters">{players ?
      <select aria-label="Player metric" value={stat} onChange={e=>setStat(e.target.value as typeof stat)}>
        <option value="runs">Runs</option><option value="wkts">Wickets</option></select> :
      <select aria-label="Team metric" value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}>
        {Object.entries(metrics).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}
      <span className="muted">{players?'Top 20 · including playoffs':'Regular season'}</span></div>
    {max ? data.map(d=><LeagueLink to={{kind:players?'player':'team',id:d.id}} key={d.id} className="report-bar" onClick={()=>(players?onPlayer:onTeam)(d.id)}>
      <span>{d.name}</span><span className="report-track"><span style={{width:(100*d.value/max)+'%'}}/></span><strong>{d.value}</strong>
    </LeagueLink>) : <p>No results yet for this metric.</p>}
  </>;
}

function Races({l,year,onPlayer}: Pick<Props,'l'|'onPlayer'> & {year:number}) {
  const ranks=awardRanks(l,year);
  if (!ranks.mvp.length) return <p>The races begin when the first match finishes.</p>;
  const final=l.history.some(h=>h.season===year);
  const races=[
    {name:'Orange Cap',stat:'Runs',rows:leaders(l,year,'runs').slice(0,10).map(r=>({...r,value:r.s.runs}))},
    {name:'Purple Cap',stat:'Wkts',rows:leaders(l,year,'wkts').slice(0,10).map(r=>({...r,value:r.s.wkts}))},
    {name:'Player of the season',stat:'Pts',rows:ranks.mvp.slice(0,10).map(r=>({...r,value:r.points}))},
    {name:'Emerging player · U24',stat:'Pts',rows:ranks.emerging.slice(0,10).map(r=>({...r,value:r.points}))},
  ];
  return <>
    <p className="muted">{final?'Final standings':'Live standings'} · Top 10 per award, including playoffs. Each run earns one point and each wicket earns 22.</p>
    <div className="award-tables">{races.map(({name,stat,rows})=><section key={name}>
      <h2>{name}</h2>
      {!rows.length ? <p>No qualifying players yet.</p> :
        <div className="gm-data gm-scroll"><table className="stats" aria-label={name}>
          <thead><tr><th>#</th><th>Player</th><th>Team</th><th title="Matches">M</th><th>{stat}</th></tr></thead>
          <tbody>{rows.map(({p,s,value},i)=><tr key={p.id} className={s.teamId===l.userTeam?'mine':''}>
            <td>{i+1}</td><td><PName p={p} onOpen={onPlayer}/></td><td><TeamLink id={s.teamId}>{s.teamId}</TeamLink></td><td>{s.m}</td><td><strong>{value}</strong></td>
          </tr>)}</tbody>
        </table></div>}
    </section>)}</div>
  </>;
}

export function Reports(props:Props) {
  const {l,page,onPlayer}=props;
  const years=[...new Set([l.season,...l.history.map(h=>h.season)])].sort((a,b)=>b-a);
  const [year,setYear]=usePageState('Reports.year', l.season);
  if(page==='daily') return <Daily {...props}/>;
  if(page==='injuries') return <Injuries {...props}/>;
  if(page==='gm'||page==='achievements'||page==='leagueStats') return <Seasons {...props}/>;
  return <>
    <div className="gm-filters"><label>Season <select value={year} onChange={e=>setYear(Number(e.target.value))}>
      {years.map(y=><option key={y}>{y}</option>)}</select></label></div>
    {page==='log'?<Log {...props} key={year} year={year}/> : page==='awards' ?
      <Races l={l} year={year} onPlayer={onPlayer}/> : <Graph {...props} year={year}/>}
  </>;
}
