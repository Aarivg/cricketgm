import { useState } from 'react';
import { newsroom, powerRankings } from '../../../shared/dynasty/news.ts';
import type { League, Fixture } from '../../../shared/dynasty/types.ts';
import { Paddle } from '../ui.tsx';
import { niceDate, Src } from './parts.tsx';

interface Props { rankings?:boolean; l:League; onMatch:(f:Fixture)=>void; onPlayer:(id:string)=>void }
export function News({l,onMatch,onPlayer,rankings}:Props) {
  const [mine,setMine] = useState(false);
  const stories = newsroom(l,mine);
  const {week,rows} = powerRankings(l);
  return !rankings ? <section>
      <h2>League news <Src kind="sim"/></h2>
      <p className="muted">Stories from your save. Fan reactions and transfer rumours are fictional.</p>
      <label className="check"><input type="checkbox" checked={mine} onChange={()=>setMine(!mine)}/>Only {l.userTeam}</label>
      {!stories.length && <p>No updates yet.</p>}
      {stories.map((s,i)=><article className="news-story" key={i}>
        <div className="kicker">{s.tag}{s.match && <span>{niceDate(s.match.date)}</span>}</div>
        <h3><button className="linkish" onClick={()=>s.match ? onMatch(s.match) : onPlayer(s.player!)}>{s.title}</button></h3>
        <p>{s.detail}</p>
        {s.fan && <p className="muted">{s.fan}</p>}
      </article>)}
    </section> : <section><h2>Power rankings · Week {week}</h2>
      <p className="muted">Season results and the last five games carry equal weight. Arrows show movement since last week.</p>
      {!rows.length ? <p>Rankings open after the first match.</p> :
        <ol className="rows">{rows.map((r,i)=><li key={r.id}>
          <span className="rank">{i+1}</span><Paddle id={r.id} size="s"/><strong className="r-name">{r.form || '—'}</strong>
          <span>{r.change ? (r.change>0?'↑ ':'↓ ')+Math.abs(r.change) : '—'}</span>
        </li>)}</ol>}
    </section>;
}
