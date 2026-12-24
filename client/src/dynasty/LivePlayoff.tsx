import { MatchLink, Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import {elapsedIndex} from '../../../shared/dynasty/playback.ts'
import {useMemo} from 'react';
import {nextFixture,playMatch} from '../../../shared/dynasty/league.ts';
import {curve} from '../../../shared/dynasty/wins.ts'
import {Odds} from './Odds.tsx'
import { useEffect, useRef, useState } from 'react';
import { advance, ballLabel, overIndex, type Broadcast, type Jump } from '../../../shared/dynasty/playback.ts';
import type { LiveBall } from '../../../shared/dynasty/match.ts';
import type { Fixture, League } from '../../../shared/dynasty/types.ts';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { venueFor } from '../../../shared/dynasty/season.ts';
import { Paddle, teamStyle } from '../ui.tsx';
import { niceDate, overs, rate, stageName, teamName } from './parts.tsx';
import type { DynastyGame } from './game.ts';
import { commentary, mark } from './liveCommentary.ts';
import './livePlayoff.css';

const speeds = [.5,1,2,4,8,16];
const inningsName = (n: number) => n <= 2 ? (n === 1 ? 'First innings' : 'Chase') :
  'Super Over ' + Math.floor((n-1)/2) + (n%2 ? ' · First' : ' · Chase');

// Only a position and speed live in this tab. Changing the side or toss invalidates the bookmark.
function resume(key: string, match: Broadcast) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved?.revision === match.before.revision && saved.fixture === match.played.id &&
        Number.isInteger(saved.at) && saved.at >= 0 && saved.at < match.feed.length && speeds.includes(saved.speed)) {
      return { at: Number(saved.at), speed: Number(saved.speed), playing: false };
    }
  } catch { /* Playback also works in storage-restricted tabs. */ }
  return { at: 0, speed: 1, playing: true };
}

function Ball({ ball }: { ball: LiveBall }) {
  const text = mark(ball);
  return <span className="live-ball" data-mark={text}>{text}</span>;
}

function Feed({ l, shown, conditions }: { l: League; shown: LiveBall[]; conditions: string }) {
  const [big,setBig] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [shown.length,big]);
  const entries = shown.map((b,i) => ({ b,i })).filter(({b}) => !big || b.wicket || b.scored >= 4);
  return <section className="live-panel live-feed">
    <div className="live-heading"><h2>{big ? 'Highlights' : 'Ball by ball'}</h2>
      <button className="live-filter" onClick={() => setBig(!big)}>{big ? 'All balls' : 'Highlights'}</button>
    </div>
    <ol ref={list} tabIndex={0} aria-label="Latest deliveries first">
      {entries.reverse().map(({b,i}) => {
        const prev = shown[i-1];
        const { call, line } = commentary(l,b,prev?.innings === b.innings ? prev : undefined);
        return <li key={i}>
          <span className="live-time"><b><TeamLink id={b.teamId}>{b.teamId}</TeamLink></b>{ballLabel(b)}</span>
          <Ball ball={b} />
          <div><strong><Mentions>{call}</Mentions></strong><p><Mentions>{line}</Mentions></p></div>
          <span className="live-total">{b.runs}/{b.wkts}</span>
        </li>;
      })}
      {big && !entries.length && <li>Boundaries and wickets will appear here.</li>}
      {!big && <li><div><strong>Toss and conditions</strong><p><Mentions>{conditions}</Mentions>.</p></div></li>}
    </ol>
  </section>;
}

