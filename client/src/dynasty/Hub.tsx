import { MatchLink, Mentions, PlayerLink, TeamLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import {Jersey} from './Jersey.tsx'
import {FantasyDraft} from './FantasyDraft.tsx'
import { RivalBlock } from './RivalBlock.tsx';
import { TradeBuilder } from './TradeBuilder.tsx';
import { NationalOffice } from './NationalOffice.tsx';
import { Spectator } from './Spectator.tsx';
import { ScoutSearch } from './ScoutSearch.tsx';
import { OrgRanks } from './OrgRanks.tsx';
import { GlobalRanks } from './GlobalRanks.tsx';
import { ClubGreats } from './ClubGreats.tsx';
import { WorldRecords } from './WorldRecords.tsx';
import { DuelReport } from './DuelReport.tsx';
import { changeDetails, resultLabel } from '../../../shared/dynasty/evolution.ts';
import { capFor } from '../../../shared/dynasty/rules.ts';
import { Constitution } from './Constitution.tsx';
import { Accounts } from './Accounts.tsx';
import { MovementLog } from './MovementLog.tsx';
import { Pathways } from './Pathways.tsx';
import { GrowthCurves } from './GrowthCurves.tsx';
import { TrainingPlans } from './TrainingPlans.tsx';
import { Network } from './Network.tsx';
import { Commissioner } from './Commissioner.tsx';
import { ThreeWay } from './ThreeWay.tsx';
import { RecordBook } from './RecordBook.tsx';
import { Frivolities } from './Frivolities.tsx';
import { AuctionClasses } from './AuctionClasses.tsx';
import { Impact } from './Impact.tsx';
import { BidBoard } from './BidBoard.tsx';
import { Reputation } from './Reputation.tsx';
import { Payroll } from './Payroll.tsx';
import { Staff } from './Staff.tsx';
import { Departments } from './Departments.tsx';
import { YouthWatch } from './YouthWatch.tsx';
import { WorldLeagues } from './WorldLeagues.tsx';
import { Preview } from './Preview.tsx';
import { Audit } from './Audit.tsx';
import { direction } from '../../../shared/dynasty/direction.ts';
import { Finder } from './Finder.tsx';
import { Jobs } from './Jobs.tsx';
import { happiness } from '../../../shared/dynasty/morale.ts';
import { OfficeTools } from './OfficeTools.tsx';
import { Reports } from './Reports.tsx';
import { TradeDesk } from './TradeDesk.tsx';
import { Franchises, Transactions, TeamStats } from './LeagueOffice.tsx';
import { Players } from './Players.tsx';
import { finances } from '../../../shared/dynasty/career.ts';
import {Inbox,Management} from './Office.tsx'
import { Trades } from './Trades.tsx';
import { FranchiseHistory } from './FranchiseHistory.tsx';
import { Bracket } from './Bracket.tsx';
import { International } from './International.tsx';
import { News } from './News.tsx';
import { rivalry } from '../../../shared/dynasty/rivalry.ts';
import { Circuit } from './Circuit.tsx';
import { ground, groundRecord } from '../../../shared/dynasty/grounds.ts';
import { bracket, leagueRounds, playoffPlaces, venueFor } from '../../../shared/dynasty/season.ts';
import { Odds, FranchiseReport, Legacy } from './Insights.tsx';
import { Awards, Club, Hall } from './Career.tsx';
import { forecast } from '../../../shared/dynasty/match.ts';
import { useEffect, useState } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { autoPick, battingOrder, isAvailable, lineupProblems, overall, unavailableWhy } from '../../../shared/dynasty/lineup.ts';
import { leaders, lineupFor, nextFixture, nextUserFixture, subsFor, table } from '../../../shared/dynasty/league.ts';
import { needsSummary, squadOf } from '../../../shared/dynasty/owners.ts';
import { nextMegaAfter } from '../../../shared/dynasty/rules.ts';
import type { DPlayer, Fixture, League, RecordKey, TableRow, TradeOffer, Transaction } from '../../../shared/dynasty/types.ts';
import { ROLE_LABEL, type TeamId } from '../../../shared/types.ts';
import { Paddle, TeamFacts } from '../ui.tsx';
import { StrengthBoard, StrengthLine } from '../Strength.tsx';
import { leagueStrengths } from '../../../shared/dynasty/strength.ts';
import type { DynastyGame, DynastyView } from './game.ts';
import { inningsScore, MatchLine, PName, Src, formWord, niceDate, overs, rate, signed, stageName, teamName, txText } from './parts.tsx';

import type { HubTab } from './Shell.tsx';
interface P { game: DynastyGame; view: DynastyView; onPlayer: (id: string) => void; onMatch: (f: Pick<Fixture, 'id'>, year?: number) => void; onTeam: (id: TeamId) => void }

export function Hub({ tab, setTab, onEditing, ...p }: P & { onEditing: (editing: boolean) => void; tab: HubTab; setTab: (t: HubTab) => void }) {
  const l = p.view.league;

  const [target, setTarget] = useState<string | TradeOffer>();
  useEffect(() => { if (target) setTarget(undefined); }, [target]);
  const tradeFor = (id: string | TradeOffer) => { setTarget(id); setTab('trades'); };
  function page() {
    if (!l.fixtures.length && ['table','playoffs','teamStats','fixtures','daily'].includes(tab)) {
      return <p>The {l.season} schedule, standings and playoff bracket open after squads are finalized. <button className="linkish" onClick={() => setTab('home')}>Return to {l.phase}</button></p>;
    }
    switch (tab) {
      case 'fantasy':return <FantasyDraft key={l.id+l.season+l.userTeam} l={l} game={p.game} onPlayer={p.onPlayer} go={setTab}/>
      case 'inbox':return <Inbox l={l} game={p.game} go={setTab}/>
      case 'management':return <Management l={l} game={p.game} go={setTab}/>
      case 'rivalBlock': return <RivalBlock l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'tradeBuilder': return <TradeBuilder l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'nationalOffice': return <NationalOffice l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'spectator': return <Spectator l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'scoutSearch': return <ScoutSearch l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'orgRanks': return <OrgRanks l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'globalRanks': return <GlobalRanks l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'clubGreats': return <ClubGreats l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'worldRecords': return <WorldRecords l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'duelReport': return <DuelReport l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'constitution': return <Constitution l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'accounts': return <Accounts l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'movementLog': return <MovementLog l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'pathways': return <Pathways l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'growthCurves': return <GrowthCurves l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'trainingPlans': return <TrainingPlans l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'network': return <Network l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'home': return <Season {...p} go={setTab}/>;
      case 'worldLeagues': return <WorldLeagues l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'youthWatch': return <YouthWatch l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'departments': return <Departments l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'staff': return <Staff l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'payroll': return <Payroll l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'reputation': return <Reputation l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'bidBoard': return <BidBoard l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'impact': return <Impact l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'auctionClasses': return <AuctionClasses l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'frivolities': return <Frivolities l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'recordBook': return <RecordBook l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'threeWay': return <ThreeWay l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'commissioner': return <Commissioner l={l} game={p.game} onPlayer={p.onPlayer}/>;
      case 'audit': return <Audit l={l} onPlayer={p.onPlayer}/>;
      case 'finder': return <Finder key={l.season+':'+l.revision} l={l} tradeFor={tradeFor} onPlayer={p.onPlayer}/>;
      case 'trades':
      case 'tradeHistory':
      case 'proposals': return <Trades key={tab+nextFixture(l)?.id} {...p}
        target={tab==='tradeHistory'?'history':tab === 'proposals' ? 'inbox' : typeof target === 'string' ? target : undefined}
        initial={typeof target === 'object' ? target : undefined}/>;
      case 'block':
      case 'saved': return <TradeDesk key={tab} page={tab} {...p} tradeFor={tradeFor}/>;
      case 'preview': return <Preview l={l} onTeam={p.onTeam} onPlayer={p.onPlayer}/>;
      case 'plans': return <><p className="muted">Recruitment priorities guide retention, trade prices and close XI decisions. Clubs reassess the playoff race halfway through the season.</p>
        {Object.keys(l.teams).map(id=>{
          const plan=direction(l,id);
          return <section className="office-line" key={id}>
            <div><TeamLink id={id} className="linkish" onClick={()=>p.onTeam(id)}>{teamName(id)}</TeamLink>
              <p>{id===l.userTeam?'You control recruitment and selection.':plan.reason}</p>
              <small>Core age {plan.age?plan.age.toFixed(1):'—'} · {plan.young} under 25 at 65+ OVR · {needsSummary(squadOf(l,id))}</small></div>
            <b>{id===l.userTeam?'You':plan.mode}</b>
          </section>;
        })}</>;
      case 'power': return <News key={tab} rankings l={l} onMatch={p.onMatch} onPlayer={p.onPlayer}/>;
      case 'news': return <News l={l} onMatch={p.onMatch} onPlayer={p.onPlayer}/>;
      case 'club': return <Club game={p.game} l={l} onPlayer={p.onPlayer}/>;
      case 'squad': return l.phase!=='season'&&l.phase!=='playoffs'?<p>Choose the XI once your season starts.</p>:<Squad {...p} onEditing={onEditing}/>;
      case 'fixtures': return <Fixtures {...p}/>;
      case 'gm': return <><Jobs l={l} game={p.game}/><Reports key={tab} page={tab} l={l} onMatch={p.onMatch} onPlayer={p.onPlayer} onTeam={p.onTeam}/></>;
      case 'daily': case 'log': case 'leagueStats': case 'injuries': case 'achievements':
      case 'awards': case 'playerGraph': case 'teamGraph':
        return <Reports key={tab} page={tab} l={l} onMatch={p.onMatch} onPlayer={p.onPlayer} onTeam={p.onTeam}/>;
      case 'franchise': return <><FranchiseHistory l={l} onPlayer={p.onPlayer}/><Legacy l={l} onPlayer={p.onPlayer}/></>;
      case 'hall': return l.history.length ? <Hall l={l} onPlayer={p.onPlayer}/> : <p>Hall of Fame voting opens after your first season. Players earn points for runs, wickets, caps and awards.</p>;
      case 'records': return <History key="records" {...p} initial="Records"/>;
      case 'settings': return <RulesSummary l={l} setChanges={p.game.annualChanges}/>;
      case 'notes': case 'backup': case 'exportStats': case 'auto': case 'events': case 'expansion': case 'preferences':
      case 'manual': case 'shortcuts': case 'saves': case 'cleanup': case 'auction':
        return <OfficeTools onPlayer={p.onPlayer} key={tab} page={tab} view={p.view} game={p.game} go={setTab}/>;
      case 'teamStats': return <TeamStats l={l} onTeam={p.onTeam}/>;
      case 'teams': return <Franchises l={l} onTeam={p.onTeam}/>;
      case 'transactions': return <Transactions l={l} onPlayer={p.onPlayer}/>;
      case 'table': return <Table {...p}/>;
      case 'playoffs': return <Bracket l={l} rows={table(l)} onMatch={p.onMatch}/>;
      case 'stats': return <Stats {...p}/>;
      case 'circuit': return <Circuit l={l} onPlayer={p.onPlayer}/>;
      case 'history': return <History key="league" {...p}/>;
      default: return <Players key={tab} l={l} game={p.game} start={tab} onPlayer={p.onPlayer} tradeFor={tradeFor} editXI={() => setTab('squad')}/>;
    }
  }
  return <div key={tab} className="dyn-page">
    {page()}
  </div>;
}

function Season({ game, view, onPlayer, onMatch, onTeam, go }: P & { go: (tab: HubTab) => void }) {
  const l = view.league, me = l.userTeam;
  const rows = table(l);
  const mine = rows.find((r) => r.teamId === me)!;
  const next = nextFixture(l), nextMine = nextUserFixture(l);
  const played = l.fixtures.filter((f) => f.result);
  const last = played.findLast(f => f.home === me || f.away === me) ?? played.at(-1);
  const conditions = nextMine && forecast(`${l.seed}|match|${nextMine.id}`, venueFor(l, nextMine), l.rules);
  const trends = Object.values(l.players).filter(p => Math.abs(p.profile.streak) >= 3 && !!p.contract)
    .sort((a, b) => Math.abs(b.profile.streak) - Math.abs(a.profile.streak)).slice(0, 3);
  const inPlayoffs = l.phase === 'playoffs';
  const fixture = inPlayoffs ? next : nextMine;
  const derby = fixture && rivalry(l,fixture.home,fixture.away);
  const venue = fixture && venueFor(l, fixture);
  const xi = lineupFor(l, me, nextMine?.date ?? null);
  const recent = [...played].reverse().filter(f=>f.home===me||f.away===me).slice(0, 4);
  const form = played.filter(f => f.home === me || f.away === me).slice(-5);
  const books = finances(l);
  const roster = squadOf(l, me).sort((a, b) => overall(b) - overall(a));
  const prediction=l.previews?.find(s=>s.season===l.season)?.rows.find(r=>r.team===me);
  const requests=roster.filter(p=>happiness(l,p)?.request);
  const link = (id: HubTab, label: string) => <button className="linkish" onClick={() => go(id)}>{label} »</button>;
  return (
    <>
      <div className="gm-record" style={l.rules.format?{borderLeft:'5px solid '+l.rules.format.color,paddingLeft:10}:undefined}>
        <div className="club-heading"><TeamLink id={me} className="club-badge"><Jersey id={me}/></TeamLink><div><h1><TeamLink id={me}>{teamName(me)}</TeamLink></h1><span>{l.season} · {mine.played ? ordinal(mine.rank) + ' in the league' : 'League opener'}</span></div></div>
        <div><small>Record</small><b>{mine.wins}–{mine.losses}</b></div>
        <div><small>Points</small><b>{mine.points}</b></div>
        <div><small>Net run rate</small><b>{signed(mine.nrr)}</b></div>
        <div><small>Last five</small><div className="gm-form">{!form.length ? '—' : form.map(f =>
          <MatchLink id={f.id} key={f.id} onClick={() => onMatch(f)} title={niceDate(f.date) + ' · ' + f.home + ' v ' + f.away}
            className={f.result!.winner==='NR'?'neutral':f.result!.winner === me ? 'win' : 'loss'}>{f.result!.winner==='NR'?'NR':f.result!.winner === me ? 'W' : 'L'}</MatchLink>)}</div></div>
        <div><small>Fan support</small><b>{l.career.fans}%</b></div>
      </div>
      {prediction && !mine.played && <div className="season-forecast"><span>Projected · {prediction.wins.toFixed(1)} wins · {prediction.top.toFixed(1)}% playoffs · {prediction.title.toFixed(1)}% title</span>{link('preview','Season predictions')}</div>}
      {requests.length>0 && <aside className="trade-bar trade-alert"><span>Requesting a trade · {requests.map((p,i)=><span key={p.id}>{i?', ':''}<PlayerLink id={p.id} className="linkish" onClick={()=>onPlayer(p.id)}>{p.name}</PlayerLink></span>)}</span>{!inPlayoffs && link('finder','Find a trade')}</aside>}
      <div className="gm-dash overview-grid">
      <div className="desk-column"><section className="next gm-panel">
        <header><h2>{inPlayoffs ? 'Playoffs' : 'Next Match'}</h2>{link('squad', 'Edit XI')}</header>
        {inPlayoffs && next ? (
          <>
            <p className="next-when">{stageName(l, next)}, {niceDate(next.date)} · {l.rules.venues[venueFor(l,next)]?.name}</p>
            <Versus l={l} f={next} rows={rows} />
            <div className="sim-row">
              <button className="btn btn-main" disabled={view.busy || view.save.state === 'conflict'} onClick={game.watchLive}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 1v14l12-7z" /></svg>Watch live
              </button>
              <button className="btn btn-line play-now" disabled={view.busy} onClick={() => void game.sim('match')}>Play {stageName(l, next)} instantly</button>
            </div>
            {next.home !== me && next.away !== me && <p className="muted">{stillIn(l, me, rows) ? 'You are still in it. Your next match depends on this one.' : 'You are out, but the title is still to be won.'}</p>}
          </>
        ) : nextMine ? (
          <>
            <p className="next-when">{stageName(l, nextMine)} · {niceDate(nextMine.date)} · {l.rules.venues[nextMine.home]?.name}</p>
            <Versus l={l} f={nextMine} rows={rows} />
          </>
        ) : <p className="next-when">Your league matches are done. {l.fixtures.filter((f) => !f.result).length} left to play elsewhere.</p>}
        {!inPlayoffs && (
          <div className="sim-row">
            {nextMine && <button className="btn btn-main" disabled={view.busy || view.save.state === 'conflict'} onClick={game.watchLive}>Watch live</button>}
            {nextMine && <button className="btn btn-line" disabled={view.busy} onClick={() => void game.sim('match')}>Sim next match</button>}
            {nextMine && <button className="btn btn-line" disabled={view.busy} onClick={() => void game.sim('week')}>Sim week</button>}
            {!nextMine && !view.busy ? <button className="btn btn-main" onClick={() => void game.sim('playoffs')}>Finish the league stage</button> : view.busy ? <button className="btn btn-line" onClick={game.stopSim}>Stop</button> : <button className="btn btn-line" onClick={() => void game.sim('playoffs')}>Sim to playoffs</button>}
          </div>
        )}
        <details className="match-extra"><summary>Match preview & toss</summary>{derby && derby.rating>0 && <p className="scout-note">
          <strong>Rivalry {derby.rating}/100</strong> · {derby.reasons.join(' · ')} · Head to head <Mentions>{fixture?.home}</Mentions> {derby.wins}–{derby.losses} <Mentions>{fixture?.away}</Mentions>
        </p>}
        {venue && <div className="ground-report">
          <strong>{ground(venue).name}</strong> · {ground(venue).profile}
          <small>{groundRecord(l,venue)}</small>
        </div>}
        {conditions && <div className="match-plan">
          <span>{conditions.text}<small>{l.teams[me]!.lineup ? 'Your saved batting order' : 'Auto XI adapts to the opposition and pitch'}</small></span>
          <label className="field">If we win the toss
            <select disabled={view.busy} value={l.career.toss} onChange={e => game.toss(e.target.value as League['career']['toss'])}>
              <option value="auto">Captain decides</option><option value="bat">Bat first</option><option value="field">Field first</option>
            </select>
          </label>
        </div>}
        </details>{xi.problems.length > 0 && <p className="dock-hint" role="alert">{xi.problems.join(' ')} Fix it under Squad and XI.</p>}
        {(() => { const hurt = squadOf(l, me).filter((p) => p.injury); return hurt.length > 0 && <p className="muted">Injured: {hurt.map((p, k) => <span key={p.id}>{k ? ', ' : ''}<PName p={p} onOpen={onPlayer} /> ({p.injury!.what}, misses {p.injury!.left} more)</span>)}.</p>; })()}
      </section>
<section className="gm-panel office-results">
        <header><h2>{recent.length ? 'Recent Games' : 'Upcoming Games'}</h2>{link('fixtures','Schedule')}</header>
        {recent.length ? <ul className="fxs">{recent.map(f=><MatchLine key={f.id} l={l} f={f} onOpen={onMatch}/>)}</ul>:
        <table className="stats next-games"><thead><tr><th>Date</th><th>Opponent</th><th>Ground</th></tr></thead>
        <tbody>{l.fixtures.filter(f=>!f.result&&f!==nextMine&&(f.home===me||f.away===me)).slice(0,5).map(f=>{
          const opp=f.home===me?f.away:f.home
          return <tr key={f.id}><td><MatchLink id={f.id}>{niceDate(f.date)}</MatchLink></td><td>{f.home===me?'vs':'at'} <TeamLink id={opp} className="linkish" onClick={()=>onTeam(opp)}>{opp}</TeamLink></td><td>{l.rules.venues[venueFor(l,f)]?.name??f.home}</td></tr>
        })}</tbody></table>}
      </section>
</div>
<div className="desk-column"><section className="gm-panel gm-standings">
        <header><h2>Standings</h2>{link('table', 'Full Table')}</header>
        <div className="gm-scroll"><MiniTable l={l} rows={rows} me={me} cut={playoffPlaces(l)} onTeam={onTeam}/></div>
        <p className="muted">Top {playoffPlaces(l)} advance · {leagueRounds(l.fixtures)} matches per team</p>
      </section>
<section className="gm-panel office-leaders">
        <header><h2>{mine.played ? 'Team Leaders' : 'Top Players'}</h2>{link(mine.played ? 'stats' : 'squad', mine.played ? 'League leaders' : 'Squad')}</header>
        <div className="gm-leaders">{(['runs','wkts'] as const).map(key => <div key={key}>
          <h3>{mine.played ? key === 'runs' ? 'Runs' : 'Wickets' : key === 'runs' ? 'Batting' : 'Bowling'}</h3>
          {mine.played ? leaders(l,l.season,key,me).slice(0,3).map(({p,s}) =>
            <div key={p.id}><PName p={p} onOpen={onPlayer}/><b>{s[key]}</b></div>) :
            [...roster].sort((a,b) => key === 'runs' ? b.bat - a.bat : b.bowl - a.bowl).slice(0,3).map(p =>
              <div key={p.id}><PName p={p} onOpen={onPlayer}/><b>{Math.round(key === 'runs' ? p.bat : p.bowl)}</b></div>)}
        </div>)}</div>
      </section>
<section className="gm-panel office-news">
        <header><h2>League News</h2>{link('news', 'All stories')}</header>
        {last?.result && <><MatchLink id={last.id} className="linkish" onClick={() => onMatch(last)}>{last.home} v {last.away} · {niceDate(last.date)}</MatchLink>
          <p>{last.result.recap ? <Mentions>{last.result.recap}</Mentions> : <>Player of the match · <PName p={l.players[last.result.best]!} onOpen={onPlayer}/></>}</p></>}
        {!last && <p>The {l.season} season opens with <Mentions>{next?.home}</Mentions> against <Mentions>{next?.away}</Mentions>. {playoffPlaces(l)} teams will reach the playoffs.</p>}
        <ul className="plain">{trends.map(p => <li key={p.id}><PName p={p} onOpen={onPlayer}/> {p.profile.streak > 0 ? 'shines' : 'struggles'} for <TeamLink id={p.contract!.teamId}>{p.contract!.teamId}</TeamLink> in {Math.abs(p.profile.streak)} straight games</li>)}</ul>
      </section></div>
<div className="desk-column"><Inbox brief l={l} game={game} go={go}/>
<section className="gm-panel office-squad xi-table">
        <header><h2>{xi.ids.length ? 'Projected XI' : 'Squad report'}</h2>{link('roster','Roster')}</header>
        <table className="stats"><thead><tr><th>#</th><th>Player</th><th>Role</th><th>Ovr</th><th>Form</th></tr></thead>
          <tbody>{(xi.ids.length ? xi.ids.map(id => l.players[id]!) : roster.slice(0,11)).map((p,i) => <tr key={p.id}><td>{i+1}</td>
            <td><PName p={p} onOpen={onPlayer}/></td><td>{p.role}</td><td>{overall(p)}</td>
            <td className={p.form >= 1 ? 'trade-ready' : p.form <= -1 ? 'trade-error' : ''}>{formWord(p.form)}</td>
          </tr>)}</tbody></table>
      </section><section className="gm-panel office-finance">
        <header><h2>Front Office</h2>{link('club','Finances')}</header>
        <dl className="kv">
          <div><dt>Franchise purse</dt><dd>{formatCr(l.teams[me]!.purse)}</dd></div>
          <div><dt>Club budget</dt><dd>{formatCr(l.career.budget)}</dd></div>
          <div><dt>Season profit</dt><dd>{formatCr(books.profit)}</dd></div>
          <div><dt>Academy</dt><dd>Level {l.career.academy}</dd></div>
          <div><dt>Squad</dt><dd>{roster.length} players · {roster.filter(p=>p.overseas).length} overseas</dd></div>
        </dl>
      </section>
<details className="gm-panel office-moves"><summary>Recent moves</summary>
        <header><h2>Recent moves</h2>{link('transactions','Transactions')}</header>
        <ul>{l.transactions.slice(-4).reverse().map((t,i) =>
          <li key={i}><PName p={l.players[t.playerId]!} onOpen={onPlayer}/> <small><Mentions>{txText(t)}</Mentions></small></li>)}</ul>
      </details></div>
      </div>
      {inPlayoffs && <Bracket l={l} rows={rows} onMatch={onMatch}/>}
      {l.notes.length > 0 && played.length === 0 && <section><h2>Late signings</h2><ul className="notes">{l.notes.map((n, i) => <li key={i}><TeamLink id={n.teamId} className="club-badge"><Paddle id={n.teamId} size="s" /></TeamLink><span>{n.text}</span></li>)}</ul></section>}
    </>
  );
}
/** Qualified, and not yet beaten in a match that ends your run. */
function stillIn(l: League, id: TeamId, rows: TableRow[]): boolean {
  const second = new Set(bracket(l.rules, playoffPlaces(l)).flatMap((p) => [p.home, p.away]).filter((x) => x.startsWith('loser:')).map((x) => x.slice(6)));
  return rows.findIndex((r) => r.teamId === id) < playoffPlaces(l) && !l.fixtures.some((f) => f.stage !== 'league' && f.result && (f.home === id || f.away === id) && f.result.winner !== id && !second.has(f.stage));
}
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
function Versus({ l, f, rows }: { l: League; f: Fixture; rows: TableRow[] }) {
  const side = (id: TeamId) => { const r = rows.find((x) => x.teamId === id)!; return <div className={id === l.userTeam ? 'vs-side mine' : 'vs-side'}><TeamLink id={id} className="club-badge"><Jersey id={id}/></TeamLink><span><TeamLink id={id}>{teamName(id)}</TeamLink><small>{r.wins}–{r.losses}</small></span></div>; };
  return <div className="vs">{side(f.home)}<span className="vs-v">v</span>{side(f.away)}</div>;
}
function MiniTable({ l, rows, me, cut, onTeam }: { l: League; rows: TableRow[]; me: TeamId; cut: number; onTeam: (id: TeamId) => void }) {
  const { strengths } = leagueStrengths(l);
  return (
    <table className="stats ladder"><thead><tr><th>Team</th><th title="Team overall: average rating of the best lawful XI">Ovr</th><th>P</th><th>W</th><th>L</th><th>Pts</th><th>NRR</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.teamId} className={`${r.teamId === me ? 'mine' : ''}${r.rank === cut ? ' cut' : ''}`}><td><TeamLink id={r.teamId} className="linkish ladder-team" aria-label={`${teamName(r.teamId)} team page`} onClick={() => onTeam(r.teamId)}><span className="rk">{r.rank}</span><Paddle id={r.teamId} size="s" /><span className="gm-full-team">{teamName(r.teamId)}</span></TeamLink></td><td>{strengths[r.teamId]!.overall.toFixed(1)}</td><td>{r.played}</td><td>{r.wins}</td><td>{r.losses}</td><td><strong>{r.points}</strong></td><td>{signed(r.nrr)}</td></tr>)}</tbody></table>
  );
}

