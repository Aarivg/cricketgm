import { MatchLink, TeamLink } from './LeagueLinks.tsx';
import {usePageState} from './useLeaguePage.ts';
import { bracket, finalGround, playoffPlaces } from '../../../shared/dynasty/season.ts';
import { leagueStrengths } from '../../../shared/dynasty/strength.ts';
import type { Fixture, League, TableRow } from '../../../shared/dynasty/types.ts';
import { Paddle } from '../ui.tsx';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { niceDate } from './parts.tsx';

export function Bracket({l,rows,onMatch}:{l:League;rows:TableRow[];onMatch:(f:Fixture)=>void}) {
  const [picks,setPicks]=usePageState<Record<string,string>>('picks.'+l.season,{});
  const places=playoffPlaces(l);
  const {strengths}=leagueStrengths(l);
  const winners = new Map<string,string>(), losers = new Map<string,string>();
  const seeds = rows.map(r=>r.teamId);
  function resolve(ref:string) {
    const [kind,id]=ref.split(':') as [string,string];
    if (kind==='seed') return seeds[Number(id)-1];
    if (kind==='wild') {
      const wc=seeds.filter(x=>x===winners.get('WC1') || x===winners.get('WC2'));
      return wc.length===2 ? wc[id==='higher'?0:1] : undefined;
    }
    return (kind==='loser' ? losers : winners).get(id);
  }
  const draw=bracket(l.rules,places).map(spec=>{
    const f=l.fixtures.find(x=>x.stage===spec.id);
    const a=f?.home ?? resolve(spec.home), b=f?.away ?? resolve(spec.away);
    const key=[spec.id,a,b].join('|');
    const winner=f?.result?.winner ?? picks[key];
    if (winner && a && b) {
      winners.set(spec.id,winner);
      losers.set(spec.id,winner===a?b:a);
    }
    const odds=a && b ? Math.round(100/(1+Math.exp((strengths[b]!.overall-strengths[a]!.overall-(places===6 && spec.id!=='F'?1:0))/8))) : 0;
    return <article key={key}><h3>{spec.name}</h3>
      <small>{f ? niceDate(f.date) : spec.id==='F' && places===6 ? ground(finalGround(l)).name : 'Projection'}</small>
      {[a,b].map((team,i)=>team ? <div key={team} className="draw-team" data-won={winner===team}>
        #{seeds.indexOf(team)+1} <TeamLink className="club-badge" id={team}><Paddle id={team} size="s"/></TeamLink>
        {f?.result ? <MatchLink id={f.id}>{f.result.innings.find(inn=>inn.teamId===team)?.runs}</MatchLink> :
          <button className="linkish" aria-label={'Pick '+team} aria-pressed={winner===team} disabled={!a||!b}
            onClick={()=>setPicks({...picks,[key]:team})}>{a && b ? (i?100-odds:odds)+'%' : 'Bye'}</button>}
      </div> : <p className="muted" key={i}>{spec.id==='SF1'?'Lower seed':spec.id==='SF2'?'Higher seed':'To be decided'}</p>)}
      {f?.result && <MatchLink id={f.id} className="linkish" onClick={()=>onMatch(f)}>{winner} won · Scorecard</MatchLink>}
    </article>;
  });
  return <section className="bracket">
    <h2>Road to the title</h2>
    <p>{l.phase==='season'?'Projected from today’s standings. ':''}Pick winners to preview the next round. Picks never change your save.
      {places===6 && ' Seeds 1 and 2 have byes. Neutral final at '+ground(finalGround(l)).name+'.'}</p>
    <div className="draw">{draw}</div>
    {winners.has('F') && <strong>{l.phase==='recap'?'Champion':'Your pick'} · <TeamLink id={winners.get('F')}/></strong>}
    {Object.keys(picks).length>0 && <button className="btn btn-quiet" onClick={()=>setPicks({})}>Clear picks</button>}
  </section>;
}