function RunChart({ shown, max }: { shown: LiveBall[]; max: number }) {
  const innings = [shown.filter(b => b.innings === 1),shown.filter(b => b.innings === 2)];
  const ceiling = Math.max(50, ...innings.map(a => Math.ceil((a.at(-1)?.runs ?? 0) / 50)*50));
  const x = (balls: number) => 30 + balls / max * 418;
  const y = (runs: number) => 115 - runs / ceiling * 103;
  return <section className="live-panel live-chart">
    <div className="live-heading"><h2>Run progress</h2>
      <div>{innings.map((a,i) => a.length > 0 && <span key={i} className={'curve curve-'+i}><Mentions>{a[0]!.teamId}</Mentions> {a.at(-1)!.runs}/{a.at(-1)!.wkts}</span>)}</div>
    </div>
    <svg viewBox="0 0 460 142" role="img" aria-label="Cumulative runs by over, with dots at each wicket">
      {[0,.5,1].map(t => <g key={t}>
        <path d={'M30 '+y(t*ceiling)+'h418'} stroke="var(--rail)" />
        <text x="23" y={y(t*ceiling)+4} textAnchor="end">{t*ceiling}</text>
      </g>)}
      {[0,.25,.5,.75,1].map(t => <text key={t} x={x(t*max)} y="135" textAnchor="middle">{t*max/6}</text>)}
      {innings.map((a,i) => a.length > 0 && <g key={i} className={'curve-'+i}>
        <polyline fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" points={'30,115 ' + a.map(b => x(b.balls)+','+y(b.runs)).join(' ')} />
        {a.filter(b => b.wicket).map(b => <circle key={b.balls} cx={x(b.balls)} cy={y(b.runs)} r="3.8" stroke="var(--night)" fill="currentColor" />)}
        <circle cx={x(a.at(-1)!.balls)} cy={y(a.at(-1)!.runs)} r="4" fill="currentColor" />
      </g>)}
    </svg>
  </section>;
}

function Matchup({ l, ball }: { l: League; ball: LiveBall }) {
  const { batter, partner, bowler } = ball;
  if (!batter || !partner || !bowler) return null;
  return <section className="live-panel live-pair">
    <div className="live-heading"><h2>At the crease</h2><small>Last delivery</small></div>
    <div className="live-line muted"><span>Batting</span><span>R</span><span>B</span><span>4s</span><span>6s</span><span>SR</span></div>
    {[batter,partner].map(p => <div className="live-line" key={p.id}>
      <strong><PlayerLink id={p.id}>{l.players[p.id]!.name}</PlayerLink>{p.how ? <em> out</em> : p === batter && <b> *</b>}</strong>
      <b>{p.r}</b><span>{p.b}</span><span>{p.f}</span><span>{p.s}</span><span>{rate(p.r,p.b,100)}</span>
    </div>)}
    <div className="live-line live-bowl muted"><span>Bowling</span><span>O</span><span>R</span><span>W</span><span>Econ</span></div>
    <div className="live-line live-bowl"><strong><PlayerLink id={bowler.id}>{l.players[bowler.id]!.name}</PlayerLink></strong><span>{overs(bowler.b)}</span>
      <span>{bowler.r}</span><b>{bowler.w}</b><span>{rate(bowler.r,bowler.b,6)}</span></div>
  </section>;
}

interface Props { match: Broadcast; game: DynastyGame; onScorecard: (f: Fixture) => void }

