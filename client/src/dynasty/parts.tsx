import { MatchLink, Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import { DetailPage } from './DetailPage.tsx';
import { forecast } from '../../../shared/dynasty/match.ts';
import {trajectory} from '../../../shared/dynasty/potential.ts'
import {Odds} from './Odds.tsx'
import { Timeline } from './Timeline.tsx';
import { scoutingRange as scoutBand } from '../../../shared/dynasty/potential.ts';
import { happiness, moodText, personality } from '../../../shared/dynasty/morale.ts';
import { projection } from '../../../shared/dynasty/potential.ts';
import { Development } from './Development.tsx';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { NationalRecord } from './International.tsx';
import { nation } from '../../../shared/dynasty/international.ts';
import { circuitReport } from '../../../shared/dynasty/development.ts';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { roundName, venueFor } from '../../../shared/dynasty/season.ts';
import { type ReactNode } from 'react';
import { brand } from '../../../shared/data.ts';
import { formatCr } from '../../../shared/money.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
import type { DPlayer, Fixture, Innings, League, SeasonStats, Transaction } from '../../../shared/dynasty/types.ts';
import { ROLE_LABEL, type TeamId } from '../../../shared/types.ts';
import { Paddle } from '../ui.tsx';
import { PlayerInsights } from './Insights.tsx';
import { scoutReport } from '../../../shared/dynasty/profile.ts';
import { scoutPrice } from '../../../shared/dynasty/career.ts';
import { type DynastyGame, basisText } from './game.ts';

/** Says whether something on screen came from the supplied file or from the game. */
export const Src = ({ kind, children }: { kind: 'real' | 'sim' | 'est'; children?: ReactNode }) => (
  <span className={`src src-${kind}`}>{children ?? { real: 'Supplied 2027 data', sim: 'Simulated', est: 'Game estimate' }[kind]}</span>
);
export const teamName = (id: TeamId) => brand(id).name;
export const overs = (balls: number) => `${Math.trunc(balls / 6)}.${balls % 6}`;
export const niceDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const rate = (a: number, b: number, k: number) => (b ? ((a / b) * k).toFixed(k === 100 ? 1 : 2) : '-');
export const formWord = (f: number) => (f >= 3 ? 'Hot' : f >= 1 ? 'Good' : f > -1 ? 'Steady' : f > -3 ? 'Dipping' : 'Cold');

export function PName({ p, onOpen }: { p: DPlayer; onOpen: (id: string) => void }) {
  return <PlayerLink id={p.id} className="pname" onClick={() => onOpen(p.id)}>{p.name}{p.overseas && <abbr title={`Overseas${nation(p) ? `, ${nation(p)}` : ''}`}>OS</abbr>}{p.origin === 'prospect' && <abbr className="fic" title="Fictional prospect">Fictional</abbr>}</PlayerLink>;
}

export const TX: Record<Transaction['type'], string> = {
  transferred: 'Transferred', renewed: 'Renewed', drafted: 'Draft pick', opening: 'Retained for 2027', bought: 'Bought at auction', retained: 'Retained', released: 'Released', expired: 'Deal ended', retired: 'Retired (simulated)', signed: 'Signed', newcomer: 'Joined the auction pool', prospect: 'Entered the game', left: 'Left the game',
};
export const txText = (t: Transaction) => t.type === 'opening' ? `Retained by ${t.teamId} for 2027, ${formatCr(t.amount ?? 0)}` : `${TX[t.type]}${t.teamId ? ` ${t.type === 'released' || t.type === 'expired' || t.type === 'retired' ? 'by' : 'for'} ${t.teamId}`.replace('Deal ended by', 'Deal ended with').replace('Retired (simulated) by', 'Retired (simulated) from') : ''}${t.amount ? `, ${formatCr(t.amount)}` : ''}${t.note ? ` · ${t.note}` : ''}`;

export function PlayerPage({ game, l, id, onClose, children }: { game?: DynastyGame; l: League; id: string; onClose: () => void; children?: ReactNode }) {
  const [page,setPage] = usePageState('parts.page', 'Overview');
  const p = circuitReport(l, l.players[id]!);
  const mood=happiness(l,p);
  const band=scoutBand(l,p);
  const { skills, confidence, recovery, injuries, streak } = p.profile;
  const sum = (k: keyof SeasonStats) => p.seasons.reduce((n, s) => n + (s[k] as number), 0);
  const moves = l.transactions.filter((t) => t.playerId === id);
  const start = p.ratings[0]?.[1];
  return (
    <DetailPage title={p.name+(p.contract&&l.jerseys?.[p.contract.teamId]?.[p.id]?' · #'+l.jerseys[p.contract.teamId]![p.id]!.number:'')} onClose={onClose}>
      {game && <button className="btn btn-line" aria-pressed={!!l.shortlist?.includes(id)} disabled={game.view.busy}
        onClick={() => game.shortlist(id)}>{l.shortlist?.includes(id) ? '★ Shortlisted' : '☆ Add to shortlist'}</button>}
      <p className="player-tags"><span className="tag tag-role">{ROLE_LABEL[p.role]}</span><span className="tag">{p.overseas ? `Overseas${nation(p) ? `, ${nation(p)}` : ''}` : 'Domestic'}</span>{p.contract && <span className="tag"><TeamLink id={p.contract.teamId}>{teamName(p.contract.teamId)}</TeamLink></span>}{p.retired && <span className="tag">Out of the game since {p.retired}</span>}</p>
      <div className="gm-tabs">{['Overview','Stats','Development','Scouting','History'].map(name =>
        <button key={name} aria-pressed={page === name} onClick={() => setPage(name)}>{name}</button>)}</div>
      {page === 'Overview' && <>
      <div className="player-line">{[['Age',p.age],['OVR',overall(p)],['POT',p.retired?'—':projection(l,p).pot],['Salary',p.contract?formatCr(p.contract.salary):'—'],['Matches',sum('m')],['Runs',sum('runs')],['Wickets',sum('wkts')]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <div className="split">
        <section>
          <h3>{p.origin === 'prospect' ? 'Identity' : p.origin === 'newcomer' ? 'Real player' : 'From the 2027 file'} {p.origin === 'prospect' ? <Src kind="sim">Fictional</Src> : p.origin === 'newcomer' ? <Src kind="real">Published roster</Src> : <Src kind="real" />}</h3>
          <dl className="kv">
            {p.origin === 'prospect'
              ? <div><dt>Source</dt><dd>Invented for this game in {p.joined}</dd></div>
              : p.origin === 'newcomer' ? <><div><dt>First auction</dt><dd>{p.joined}</dd></div><div><dt>Country</dt><dd>{p.country}</dd></div></>
              : <><div><dt>Role</dt><dd>{p.sourcedRole}</dd></div><div><dt>2027 status</dt><dd>{p.origin === 'retained-2027' ? 'Retained' : p.origin === 'late-2027' ? 'Late auction entry' : 'In the auction pool'}</dd></div></>}
            {p.contract && <div><dt>Deal</dt><dd>{formatCr(p.contract.salary)} a season to {p.contract.until} {p.contract.via !== 'opening' && '(simulated)'}</dd></div>}
          </dl>
        </section>
        <section>
          <h3>In this game <Src kind="est">{basisText[p.ratingBasis]}</Src></h3>
          <dl className="kv">
            <div><dt>Rating</dt><dd>{overall(p)}{start !== undefined && p.ratings.length > 1 ? ` (${start} in ${p.ratings[0]![0]})` : ''}</dd></div>
            {!p.retired && <div><dt>Potential</dt><dd>{projection(l,p).pot} POT</dd></div>}
            <div><dt>Batting, bowling</dt><dd>{Math.round(p.bat)}, {p.bowl ? `${Math.round(p.bowl)} ${p.bowlStyle ?? ''}` : 'does not bowl'}</dd></div>
            <div><dt>Age</dt><dd>{p.age}{p.origin !== 'prospect' && ' (estimate)'}</dd></div>
            <div><dt>Form</dt><dd>{formWord(p.form)}</dd></div>
            {p.injury && <div><dt>Injury</dt><dd>{p.injury.what}, {p.injury.kind === 'long' ? 'long term' : 'short term'}: out for {p.injury.matches} {p.injury.matches === 1 ? 'match' : 'matches'}, {p.injury.left} still to miss</dd></div>}
          </dl>
        </section>
      </div>
      <p className="muted">Simulated personality · {personality(p)}</p>
      {mood && <section className="grade-detail">
        <h3>{moodText(mood)} <span>{mood.score}/100</span></h3>
        <p><TeamLink id={mood.team}>{mood.team}</TeamLink> · {mood.year} · Played {mood.played} of {mood.games} available games</p>
        <div className="roster-overview">{Object.entries({'Playing time':mood.opportunity,'Role':mood.role,Salary:mood.pay,Results:mood.results}).map(([k,v])=>
          <span key={k}>{k} <b className={v<0?'loss':'gain'}>{v>0?'+':''}{v}</b></span>)}</div>
        {mood.role<0 && <small>{p.bowlStyle && p.role!=='BAT' && p.role!=='WK'?'Wants a longer spell.':'Wants to bat higher up the order.'}</small>}
        {mood.request && <p>Seeking more playing time. A bigger role can change his mind before contract talks.</p>}
      </section>}
      <h3>Specialist ratings</h3>
      <div className="skill-grid">
        {Object.entries({ 'Powerplay hitting': skills.powerplay, 'Vs spin': skills.spin, 'Vs pace': skills.pace, 'Death bowling': skills.death }).map(([label, value]) =>
          <div key={label}><span>{label}</span><strong>{value ? Math.round(value) : '—'}</strong><meter min="0" max="100" value={value} aria-label={label} /></div>)}
      </div>
      <p>Confidence {confidence > 0 ? '+' : ''}{confidence} / 10 · {streak ? `${Math.abs(streak)} ${streak > 0 ? 'strong' : 'quiet'} in a row` : 'No active streak'}{recovery > 0 && !p.injury && ` · Return dip for ${recovery} more appearance(s)`}</p>
      {l.career.scouts.includes(id) ? <p className="scout-note">Scout report · {scoutReport(l, p)}</p> :
        game && !p.retired && l.phase !== 'recap' && <button className="btn btn-line" disabled={l.career.budget < scoutPrice} onClick={() => game.scout(id)}>Scout for {formatCr(scoutPrice)} · {formatCr(l.career.budget)} available</button>}
      {children}
      </>}
      {page === 'Development' && <><PeerGraph l={l} p={p}/><Development p={p} l={l}/></>}
      {page === 'Scouting' && <><p>Scouted OVR {band.low}–{band.high} · {band.confidence} confidence</p><PlayerInsights p={p}/><NationalRecord p={p}/></>}
      {page === 'History' && <>
      <Timeline l={l} p={p}/>
      {injuries.length > 0 && <><h3>Injury history</h3>
        <ul className="plain">{injuries.map((x, i) => <li key={i}>{x.since} · {x.what}, {x.matches} matches{x.kind === 'long' && ' · −2 skill points'}</li>)}</ul></>}
      {p.progress.length > 0 && <>
        <h3>Rating changes <Src kind="sim" /></h3>
        <ul className="rows">{[...p.progress].reverse().map((c) => { const d = c.to - c.from; return <li key={c.season}><span className={`r-rating move ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? `+${d}` : d || '0'}</span><span className="r-name">After {c.season}: {c.from} to {c.to}<small>{c.why}</small></span></li>; })}</ul>
      </>}
      </>}
      {page === 'Stats' && <>
      <h3>Seasons <Src kind="sim" /></h3>
      {p.seasons.length ? (
        <div className="scroll"><table className="stats"><thead><tr><th>Season</th><th>Team</th><th>M</th><th>Runs</th><th>HS</th><th>Avg</th><th>SR</th><th>Wkts</th><th>Econ</th><th>Best</th></tr></thead>
          <tbody>
            {[...p.seasons].reverse().flatMap(clubLines).map((s) => <tr key={s.season+s.teamId}><td>{s.season}</td><td><TeamLink id={s.teamId}>{s.teamId}</TeamLink></td><StatCells s={s} /></tr>)}
            {(p.seasons.length > 1 || p.seasons[0]?.stints) && <tr className="total"><td>Career</td><td /><StatCells s={{ m: sum('m'), runs: sum('runs'), outs: sum('outs'), balls: sum('balls'), wkts: sum('wkts'), conceded: sum('conceded'), bowlBalls: sum('bowlBalls'), hs: Math.max(...p.seasons.map((x) => x.hs)), ...bestOf(p.seasons) }} /></tr>}
          </tbody></table></div>
      ) : <p className="muted">No matches yet.</p>}
      </>}
      {page === 'History' && <>
      <h3>Moves</h3>
      {moves.length ? <ul className="plain">{[...moves].reverse().map((t, i) => <li key={i}><strong>{t.season}</strong> <Mentions>{txText(t)}</Mentions></li>)}</ul> : <p className="muted">No moves yet.</p>}
      </>}
    </DetailPage>
  );
}
function bestOf(ss: SeasonStats[]) { const b = [...ss].sort((x, y) => y.bestW - x.bestW || x.bestR - y.bestR)[0]!; return { bestW: b.bestW, bestR: b.bestR }; }
function StatCells({ s }: { s: Pick<SeasonStats, 'm' | 'runs' | 'outs' | 'balls' | 'wkts' | 'conceded' | 'bowlBalls' | 'hs' | 'bestW' | 'bestR'> }) {
  return <><td>{s.m}</td><td>{s.runs}</td><td>{s.hs}</td><td>{s.outs ? (s.runs / s.outs).toFixed(1) : '-'}</td><td>{rate(s.runs, s.balls, 100)}</td><td>{s.wkts}</td><td>{rate(s.conceded, s.bowlBalls, 6)}</td><td>{s.bestW ? `${s.bestW}/${s.bestR}` : '-'}</td></>;
}

export const stageName = (l: League, f: Pick<Fixture, 'stage' | 'round'>) => (f.stage === 'league' ? `Round ${f.round}` : roundName(l, f.stage));
export const inningsScore = (i: Innings) => `${i.runs}${i.wkts === 10 ? '' : `/${i.wkts}`}`;

export function MatchLine({ l, f, onOpen }: { l: League; f: Fixture; onOpen: (f: Fixture) => void }) {
  const mine = f.home === l.userTeam || f.away === l.userTeam;
  const inn = (id: TeamId) => f.result?.innings.find((i) => i.teamId === id);
  return (
    <li className={mine ? 'fx mine' : 'fx'}>
      <div className="fixture-row">
        <MatchLink id={f.id} className="fx-when" onClick={() => onOpen(f)} aria-label={f.result ? `Scorecard: ${f.home} v ${f.away}, ${f.result.winner} won by ${f.result.margin}` : undefined}>
        {niceDate(f.date)}<small>{stageName(l, f)}</small></MatchLink>
        {[f.home, f.away].map((id, n) => (
          <span key={id} className={f.result?.winner === id ? 'fx-team won' : 'fx-team'}><TeamLink className="club-badge" id={id}><Paddle id={id} size="s" /></TeamLink><span>{inn(id) ? inningsScore(inn(id)!) : n ? 'Away' : 'Home'}<small>{inn(id) ? `(${overs(inn(id)!.balls)})` : ''}</small></span></span>
        ))}
        <MatchLink id={f.id} className="fx-note">{f.result?.winner==='NR'?'Points shared':f.result ? `${f.result.winner} won${f.result.superOver ? ' the super over' : ` by ${f.result.margin.split(',')[0]}`}` : mine ? 'Your match' : ''}</MatchLink>
      </div>
    </li>
  );
}

export function Scorecard({ l, id, year, onClose, onPlayer }: {
  l: League; id: string; year: number; onClose: () => void; onPlayer: (id: string) => void;
}) {
  const f = year === l.season ? l.fixtures.find(x => x.id === id) : undefined;
  const old = l.history.find(h => h.season === year)?.matches?.find(x => x.id === id);
  const m = f?.result;
  const game = f ?? old;
  if (!game) return <DetailPage title="Match unavailable" onClose={onClose}>This match is no longer in the league records.</DetailPage>;
  const title = game.home + ' v ' + game.away + ' · ' + year;
  if (f && !m) {
    const venue = venueFor(l, f);
    return <DetailPage title={title} onClose={onClose}>
      <h3><TeamLink id={f.home}>{teamName(f.home)}</TeamLink> vs <TeamLink id={f.away}>{teamName(f.away)}</TeamLink></h3>
      <p>{stageName(l,f)} · {niceDate(f.date)}</p>
      <p className="ground-report"><strong>{ground(venue).name}</strong> · {ground(venue).profile}</p>
      <p>{forecast(l.seed+'|match|'+id,venue,l.rules).text}</p>
    </DetailPage>;
  }
  const name = (id: string) => l.players[id]?.name ?? id;
  const player = (id: string) => l.players[id] ? <PlayerLink id={id} className="pname" onClick={() => onPlayer(id)}>{name(id)}</PlayerLink> : id;
  const innings = m?.innings ?? old?.card;
  return (
    <DetailPage title={title} onClose={onClose}>
      {f && m ? <>
      <p><strong><Mentions>{m.winner==='NR'?'No result · Points shared':teamName(m.winner)+' won'}</Mentions> <Mentions>{m.winner==='NR'?null:m.superOver ? `in the super over, ${Math.max(...m.superOver.runs)} to ${Math.min(...m.superOver.runs)}` : `by ${m.margin}`}</Mentions>.</strong> {stageName(l, f)}, {niceDate(f.date)}, {ground(venueFor(l,f)).name}. <Mentions>{m.conditions}</Mentions>. Player of the match: {player(m.best)}. <Src kind="sim" /></p>
      <Odds points={m.odds} team={m.innings[0].teamId}/>{m.recap && <p className="scout-note"><Mentions>{m.recap}</Mentions></p>}
      {(m.impact?.length ?? 0) > 0 && <p className="muted">Impact Players: <Mentions>{m.impact!.map((x) => `${x.teamId} brought on ${name(x.in)} for ${name(x.out)}`).join('; ')}</Mentions>.</p>}
      {(m.injuries?.length ?? 0) > 0 && <p className="muted">Injured: <Mentions>{m.injuries!.map((x) => `${name(x.id)} (${x.teamId}), ${x.what}, out for ${x.matches} ${x.matches === 1 ? 'match' : 'matches'}`).join('; ')}</Mentions>.</p>}
      </> : old && <>
        <p><strong><Mentions>{old.score}</Mentions></strong> · {niceDate(old.date)} · <Mentions>{old.winner === 'NR' ? 'No result' : teamName(old.winner) + (old.superOver ? ' won in a Super Over' : ' won by ' + old.margin)}</Mentions></p>
        <p>Player of the match: {player(old.best)}</p>
        <Odds points={old.odds} team={old.first}/>
        {!innings && <p>Only the match summary was saved for this game.</p>}
      </>}
      {innings?.map((i) => (
        <section key={i.teamId} className="inn">
          <h3><TeamLink id={i.teamId} className="club-badge"><Paddle id={i.teamId} size="s" /></TeamLink> {inningsScore(i)} <span className="muted">in {overs(i.balls)} overs</span></h3>
          <p className="muted">{i.phases.map((p, k) => (p.balls ? `${l.rules.match.phases[k]!.name} ${p.runs}/${p.wkts}` : '')).filter(Boolean).join(', ')}. Extras {i.extras}.</p>
          <div className="split">
            <table className="stats card"><thead><tr><th>Batting</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr></thead><tbody>
              {i.bat.map((b) => <tr key={b.id}><td>{player(b.id)}<small><Mentions>{b.how ? (b.by ? `${b.how}, b ${name(b.by)}` : b.how) : 'not out'}</Mentions></small></td><td>{b.r}</td><td>{b.b}</td><td>{b.f}</td><td>{b.s}</td></tr>)}
            </tbody></table>
            <table className="stats card"><thead><tr><th>Bowling</th><th>O</th><th>R</th><th>W</th></tr></thead><tbody>
              {i.bowl.map((b) => <tr key={b.id}><td>{player(b.id)}</td><td>{overs(b.b)}</td><td>{b.r}</td><td>{b.w}</td></tr>)}
            </tbody></table>
          </div>
        </section>
      ))}
    </DetailPage>
  );
}
export const signed = (n: number) => `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(3)}`;

export function PeerGraph({l,p}:{l:League,p:DPlayer}){
 const path=trajectory(l,p)
 if(path.length<2)return <p className="muted">Rating curves appear after two season reviews.</p>
 const x=(i:number)=>36+480*i/(path.length-1),y=(n:number)=>175-1.6*n
 return <figure className="peer-chart"><figcaption><b><PlayerLink id={p.id}>{p.name}</PlayerLink></b> · OVR by age {path[0]?.peer&&<span> / {path[0].peer} · closest career</span>}</figcaption>
 <svg viewBox="0 0 550 206" role="img" aria-label={'Rating history by age, '+path.map(v=>v.age+' years '+v.rating+' OVR').join(', ')}>
 {[0,25,50,75,100].map(n=><g key={n}><path stroke="#dce2ea" d={'M34 '+y(n)+'h490'}/><text x={2} y={y(n)+4}>{n}</text></g>)}
 {path.map((v,i)=>{const prev=path[i-1];return <g key={i}>
 {i%Math.ceil(path.length/14)===0&&<text x={x(i)} y={197} textAnchor="middle">{v.age}</text>}
 {(['rating','comparison'] as const).map(k=>{const n=v[k],last=prev?.[k],color=k==='rating'?'#0968c9':'#bb5d06'
 return n==null?null:<g key={k}>{last!=null&&<line stroke={color} strokeWidth={2.5} x1={x(i-1)} y1={y(last)} x2={x(i)} y2={y(n)}/>}<circle cx={x(i)} cy={y(n)} r={3} fill={color}><title>{k==='rating'?p.name:v.peer} · {v.age} · {n}</title></circle></g>})}</g>})}
 </svg></figure>
}
