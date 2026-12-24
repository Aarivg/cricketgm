import { MatchLink, Mentions, TeamLink } from './LeagueLinks.tsx';
import {usePageState} from './useLeaguePage.ts';
import { useMemo } from 'react';
import { franchiseLegacy } from '../../../shared/dynasty/legacy.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { Paddle } from '../ui.tsx';
import { PName, teamName } from './parts.tsx';

export function FranchiseHistory({l,onPlayer}:{l:League;onPlayer:(id:string)=>void}) {
  const [id,setId]=usePageState('franchise.team',l.userTeam);
  const h=useMemo(()=>franchiseLegacy(l,id),[l,id]);
  const mine=id===l.userTeam;
  const wins=h.years.reduce((n,y)=>n+y.table.find(t=>t.teamId===id)!.wins,0);
  const trips=h.years.filter(y=>y.playoffs.some(f=>f.home===id || f.away===id)).length;
  return <section className="heritage">
    <h2>Franchise legacy</h2>
    <label className="field">Franchise<select value={id} onChange={e=>setId(e.target.value)}>
      {Object.keys(l.teams).map(t=><option value={t} key={t}>{teamName(t)}</option>)}
    </select></label>
    {!h.years.length ? <p>Club history opens at the end of its first season.</p> : <>
      <div className="banner"><TeamLink id={id} className="club-badge"><Paddle id={id} size="m"/></TeamLink><strong>{h.titles.length} titles · {trips} playoff appearances · {wins} league wins</strong></div>
      {mine && <p>Manager record · {h.years.length} seasons · {h.years.filter(y=>y.runnerUp===id).length} runner-up finishes · {h.years.filter(y=>y.board && y.board.profit>0).length} profitable seasons</p>}
      <div className="pre">
        <section>
          <h3>Championship banners</h3>
          {!h.titles.length && <p className="muted">Still chasing a first title.</p>}
          {h.titles.map(y=>{
            const roster=Object.keys(y.payroll??{}).filter(x=>y.payroll![x]![0]===id);
            return <details className="adv" key={y.season}>
              <summary>★ {y.season} · Beat <TeamLink id={y.runnerUp}>{y.runnerUp}</TeamLink></summary>
              <p>{y.matches?.find(m=>m.stage==='F') ? <MatchLink id={y.matches.find(m=>m.stage==='F')!.id} year={y.season}>{y.playoffs.at(-1)?.score}</MatchLink> : y.playoffs.at(-1)?.score}</p>
              {roster.length ? roster.filter(x=>l.players[x]).map(x=><span key={x}><PName p={l.players[x]!} onOpen={onPlayer}/> </span>) : 'Roster unavailable in this older save.'}
            </details>;
          })}
          <h3>Franchise legends</h3>
          <p>Most runs · <Mentions>{h.mostRuns?.p.name}</Mentions> {h.mostRuns?.runs}<br/>Most wickets · <Mentions>{h.mostWickets?.p.name}</Mentions> {h.mostWickets?.wickets}</p>
          <ol className="rows">{h.players.slice(0,5).map(x=><li key={x.p.id}><span className="r-name">
            <PName p={x.p} onOpen={onPlayer}/><small>{x.games} matches · {x.runs} runs · {x.wickets} wickets · {x.rings} titles</small>
          </span></li>)}</ol>
          <h3>Retired numbers</h3>
          <p className="muted">Simulated shirts are retired after 30 appearances for this franchise and retirement from the game.</p>
          {h.retired.map(x=><p key={x.p.id}><strong>#{h.numbers.get(x.p.id)}</strong> · <PName p={x.p} onOpen={onPlayer}/></p>)}
        </section>
        <section>
          <h3>All-time XI</h3>
          <p className="muted">A balanced XI based on runs, wickets and titles with <TeamLink id={id}>{id}</TeamLink>.</p>
          {!h.xi.length && <p>Waiting for enough eligible players to field an XI.</p>}
          <ol className="rows">{h.xi.map((x,i)=><li key={x}><span className="rank">{i+1}</span>
            <span className="r-name"><PName p={l.players[x]!} onOpen={onPlayer}/></span>{l.players[x]!.role}
          </li>)}</ol>
        </section>
      </div>
      <details className="adv"><summary>Greatest matches and head-to-head records</summary>
        {h.classics.map(m=><article className="news-story" key={m.id}>
          <strong>{m.date} · {m.stage==='F'?'Final':m.stage==='league'?'League':m.stage}</strong>
          <p><MatchLink id={m.id} year={h.years.find(y=>y.matches?.includes(m))?.season}>{m.score} · {m.winner} won {m.superOver?'in a Super Over':'by '+m.margin}</MatchLink></p>
          Player of the match · <PName p={l.players[m.best]!} onOpen={onPlayer}/>
        </article>)}
        <ul className="rows">{[...h.meetings].map(([t,r])=><li key={t}><TeamLink id={t} className="club-badge"><Paddle id={t} size="s"/></TeamLink>{r.wins} wins · {r.losses} losses</li>)}</ul>
      </details>
    </>}
  </section>;
}