export function LivePlayoff({ match, game, onScorecard }: Props) {
  const { before: l, played: f, feed } = match;
  const parallel=useMemo(()=>{
 const scores:{id:string,feed:LiveBall[],home:string,away:string,result:NonNullable<typeof f.result>}[]=[];
 let current=l;
 try{for(let n=0;n<l.fixtures.length;n++){
 const other=nextFixture(current);
 if(!other||other.date>f.date)break;
 const balls:LiveBall[]=[];
 current=playMatch(current,balls);
 if (other.id !== f.id && other.date === f.date)
   scores.push({
     id: other.id,
     feed: balls,
     result: current.fixtures.find((g) => g.id === other.id)!.result!,
     home: other.home,
     away: other.away,
   });
 }}catch{return scores}
 return scores
},[l,f]);
  const key = 'ipl:playoff:' + l.id + (f.stage === 'league' ? ':' + f.id : '');
  const [state,set] = useState(() => resume(key,match));
  const { at, speed, playing } = state;
  const done = at === feed.length, result = f.result!;
  const shown = feed.slice(0,at), last = shown.at(-1);
  const inn = last?.innings ?? 1;
  const change = !!last && !done && feed[at]!.innings !== inn;
  const batting = last?.teamId ?? feed[0]!.teamId;
  const fielding = f.home === batting ? f.away : f.home;
  const runs = last?.runs ?? 0, balls = last?.balls ?? 0, wkts = last?.wkts ?? 0;
  const max = inn > 2 ? 6 : inn===2&&result.rain?result.rain.overs*6:l.rules.season.maxOvers*6;
  const target = last?.target, left = max - balls;
  const need = target ? Math.max(0,target-runs) : 0;
  const over = last ? shown.filter(b => b.innings === inn && overIndex(b) === overIndex(last)) : [];
  const overRuns = over.reduce((n,b) => n+b.scored,0);
  const phase = inn > 2 ? 'Tiebreak' : l.rules.match.phases.find(p => (last ? overIndex(last)+1 : 1) <= p.toOver)?.name;
  const toggle = () => set(s => ({ ...s, playing: !s.playing }));
  const jump = (to: Jump) => set(s => ({ ...s, at: advance(feed,s.at,to), playing: false }));

  useEffect(() => {
    window.scrollTo(0,0);
    const pause = () => { if (document.hidden) set(s => ({ ...s, playing: false })); };
    document.addEventListener('visibilitychange',pause);
    return () => document.removeEventListener('visibilitychange',pause);
  }, []);
  useEffect(() => {
    if (done) game.finishBroadcast(match);
    try {
      if (done) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify({ revision: l.revision, fixture: f.id, at, speed }));
    } catch { /* Storage is optional. */ }
  }, [at,done,f.id,game,key,l.revision,match,speed]);
  useEffect(() => {
    if (!playing || done) return;
    const ms = change ? 4500 : last?.wicket || !last ? 2500 : 1500;
    const timer = window.setTimeout(() => set(s => s.playing && s.at === at ? { ...s, at: s.at+1 } : s),ms/speed);
    return () => window.clearTimeout(timer);
  }, [at,change,done,last,playing,speed]);

  const stateText = done ? 'Full time' : !playing ? 'Paused' : change ? 'Interval' : 'Live';
  const next = feed[at];
  const finish = result.superOver ? 'in the ' + result.margin + ' · ' + Math.max(...result.superOver.runs) + '–' + Math.min(...result.superOver.runs) : 'by ' + result.margin;
  const situation = done&&result.winner==='NR'?'No result · Points shared':done ? teamName(result.winner) + ' won ' + finish :
    change ? next!.target ? next!.teamId + ' need ' + next!.target + ' to win' : 'Scores level · Super Over next' :
    !last ? result.conditions.split('. ').at(-1) :
    target ? batting + ' need ' + need + ' from ' + left + (left === 1 ? ' ball' : ' balls') :
    batting + ' batting first · ' + fielding + ' bowling';
  return <main className="dyn-page live-playoff">
    <div className="live-heading live-title">
      <div><h1>{stageName(l,f)} <span><TeamLink id={f.home}>{f.home}</TeamLink> v <TeamLink id={f.away}>{f.away}</TeamLink></span></h1>
        <p>{ground(venueFor(l,f)).name} · {niceDate(f.date)} {l.season}</p></div>
      <span className="live-status" data-live={playing && !done}>{stateText}</span>
    </div>
    <section className="live-board" style={teamStyle(batting)}>
      <div className="live-score">
        <div><TeamLink id={batting} className="club-badge"><Paddle id={batting}/></TeamLink><strong>{runs}/{wkts}</strong><span>{overs(balls)} <small>ov</small></span></div>
        <div className="live-pace"><span>{inningsName(inn)} · {phase}</span>
          <span>CRR <b>{rate(runs,balls,6)}</b></span>
          {!!target && <span>Target <b>{target}</b></span>}
          {!!target && !done && !change && <span>RRR <b>{rate(need,left,6)}</b></span>}
        </div>
      </div>
      <div className="live-over">
        <div className="live-heading"><strong>{last ? 'Over ' + (overIndex(last)+1) : 'Opening over'}</strong>
          <span>{overRuns} {overRuns === 1 ? 'run' : 'runs'}</span></div>
        <div className="live-chips">{over.map((b,i) => <Ball ball={b} key={i} />)}
          {Array.from({ length: 6-over.filter(b => !b.wide).length },(_,i) => <span key={'empty'+i} className="live-ball empty"/>)}
        </div>
      </div>
      <div className="live-situation" role="status">{done ? <MatchLink id={f.id} target="_self" onClick={() => onScorecard(f)}>{situation}</MatchLink> : <Mentions>{situation}</Mentions>}</div>
    </section>
    {done ? <div className="live-controls">
      <strong>Player of the match · <PlayerLink id={result.best}>{l.players[result.best]!.name}</PlayerLink></strong>
      <MatchLink id={f.id} className="btn btn-line" target="_self" onClick={() => onScorecard(f)}>Scorecard</MatchLink>
      <button className="btn btn-main" onClick={game.leaveBroadcast}>{match.after.phase === 'recap' ? 'Season recap' : match.after.phase === 'playoffs' ? 'Continue playoffs' : 'Back to season'}</button>
    </div> : <div className="live-controls">
      <button className="btn btn-main" onClick={toggle}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d={playing ? 'M1 1h4v12H1zM9 1h4v12H9z' : 'M2 1v12l11-6z'}/></svg>
        {playing ? 'Pause' : 'Play'}
      </button>
      <div className="live-speeds" role="group" aria-label="Playback speed">
        {speeds.map(n => <button key={n} aria-pressed={speed === n} onClick={() => set(s => ({ ...s, speed: n }))}>{n}×</button>)}
      </div>
      <div className="live-jumps" data-break={change}>
        <button onClick={() => jump('ball')}>Next ball</button>
        {!change && <>
          <button onClick={() => jump('over')}>End over</button>
          <button onClick={() => jump('wicket')}>Next wicket</button>
          <button onClick={() => jump('innings')}>End innings</button>
        </>}
        <button onClick={() => jump('result')}>Skip to result</button>
      </div>
    </div>}
    <div className="live-columns">
      <div className="live-stats">
        {last ? <Matchup l={l} ball={last}/> : <section className="live-panel">
          <h2>Opening pair</h2><p><PlayerLink id={feed[0]!.batter!.id}>{l.players[feed[0]!.batter!.id]!.name}</PlayerLink> and <PlayerLink id={feed[0]!.partner!.id}>{l.players[feed[0]!.partner!.id]!.name}</PlayerLink> open for <TeamLink id={batting}>{batting}</TeamLink>.</p>
          <p><PlayerLink id={feed[0]!.bowler!.id}>{l.players[feed[0]!.bowler!.id]!.name}</PlayerLink> has the new ball for <TeamLink id={fielding}>{fielding}</TeamLink>.</p>
        </section>}
        <Odds points={curve(shown,l.rules.season.maxOvers*6)} team={shown[0]?.teamId}/><RunChart shown={shown} max={l.rules.season.maxOvers*6}/>
        {(inn > 1 || change) && !!result.impact?.length && <section className="live-panel live-impact">
          <h2>Impact players</h2>
          {result.impact.map(s => <p key={s.teamId}><TeamLink id={s.teamId}>{s.teamId}</TeamLink> · <PlayerLink id={s.in}>{l.players[s.in]!.name}</PlayerLink> replaces <PlayerLink id={s.out}>{l.players[s.out]!.name}</PlayerLink></p>)}
        </section>}
        {!!parallel.length && <aside className="live-panel">
          <strong>Elsewhere today</strong>
          {parallel.map(x => {
            const index = elapsedIndex(feed, at, x.feed), ball = x.feed[index-1];
            const score = ball ? ball.teamId+' '+ball.runs+'/'+ball.wkts+' · '+overs(ball.balls)+' ov' : 'Starting soon';
            return <p key={x.id}><TeamLink id={x.home}/> v <TeamLink id={x.away}/> · {index >= x.feed.length && done && match.after.fixtures.some(g=>g.id===x.id&&g.result)
              ? <MatchLink id={x.id}>{score} · Final {x.result.winner}</MatchLink>
              : score}</p>;
          })}
        </aside>}
      </div>
      <Feed l={l} shown={shown} conditions={inn===1?result.conditions.split(' · Rain delay')[0]!:result.conditions}/>
    </div>
  </main>;
}
