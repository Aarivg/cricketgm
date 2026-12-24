import { LeagueLink, Mentions, TeamLink } from './LeagueLinks.tsx';
import {usePageState} from './useLeaguePage.ts';
import { newsroom, powerRankings } from '../../../shared/dynasty/news.ts';
import type { League, Fixture } from '../../../shared/dynasty/types.ts';
import { Paddle } from '../ui.tsx';
import { niceDate, Src } from './parts.tsx';

interface Props { rankings?:boolean; l:League; onMatch:(f:Fixture)=>void; onPlayer:(id:string)=>void }
export function News({l,onMatch,onPlayer,rankings}:Props) {
  const [mine,setMine] = usePageState('news.mine',false);
  const stories = newsroom(l,mine);
  const {week,rows} = powerRankings(l);
  return !rankings ? <section>
      <h2>League news <Src kind="sim"/></h2>
      <p className="muted">Stories from your save. Fan reactions and transfer rumours are fictional.</p>
      <label className="check"><input type="checkbox" checked={mine} onChange={()=>setMine(!mine)}/>Only <TeamLink id={l.userTeam}>{l.userTeam}</TeamLink></label>
      {!stories.length && <p>No updates yet.</p>}
      {stories.map((s,i)=><article className="news-story" key={i}>
        <div className="kicker">{s.tag}{s.match && <span>{niceDate(s.match.date)}</span>}</div>
        <h3>{s.player || s.match ? <LeagueLink to={s.match ? {kind:'scorecard',id:s.match.id,year:l.season} : {kind:'player',id:s.player!}} className="linkish" onClick={()=>s.match ? onMatch(s.match) : onPlayer(s.player!)}>{s.title}</LeagueLink> : <Mentions>{s.title}</Mentions>}</h3>
        <p><Mentions>{s.detail}</Mentions></p>
        {s.fan && <p className="muted"><Mentions>{s.fan}</Mentions></p>}
      </article>)}
    </section> : <section><h2>Power rankings · Week {week}</h2>
      <p className="muted">Season results and the last five games carry equal weight. Arrows show movement since last week.</p>
      {!rows.length ? <p>Rankings open after the first match.</p> :
        <ol className="rows">{rows.map((r,i)=><li key={r.id}>
          <span className="rank">{i+1}</span><TeamLink id={r.id} className="club-badge"><Paddle id={r.id} size="s"/></TeamLink><strong className="r-name">{r.form || '—'}</strong>
          <span>{r.change ? (r.change>0?'↑ ':'↓ ')+Math.abs(r.change) : '—'}</span>
        </li>)}</ol>}
    </section>;
}