function Squad({ game, view, onPlayer, onEditing }: P & { onEditing: (editing: boolean) => void }) {
  const st = leagueStrengths(view.league);
  const l = view.league, squad = squadOf(l, l.userTeam), r = l.rules;
  const next = nextUserFixture(l), date = next?.date ?? null;
  const locked = l.phase !== 'season' && l.phase !== 'playoffs';
  const current = lineupFor(l, l.userTeam, date).ids;
  const own = l.teams[l.userTeam]!.lineup !== null;
  const [draft, setDraft] = usePageState<string[] | null>('Squad.draft.' + l.season + l.userTeam, null);
  const editing = draft !== null;
  useEffect(() => {
    onEditing(editing);
    return () => onEditing(false);
  }, [editing, onEditing]);
  const ids = draft ?? current;
  const by = new Map(squad.map((p) => [p.id, p]));
  const problems = draft ? lineupProblems(draft, squad, r, date) : lineupFor(l, l.userTeam, date).problems;
  const xi = ids.map((id) => by.get(id)).filter((p): p is DPlayer => !!p);
  const ownSubs = l.teams[l.userTeam]!.subs;
  const subs = (ownSubs ?? subsFor(l, l.userTeam, ids, date)).filter((id) => !ids.includes(id) && by.has(id));
  const setSubs = (n: string[] | null) => game.subs(n);
  const bench = squad.filter((p) => !ids.includes(p.id) && !subs.includes(p.id)).sort((a, b) => overall(b) - overall(a));
  const move = (i: number, d: number) => { const n = [...ids]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; setDraft(n); };
  const os = xi.filter((p) => p.overseas).length, bowl = xi.filter((p) => p.role === 'AR' || p.role === 'PACE' || p.role === 'SPIN').length;
  const Info = ({ p }: { p: DPlayer }) => <><span className="r-rating">{overall(p)}</span><span className="r-name"><PName p={p} onOpen={onPlayer} /><small>{ROLE_LABEL[p.role]}, {p.age}, {formWord(p.form).toLowerCase()} form{p.injury ? `, injured: ${p.injury.what}, misses ${p.injury.left} more` : unavailableWhy(p, date) ? `, out until after ${niceDate(p.availableAfter!)}` : ''}</small></span></>;
  return (
    <>
      <TeamFacts state={{ purse: l.teams[l.userTeam]!.purse, squadCount: squad.length, overseasCount: squad.filter((p) => p.overseas).length }} limits={{ maxSquad: r.squad.max, maxOverseas: r.squad.maxOverseas }} />
      <StrengthLine s={st.strengths[l.userTeam]!} rank={st.ranks[l.userTeam]!} of={Object.keys(st.strengths).length} />
      <div className="pre">
        <section>
          <h2>{draft ? 'Editing your XI' : own ? 'Your XI' : 'Auto-picked XI'}</h2>
          <ul className="checks" aria-label="XI rules">
            <Check ok={xi.length === 11}>{xi.length} of 11</Check><Check ok={os <= r.lineup.maxOverseas}>{os} of {r.lineup.maxOverseas} overseas</Check>
            <Check ok={xi.some((p) => p.role === 'WK')}>Keeper</Check><Check ok={bowl >= r.lineup.minBowlingOptions}>{bowl} bowling options</Check>
          </ul>
          {problems.length > 0 && <p className="dock-hint" role="alert">{problems.join(' ')}</p>}
          {!locked && <div className="row xi-actions">
            {draft && <button className="btn btn-main" disabled={problems.length > 0} onClick={() => { if (game.lineup(draft)) setDraft(null); }}>Save XI</button>}
            {draft && <button className="btn btn-line" onClick={() => setDraft(null)}>Undo changes</button>}
            {(own || draft) && <button className="btn btn-line" onClick={() => { const a = autoPick(squad, r, date); if (a) { setDraft(null); game.lineup(null); } }}>Auto pick every match</button>}
            {!draft && !own && <span className="muted">Picks the strongest lawful side before each match. Change anything below to take over.</span>}
          </div>}
          <ol className="rows xi">
            {xi.map((p, i) => (
              <li key={p.id}><span className="rank">{i + 1}</span><Info p={p} />
                {!locked && <span className="xi-btns"><button aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>▲</button><button aria-label={`Move ${p.name} down`} disabled={i === xi.length - 1} onClick={() => move(i, 1)}>▼</button><button className="wide" aria-label={`Drop ${p.name}`} onClick={() => setDraft(ids.filter((x) => x !== p.id))}>Drop</button></span>}</li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Impact Player substitutes <span className="count">{subs.length} of {r.lineup.subs}</span></h2>
          <p className="muted">{ownSubs ? 'Your substitutes.' : 'Picked automatically before each match.'} At the innings break each side can bring one of them on for a player in the XI: a bowler when it bowls second, a batter when it chases. Never more than {r.lineup.maxOverseas} overseas on the field.</p>
          <ol className="rows">{subs.map((id, i) => { const p = by.get(id)!; return (
            <li key={id}><span className="rank">{i + 1}</span><Info p={p} />{!locked && <span className="xi-btns"><button aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => { const n = [...subs]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; setSubs(n); }}>▲</button><button className="wide" aria-label={`Remove ${p.name} from the substitutes`} onClick={() => setSubs(subs.filter((x) => x !== id))}>Remove</button></span>}</li>
          ); })}{!subs.length && <li className="muted">No substitutes named.</li>}</ol>
          {!locked && ownSubs && <div className="row xi-actions"><button className="btn btn-line" onClick={() => setSubs(null)}>Pick substitutes automatically</button></div>}
        </section>
        <section>
          <h2>Bench <span className="count">{bench.length}</span></h2>
          <p className="muted">{needsSummary(squad)}.</p>
          <ul className="rows">{bench.map((p) => (
            <li key={p.id}><Info p={p} />{!locked && <span className="xi-btns"><button className="wide" aria-label={`Pick ${p.name}`} disabled={ids.length >= 11 || !isAvailable(p, date)} onClick={() => { const n = [...ids, p.id]; setDraft(n.length === 11 && !own ? battingOrder(n.map((x) => by.get(x)!)) : n); }}>Pick</button><button className="wide" aria-label={`Name ${p.name} as a substitute`} disabled={subs.length >= r.lineup.subs || !isAvailable(p, date) || draft !== null} onClick={() => setSubs([...subs, p.id])}>Sub</button></span>}</li>
          ))}</ul>
          {!locked && ids.length >= 11 && <p className="muted">Drop someone first to bring a player in.</p>}
        </section>
      </div>
      <section><h2>Deals</h2><div className="scroll"><table className="stats card"><thead><tr><th>Player</th><th>Salary</th><th>Until</th><th>Via</th></tr></thead><tbody>
        {[...squad].sort((a, b) => b.contract!.salary - a.contract!.salary).map((p) => <tr key={p.id}><td><PName p={p} onOpen={onPlayer} /></td><td>{formatCr(p.contract!.salary)}</td><td>{p.contract!.until}</td><td>{{ opening: 'Retained 2027', auction: 'Auction', retained: 'Retained', draft: 'Draft', signing: 'Base price', 'free-agent': 'Free agent', transfer: 'Transfer', renewal: 'Renewal' }[p.contract!.via]}</td></tr>)}
      </tbody></table></div></section>
    </>
  );
}
const Check = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <li className={ok ? 'ok' : 'no'}><span aria-hidden="true">{ok ? '✓' : '✕'}</span> {children}<span className="sr">{ok ? ', fine' : ', not met'}</span></li>;

function Fixtures({ view, onMatch, onTeam }: P) {
  const l = view.league;
  const [team,setTeam] = usePageState('Hub.team', l.userTeam);
  const [scope,setScope] = usePageState('Hub.scope', 'All matches');
  const [round,setRound] = usePageState('Hub.round', '');
  const matches = l.fixtures.filter(f => (!team || f.home === team || f.away === team) &&
    (scope === 'All matches' || (scope === 'Results' ? !!f.result : !f.result)) &&
    (!round || round === stageName(l,f)));
  const next = matches.find(f => !f.result);
  return <>
    <div className="gm-tabs">{['All matches','Upcoming','Results'].map(label =>
      <button key={label} aria-pressed={scope === label} onClick={() => setScope(label)}>{label}</button>)}
    </div>
    <div className="gm-filters">
      <select aria-label="Franchise" value={team} onChange={e => setTeam(e.target.value)}>
        <option value="">All franchises</option>
        {Object.keys(l.teams).sort().map(id => <option key={id} value={id}>{teamName(id)}</option>)}
      </select>
      <select aria-label="Round" value={round} onChange={e => setRound(e.target.value)}>
        <option value="">All rounds</option>
        {[...new Set(l.fixtures.map(f => stageName(l,f)))].map(label => <option key={label}>{label}</option>)}
      </select>
      <span className="muted">{leagueRounds(l.fixtures)} league matches per team · {playoffPlaces(l)} playoff spots</span>
    </div>
    <div className="gm-data gm-scroll season-log" key={team+scope+round}>
      <table className="stats"><thead><tr>
        <th>Date</th><th>Round</th><th>Home</th><th>Score</th><th>Away</th><th>Score</th><th>Result / conditions</th><th>Ground</th>
      </tr></thead><tbody>
      {matches.map(f => {
        const venue = venueFor(l,f);
        const score = (id: string) => {
          const inn = f.result?.innings.find(i => i.teamId === id);
          return inn ? <>{inningsScore(inn)} <small>({overs(inn.balls)})</small></> : '—';
        };
        const side = (id: string) => <TeamLink id={id} className="linkish" onClick={() => onTeam(id)}>{teamName(id)}</TeamLink>;
        const m = f.result;
        return <tr key={f.id} className={next === f ? 'mine' : ''}>
          <td><MatchLink id={f.id}>{niceDate(f.date)}</MatchLink></td><td>{stageName(l,f)}</td>
          <td>{side(f.home)}</td><td><MatchLink id={f.id}>{score(f.home)}</MatchLink></td><td>{side(f.away)}</td><td><MatchLink id={f.id}>{score(f.away)}</MatchLink></td>
          <td>{m ? <MatchLink id={f.id} className="linkish" onClick={() => onMatch(f)}>
            {team && <b className={m.winner === team ? 'trade-ready' : 'trade-error'}>{m.winner === team ? 'W' : 'L'} · </b>}
            {m.winner} {m.superOver ? 'won in a Super Over' : 'by ' + m.margin.split(',')[0]}
          </MatchLink> : <MatchLink id={f.id} className="linkish" onClick={() => onMatch(f)}>{forecast(`${l.seed}|match|${f.id}`,venue,l.rules).text}</MatchLink>}</td>
          <td>{ground(venue).name}</td>
        </tr>;
      })}</tbody></table>
    </div>
    {!matches.length && <p className="muted">No matches for these filters.</p>}
  </>;
}

function Table({ view, onTeam, onMatch }: P) {
  const l = view.league, rows = table(l);
  return (
    <section>
      <h2>{l.season} table <Src kind="sim" /></h2>
      {!!l.rules.format?.upper.length&&<p>Top division · places 1–{l.rules.format.upper.length}. At season end <Mentions>{rows[l.rules.format.upper.length-1]?.teamId}</Mentions> and <Mentions>{rows[l.rules.format.upper.length]?.teamId}</Mentions> would switch divisions on current standings.</p>}
      <div className="gm-scroll"><MiniTable l={l} rows={rows} me={l.userTeam} cut={playoffPlaces(l)} onTeam={onTeam} /></div>
      <Odds l={l}/>
      <Bracket l={l} rows={rows} onMatch={onMatch}/>
      <p className="muted">{playoffPlaces(l)===8?'Top eight qualify for single-elimination quarterfinals.':playoffPlaces(l) === 6 ? 'Top six qualify. Seeds 1 and 2 host the semifinals after byes. Seeds 3 and 4 host 6 and 5.' : 'The top four reach the playoffs. First and second get two chances at the final.'} Level teams are split by wins, {l.rules.season.tieBreakers.indexOf('headToHead')<l.rules.season.tieBreakers.indexOf('netRunRate')?'head-to-head results, then net run rate':'net run rate, then head-to-head results'}. {l.rules.bonusPoint && 'A win by 50+ runs or with 24+ balls left earns a bonus point, excluding rain-adjusted matches and Super Overs.'} A side bowled out is charged its full {l.rules.season.maxOvers} overs in net run rate.</p>
      <div className="scroll"><table className="stats card"><thead><tr><th>Team</th><th>Scored</th><th>In overs</th><th>Conceded</th><th>In overs</th></tr></thead><tbody>{rows.map((r) => <tr key={r.teamId}><td><TeamLink id={r.teamId}>{r.teamId}</TeamLink></td><td>{r.runsFor}</td><td>{overs(r.ballsFor)}</td><td>{r.runsAgainst}</td><td>{overs(r.ballsAgainst)}</td></tr>)}</tbody></table></div>
      <h2>Team overalls <Src kind="sim" /></h2>
      <StrengthBoard st={leagueStrengths(l)} me={l.userTeam} onTeam={onTeam} />
      <p className="muted">Overall is the average rating of each squad's best lawful XI ({l.rules.lineup.maxOverseas} overseas at most, a keeper, five bowling options). Batting is the XI's top seven batters, bowling its top five bowlers, depth the best five players outside it. Pick a team to see its page.</p>
    </section>
  );
}

function Stats({ view, onPlayer }: Pick<P, 'view' | 'onPlayer'>) {
  const l = view.league;
  const seasons = [...new Set([...l.history.map((h) => h.season), ...(l.fixtures.some((f) => f.result) ? [l.season] : [])])].sort((a, b) => b - a);
  const [season, setSeason] = usePageState('Hub.season', seasons[0] ?? l.season);
  const [mine, setMine] = usePageState('Hub.mine', false);
  const pick = (k: 'runs' | 'wkts') => leaders(l, season, k, mine ? l.userTeam : undefined).slice(0, 15);
  if (!seasons.length) return <p className="muted">Player stats appear after the first match.</p>;
  return (
    <>
      <div className="filters"><label className="field"><span>Season</span><select value={season} onChange={(e) => setSeason(Number(e.target.value))}>{seasons.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /><span>My players only</span></label></div>
      <Awards l={l} year={season} onPlayer={onPlayer} />
      <FranchiseReport l={l} year={season} onPlayer={onPlayer}/>
      <div className="pre">
        <section><h2>Most runs</h2><table className="stats card"><thead><tr><th>Player</th><th>M</th><th>Runs</th><th>HS</th><th>SR</th></tr></thead><tbody>{pick('runs').map(({ p, s }) => <tr key={p.id} className={s.teamId === l.userTeam ? 'mine' : ''}><td><PName p={p} onOpen={onPlayer} /><small><TeamLink id={s.teamId}>{s.teamId}</TeamLink></small></td><td>{s.m}</td><td><strong>{s.runs}</strong></td><td>{s.hs}</td><td>{rate(s.runs, s.balls, 100)}</td></tr>)}</tbody></table></section>
        <section><h2>Most wickets</h2><table className="stats card"><thead><tr><th>Player</th><th>M</th><th>Wkts</th><th>Best</th><th>Econ</th></tr></thead><tbody>{pick('wkts').map(({ p, s }) => <tr key={p.id} className={s.teamId === l.userTeam ? 'mine' : ''}><td><PName p={p} onOpen={onPlayer} /><small><TeamLink id={s.teamId}>{s.teamId}</TeamLink></small></td><td>{s.m}</td><td><strong>{s.wkts}</strong></td><td>{s.bestW}/{s.bestR}</td><td>{rate(s.conceded, s.bowlBalls, 6)}</td></tr>)}</tbody></table></section>
      </div>
    </>
  );
}

const RECORDS: [RecordKey, string][] = [['teamTotal', 'Highest total'], ['lowTotal', 'Lowest all-out total'], ['innings', 'Highest score'], ['bowling', 'Best bowling'], ['seasonRuns', 'Most runs in a season'], ['seasonWickets', 'Most wickets in a season']];
export function History({ view, onPlayer, initial = 'Seasons' }: Pick<P, 'view' | 'onPlayer'> & { initial?: string }) {
  const l = view.league;
  const [page,setPage] = usePageState('Hub.page', initial);
  const seasons = [...new Set(l.transactions.map((t) => t.season))].sort((a, b) => b - a);
  const [season, setSeason] = usePageState('Hub.season', l.season);
  const [team, setTeam] = usePageState<TeamId>('Hub.team', l.userTeam);
  const moves = l.transactions.filter((t) => t.season === season && t.teamId === team);
  const order: Transaction['type'][] = ['retained', 'renewed', 'transferred', 'drafted', 'bought', 'signed', 'released', 'expired', 'retired', 'opening'];
  const titles = Object.keys(l.teams).map((id) => [id, l.history.filter((h) => h.champion === id).length] as const).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const megaText = `Next mega auction: ${nextMegaAfter(l.rules, l.season)}`;
  return (
    <>
      <div className="gm-tabs">{['Seasons','Franchises','Records','Moves','House rules'].map(name =>
        <button key={name} aria-pressed={page === name} onClick={() => setPage(name)}>{name}</button>)}</div>
      {page === 'Seasons' && <>
      <section>
        <h2>Season timeline <Src kind="sim" /></h2>
        <ol className="timeline">
          {[...l.history].reverse().map((h) => (
            <li key={h.season}><strong className="big">{h.season}</strong><span><TeamLink id={h.champion} className="club-badge"><Paddle id={h.champion} size="s" /></TeamLink> <TeamLink id={h.champion}>{teamName(h.champion)}</TeamLink> beat <TeamLink id={h.runnerUp}>{h.runnerUp}</TeamLink> {h.matches?.find(m=>m.stage==='F') ? <MatchLink id={h.matches.find(m=>m.stage==='F')!.id} year={h.season}>in the final</MatchLink> : 'in the final'}<small>You (<Mentions>{h.user.team??l.userTeam}</Mentions>) · {h.user.note.toLowerCase()}, {ordinal(h.user.rank)} in the league. {h.topBat && <>Runs: <PlayerLink id={h.topBat.playerId}>{l.players[h.topBat.playerId]!.name}</PlayerLink> {h.topBat.value}. </>}{h.topBowl && <>Wickets: <PlayerLink id={h.topBowl.playerId}>{l.players[h.topBowl.playerId]!.name}</PlayerLink> {h.topBowl.value}.</>}{h.board && ` Net result ${formatCr(h.board.profit)} · Fan support ${h.board.fans}/100`}</small></span></li>
          ))}
          {l.phase !== 'recap' && <li><strong className="big">{l.season}</strong><span>In progress<small>{megaText}</small></span></li>}
        </ol>
        {titles.length > 0 && <p>Titles: <Mentions>{titles.map(([id, n]) => `${id} ${n}`).join(', ')}</Mentions></p>}
      </section>

      {l.phase === 'recap' && <details className="adv"><summary>Season leaderboards and awards</summary><Stats view={view} onPlayer={onPlayer} /></details>}
      {!!l.history.length && <International l={l} onPlayer={onPlayer}/>}
      <Hall l={l} onPlayer={onPlayer} />
      </>}
      {page === 'Franchises' && <><FranchiseHistory l={l} onPlayer={onPlayer}/><Legacy l={l} onPlayer={onPlayer}/></>}
      {page === 'Records' && <section><h2>Records</h2>
        <dl className="kv">{RECORDS.map(([k, label]) => { const r = l.records[k]; return <div key={k}><dt>{label}</dt><dd>{r ? <>{r.playerId ? <PName p={l.players[r.playerId]!} onOpen={onPlayer} /> : <TeamLink id={r.teamId}/>} <Mentions>{r.text}</Mentions>, {r.season}</> : 'Not set yet'}</dd></div>; })}</dl>
      </section>}
      {page === 'Moves' && <section><h2>Moves</h2>
        <div className="filters">
          <label className="field"><span>Season</span><select value={season} onChange={(e) => setSeason(Number(e.target.value))}>{seasons.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field"><span>Team</span><select value={team} onChange={(e) => setTeam(e.target.value)}>{Object.keys(l.teams).map((id) => <option key={id}>{id}</option>)}</select></label>
        </div>
        <ul className="rows">{[...moves].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || (b.amount ?? 0) - (a.amount ?? 0)).map((t, i) => <li key={i}><span className="r-name"><PName p={l.players[t.playerId]!} onOpen={onPlayer} /><small><Mentions>{txText(t)}</Mentions></small></span></li>)}{!moves.length && <li className="muted">No moves for <TeamLink id={team}>{team}</TeamLink> in {season}.</li>}</ul>
      </section>}
      {page === 'House rules' && <section><h2>House rules</h2><RulesSummary l={l} /></section>}
    </>
  );
}

export function RulesSummary({ l, setChanges }: { l: Pick<League, 'rules' | 'seed' | 'season'>; setChanges?: (enabled:boolean)=>void }) {
  const r = l.rules;
  return (
    <>
      <p className="muted">These rules apply to your simulation.</p>
      {r.ipl && !r.format && <section className="gm-panel">
        {setChanges && <label className="check"><input type="checkbox" checked={!r.fixedRules}
          onChange={e=>setChanges(e.target.checked)}/> Allow future rule changes</label>}
        <p>From 2029, each offseason has a 40% chance of a vote. Vote on the season review page or let your club decide. A tie keeps the current rules.</p>
        {!!r.amendments?.length && <><h3>Rule history</h3>
          {[...r.amendments].reverse().map(c=><p key={c.season}><strong>{c.season} · {resultLabel(c)}</strong> · {changeDetails(c)}</p>)}</>}
      </section>}
      <dl className="kv">
        <div><dt>Squad</dt><dd>{r.squad.min} to {r.squad.max} players, {r.squad.maxOverseas} overseas at most</dd></div>
        <div><dt>Mega auctions</dt><dd>{r.auctionCycle.firstMegaSeason}, then every {r.auctionCycle.megaEverySeasons} seasons</dd></div>
        <div><dt>Overseas starters</dt><dd>{r.format?.kind==='history'?'Four starters':'Four in 2027, five in 2028, six from 2029'}</dd></div>
        <div><dt>Retention</dt><dd>{r.ipl && !r.format ? 'Six through 2028 (up to five capped and two uncapped), then eight total slots in any capped or uncapped mix, including RTMs' : <>Up to {r.retention.maxPlayers}{r.ipl ? ' including RTMs · five capped and two uncapped maximum' : r.retention.maxPlayers ? `: ${r.retention.costsLakh.slice(0, r.retention.maxPlayers).map((c) => formatCr(c)).join(', ')}` : ''}</>}</dd></div>
        <div><dt>Expansion</dt><dd>{r.expansion.waves.length ? r.expansion.waves.map((w) => `${w.teams.map(teamName).join(' and ')} (from ${w.season})`).join(', ') : 'Off'}</dd></div>
        <div><dt>Right to match</dt><dd>{r.retention.rightToMatch ? 'Each unused retention grants one card for a released player at the mega auction.' : 'Off'}</dd></div>
        <div><dt>Trade deadline</dt><dd>{r.earlyDeadline?'Before either team’s final two league games':'Before either team finishes its league schedule'}</dd></div>
        <div><dt>Win bonus</dt><dd>{r.bonusPoint?'One point for winning by 50+ runs or with 24+ balls left in a full match':'Off'}</dd></div>
        <div><dt>Tiebreak after wins</dt><dd>{r.season.tieBreakers.indexOf('headToHead')<r.season.tieBreakers.indexOf('netRunRate')?'Head-to-head':'Net run rate'}</dd></div>
        <div><dt>Powerplay</dt><dd>{r.match.phases[0]!.toOver} overs</dd></div>
        <div><dt>Impact Player</dt><dd>{r.lineup.subs?'XI plus up to '+r.lineup.subs+' substitutes with one swap per side':'No impact substitutions'}</dd></div>
        <div><dt>Injuries</dt><dd>Short ones miss {r.injuries.short[0]} to {r.injuries.short[1]} matches, long ones {r.injuries.long[0]} to {r.injuries.long[1]}. All heal by the next season.</dd></div>
        <div><dt>Purse</dt><dd>{formatCr(capFor(r,Math.max(l.season,r.format?.start??2028)))} in {Math.max(l.season,r.format?.start??2028)} · {formatCr(r.purse.growthPerSeasonLakh)} annual growth</dd></div>
        <div><dt>Auction deals</dt><dd>Mega: {r.contracts.mega.seasons} seasons, or {r.contracts.mega.cheapSeasons} under {formatCr(r.contracts.mega.cheapBelowLakh)}. Mini: {r.contracts.mini.seasons}, or {r.contracts.mini.cheapSeasons}. All end by the next mega auction.</dd></div>
        <div><dt>Seed</dt><dd><code>{l.seed}</code></dd></div>
      </dl>
    </>
  );
}
