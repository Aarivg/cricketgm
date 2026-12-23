import {menu as mainMenu,pageLinks,parentPage,labels,subLabels} from './navigation.ts'
import {messages} from './Office.tsx'
import { board } from '../../../shared/dynasty/jobs.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { forecast } from '../../../shared/dynasty/match.ts';
import { venueFor } from '../../../shared/dynasty/season.ts';
import { inbox } from '../../../shared/dynasty/trades.ts';
import { draftDone, nextFixture, nextUserFixture } from '../../../shared/dynasty/league.ts';
import type { Fixture, League } from '../../../shared/dynasty/types.ts';
import { store } from '../util.ts';
import { Dialog, Paddle, teamStyle } from '../ui.tsx';
import type { AuctionOptions } from './AuctionParts.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { inningsScore, niceDate, stageName, teamName } from './parts.tsx';

const paths = {
  home: 'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',
  news: 'M5 5h16v15H4a2 2 0 0 1-2-2V8h3v10 M9 9h8M9 13h8M9 17h4',
  squad: 'm8 3-6 4 3 5 2-1v10h10V11l2 1 3-5-6-4a4 4 0 0 1-8 0Z',
  trades: 'M3 7h17l-5-5M21 17H4l5 5',
  table: 'M3 4h18v16H3z M3 9h18M3 14h18M10 9v11',
  playoffs: 'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 15v5m-5 1h10',
  stats: 'M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z',
  players: 'M2 4h20v16H2z M5 16q3-6 6 0M6 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 9h5m-5 5h5',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

export function Brand() {
  return <span className="gm-brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="15" fill="currentColor"/><path d="M4 25Q19 24 23 3M8 29Q24 25 27 6" stroke="#0b1422" strokeWidth="1.8" fill="none"/>
    <path d="M6 27Q22 25 25 4" stroke="#0b1422" strokeDasharray="2 2" fill="none"/>
  </svg>Cricket <strong>GM</strong></span>;
}

export const navigation = {
  League: {
    nationalOffice: "National selection",
    orgRanks: "Organization rankings",
    globalRanks: "World rankings",
    movementLog: "Movement log",
    reputation: 'Franchise prestige',
    worldLeagues: 'World leagues',
    table: 'Standings', playoffs: 'Playoffs', daily: 'Daily schedule', teams: 'League finances', history: 'History',
    power: 'Power rankings', preview: 'Season predictions', plans: 'Team strategies', transactions: 'Transactions', news: 'News feed', notes: 'Notes',
  },
  Affiliate: {network:'Affiliate dashboard'},
  Team: {
    clubGreats: "Franchise legends",
    accounts: "Club accounts",
    trainingPlans: "Training plans",
    payroll: 'Future payroll',
    staff: 'Staff market',
    departments: 'Department budgets',
    roster: 'Roster', squad: 'Squad and XI', fixtures: 'Schedule', club: 'Finances', contracts: 'Contracts',
    franchise: 'Team history', gm: 'GM history',
  },
  Players: {
    tradeHistory:"History of trades",
    rivalBlock: "Rival trade blocks",
    tradeBuilder: "Multi-club packages",
    scoutSearch: "Scouting searches",
    pathways: "Domestic pathways",
    threeWay: 'Three-team trade',
    auctionClasses: 'Auction classes',
    bidBoard: 'Auction board',
    youthWatch: 'Youth scouting',
    unsigned: 'Free agents', trades: 'Trade', finder: 'Trade finder', block: 'Trading block', proposals: 'Trade proposals', saved: 'Saved trades', audit: 'Trade analysis',
    auction: 'Auction hub', circuit: 'Domestic circuit', compare: 'Compare players', shortlist: 'Watch list', hall: 'Hall of Fame',
  },
  Stats: {
    worldRecords: "World records",
    duelReport: "Head to head",
    growthCurves: "Age comparisons",
    recordBook: 'Record book',
    frivolities: 'Frivolities',
    impact: 'Wins above replacement',
    log: 'Match log', stats: 'League leaders', players: 'Player ratings', numbers: 'Player stats', bios: 'Player bios',
    playerGraph: 'Player graphs', advanced: 'Advanced search', teamStats: 'Team stats', teamGraph: 'Team graphs',
    leagueStats: 'League stats', injuries: 'Injuries', records: 'Statistical feats', awards: 'Award races',
  },
  Tools: { management:"Management", inbox:"Inbox",
    spectator: "Spectator mode",
    constitution: "League rules",
    commissioner: 'God mode', fantasy: 'Fantasy Draft',
    achievements: 'Achievements', auto: 'Auto play', backup: 'Export league', exportStats: 'Export stats',
    expansion: 'Expansion draft', events: 'Scheduled events', settings: 'League settings', preferences: 'Display settings',
    cleanup: 'Manage data',
  },
  Help: { manual: 'Manual', shortcuts: 'Keyboard shortcuts', saves: 'Save and import' },
};
type Group = keyof typeof navigation;
export type HubTab = 'home' | { [K in Group]: keyof typeof navigation[K] }[Group];
type Page = [HubTab, string];
const groupIcons = {
  Affiliate: 'squad',
  League: 'playoffs',
  Team: 'squad',
  Players: 'players',
  Stats: 'stats',
  Tools: 'table',
  Help: 'news',
} as const;
const foldKey = 'cricketgm.foldedSections';

function sections(l: League, complete: boolean): [string, Page[]][] {
  const home = l.phase === 'season' || l.phase === 'playoffs' ? 'Dashboard' : complete ? 'Auction results' :
    l.phase === 'auction' ? 'Auction room' : l.phase === 'draft' ? 'Expansion draft' :
    l.phase === 'recap' ? 'Season review' : 'Offseason';
  const groups: [string, Page[]][] = [['', [['home', home]]]];
  for (const [group, links] of Object.entries(navigation)) {
    const items = Object.entries(links) as Page[];
    groups.push([group, items]);
  }
  return groups;
}

interface Props {
  switchLeague: () => void; editing: boolean; options: AuctionOptions;
  game: DynastyGame; view: DynastyView; tab: HubTab; phase: string; children: ReactNode;
  navigate: (id: HubTab) => void; menu: () => void;
  onPlayer: (id: string) => void; onTeam: (id: string) => void; onMatch: (f: Fixture) => void;
}
function PageTabs({links,tab,names,go,offers}:{links:HubTab[],tab:HubTab,names:Map<HubTab,string>,go:Props['navigate'],offers:number}){
 const ref=useRef<HTMLElement>(null)
 const [limit,setLimit]=useState(6)
 useEffect(()=>{
   const bar=ref.current
   if(!bar)return
   const observer=new ResizeObserver(([entry])=>{
     const width=entry!.contentRect.width
     setLimit(width<345?1:width<480?2:width<660?3:width<850?4:6)
   })
   observer.observe(bar)
   return ()=>observer.disconnect()
 },[])
 const visible=links.slice(0,limit)
 const extra=links.slice(limit)
 const more=extra.includes(tab)
 const label=(id:HubTab)=>subLabels[id]??labels[id]??names.get(id)
 return <nav ref={ref} className="subnav" aria-label="Related pages">
 {visible.map(id=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}>{label(id)}{id==='proposals'&&offers>0?' ('+offers+')':''}</button>)}
 {!!extra.length&&<select title={more?label(tab):"More pages"} aria-label="More pages" aria-current={more?'page':undefined} value={more?tab:''} onChange={e=>go(e.target.value as HubTab)}>
 <option disabled value="">More</option>{extra.map(id=><option key={id} value={id}>{label(id)}</option>)}
 </select>}
 </nav>
}

function ScoreStrip({ l, onMatch }: { l: League; onMatch: Props['onMatch'] }) {
  const [preview, setPreview] = useState<Fixture | null>(null);
  const venue = preview && venueFor(l, preview);
  const schedule = l.fixtures.filter(f => f.home === l.userTeam || f.away === l.userTeam);
  const played = schedule.filter(f => f.result).slice(-5);
  const games = [...played, ...schedule.filter(f => !f.result).slice(0, 8 - played.length)];
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = Math.max(0, (el.querySelector<HTMLElement>('[data-next]')?.offsetLeft ?? el.scrollWidth) - el.clientWidth / 2);
  }, [games.find(f => !f.result)?.id]);
  return <><div className="gm-strip" role="region" aria-label={teamName(l.userTeam) + " fixtures"} ref={strip}>{games.map(f =>
    <button key={f.id} className={f.result ? 'final-score' : ''}
      data-next={f === games[played.length] || undefined} aria-label={niceDate(f.date)+', '+f.home+' vs '+f.away+(f.result?', open scorecard':', preview match')} onClick={() => f.result ? onMatch(f) : setPreview(f)}>
      <span>{niceDate(f.date)}<small>{f.result ? f.result.winner==='NR'?'NR':f.result.superOver ? 'SO' : 'Final' : f===games[played.length]?'Next':stageName(l, f)}</small></span>
      {[f.home, f.away].map(id => {
        const i = f.result?.innings.find(x => x.teamId === id);
        return <span key={id} className={f.result?.winner === id ? 'won' : ''}><i style={teamStyle(id)} aria-hidden="true"/>{id}<b>{i ? inningsScore(i) : '–'}</b></span>;
      })}
    </button>)}</div>
    {preview && venue && <Dialog title={stageName(l, preview) + ' · ' + niceDate(preview.date)} onClose={() => setPreview(null)}>
      <h3>{teamName(preview.home)} vs {teamName(preview.away)}</h3>
      <p className="ground-report"><strong>{ground(venue).name}</strong> · {ground(venue).profile}</p>
      <p>{forecast(`${l.seed}|match|${preview.id}`,venue,l.rules).text}</p>
    </Dialog>}
  </>;
}

function Search({ l, pages, go, player, team, close }: {
  l: League; pages: Page[]; go: Props['navigate']; player: Props['onPlayer']; team: Props['onTeam']; close: () => void;
}) {
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const match = (text: string) => text.toLowerCase().includes(q.toLowerCase().trim());
  const choices = [
    ...pages.filter(([id, name]) => match(name) || (!!labels[id] && match(labels[id]!))).map(([id, name]) => ({ name: labels[id]??name, hint: Object.keys(mainMenu).find(group=>mainMenu[group]?.includes(parentPage(id))) || 'Page', action: () => go(id) })),
    ...Object.keys(l.teams).filter(id => match(id + ' ' + teamName(id))).map(id => ({ name: teamName(id), hint: id, action: () => team(id) })),
    ...Object.values(l.players).filter(p => match(p.name)).slice(0, 30).map(p => ({
      name: p.name, hint: p.role + ' · ' + (p.contract?.teamId ?? (p.retired ? 'Retired' : 'Unsigned')), action: () => player(p.id),
    })),
  ];
  const choose = (n: number) => { if (choices[n]) { close(); choices[n].action(); } };
  return <Dialog title="Search league" onClose={close}>
    <input ref={input} className="gm-query" type="search" placeholder="Player, team or page" aria-label="Player, team or page"
      value={q} onChange={e => { setQ(e.target.value); setIndex(0); }} onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); choose(index); }
        if (['ArrowUp', 'ArrowDown'].includes(e.key) && choices.length) {
          e.preventDefault();
          const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
          setIndex(next);
          document.getElementById('result-' + next)?.scrollIntoView({ block: 'nearest' });
        }
      }}/>
    <div className="gm-results">{choices.map((c, i) => <button id={'result-' + i} key={i} className={index === i ? 'active' : ''}
      onClick={() => choose(i)}>{c.name}<small>{c.hint}</small></button>)}
      {!choices.length && <p>No results in this league.</p>}</div>
  </Dialog>;
}

export function Shell({ switchLeague, game, view, editing, options, phase, tab, navigate, menu, onPlayer, onTeam, onMatch, children }: Props) {
  const [hideScores, setHideScores] = useState(() => store.get('local','cricketgm.hideScores') === '1');
  useEffect(() => {
    const refresh = () => setHideScores(store.get('local','cricketgm.hideScores') === '1');
    window.addEventListener('cricketgm-display', refresh);
    return () => window.removeEventListener('cricketgm-display', refresh);
  }, []);
  const [compact, setCompact] = useState(() => store.get('local','cricketgm.compactNav') === '1');
  const [folded, setFolded] = useState(() => (store.get('local',foldKey) ?? '').split('|').filter(Boolean));
  const [popup, setPopup] = useState<'play' | 'search' | 'nav' | null>(null);
  const l = view.league;
  const pages = sections(l,!!view.live).flatMap(([, items]) => items)
  const current=parentPage(tab)
  const names=new Map(pages)
  const groups:[string,Page[]][]=Object.entries(mainMenu).map(([group,keys])=>[group,keys.filter(id=>names.has(id)).map(id=>[id,labels[id]??names.get(id)!])])
  const links=pageLinks(current).filter(id=>names.has(id))
  const offers = inbox(l).length;
  const unread=messages(l).filter(m=>!m.read).length
  function fold(group: string) {
    const next = folded.includes(group) ? folded.filter(g => g !== group) : [...folded,group];
    store.set('local',foldKey,next.join('|'));
    setFolded(next);
  }
  const go = (id: HubTab) => {
    if(id==='expansion' && l.phase==='draft') id='home';
    if (id === tab && section && folded.includes(section)) fold(section);
    setPopup(null);
    navigate(id);
  };
  const nav = useRef<HTMLElement>(null);
  // Dashboard links can also enter a collapsed section.
  const section = groups.find(([,links]) => links.some(([key]) => key === current))?.[0];
  useEffect(() => {
    if (!section) return;
    setFolded(groups => {
      if (!groups.includes(section)) return groups;
      const next = groups.filter(group => group !== section);
      store.set('local',foldKey,next.join('|'));
      return next;
    });
  }, [section,tab]);
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && nav.current && nav.current.clientHeight) {
      const top = el.getBoundingClientRect().top - nav.current.getBoundingClientRect().top;
      if (top < 0 || top + el.offsetHeight > nav.current.clientHeight) nav.current.scrollTop += top - nav.current.clientHeight/3;
    }
  }, [tab, popup, folded]);
  const next = nextFixture(l);
  const mine = nextUserFixture(l);
  const season = l.phase === 'season', playoffs = l.phase === 'playoffs';
  const home = pages[0]![1];
  const actions: [string, () => void][] = [];
  if (season) {
    if (mine) actions.push(['Watch live · ' + mine.home + ' v ' + mine.away, game.watchLive]);
    if (next && next !== mine) actions.push(['Watch league match · ' + next.home + ' v ' + next.away, game.watchNext]);
    if (mine) actions.push(['Sim next match · ' + niceDate(mine.date), () => void game.sim('match')], ['Sim week', () => void game.sim('week')]);
    actions.push(['Sim day',()=>void game.sim('day')]);
    actions.push(['Sim to playoffs', () => void game.sim('playoffs')]);
  } else if (playoffs && next) {
    actions.push(['Watch live · ' + stageName(l, next), game.watchLive], ['Play instantly', () => void game.sim('match')]);
  } else if (view.live) actions.push(['Start the season', () => game.closeAuction()]);
  else if (l.phase === 'auction') {
    actions.push(['Enter auction · ' + options.pace, () => { go('home'); game.openAuction(options.pace, options.breaks); }]);
  } else if (l.phase === 'draft') {
    if (draftDone(l)) actions.push(['Go to mega auction', game.closeDraft]);
    else actions.push(['Next pick', () => { go('home'); game.draftPick(); }], ['Finish draft', () => { go('home'); game.draftRest(); }]);
  } else if (l.phase === 'recap' && l.season < l.rules.finalSeason) {
    if(board(l).fired) actions.push(['Choose a new club',()=>go('home')]);
    else actions.push(['Go to ' + (l.season + 1) + ' offseason', game.startOffseason]);
  }
  actions.push([l.phase === 'offseason' ? 'Review contracts and decisions' : home, () => go('home')]);
  if (season || playoffs) actions.push(['Set lineup', () => go('squad')]);
  if(unread)actions.push(['Open inbox ('+unread+')',()=>go('inbox')])
  if (offers) actions.push(['Review offers (' + offers + ')', () => go('proposals')]);
  if (l.phase === 'offseason') actions.push(['Check shortlist', () => go('shortlist')]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') setPopup(null);
      if ((e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')) return;
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault(); setPopup('search');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return <div className={compact ? 'gm-shell compact-nav' : 'gm-shell'}>
    <header className="gm-top">
      <button className="gm-toggle" aria-label={popup === 'nav' ? 'Hide navigation' : 'Open navigation'} aria-expanded={popup === 'nav'} onClick={() => setPopup(popup === 'nav' ? null : 'nav')}><Icon name="menu" /></button>
      <button className="gm-collapse" aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!compact} onClick={() => {
        store.set('local','cricketgm.compactNav',compact ? null : '1'); setCompact(!compact);
      }}><Icon name="menu"/></button>
      <button className="gm-logo" onClick={() => go('home')}><Brand /></button>
      <div className="gm-play">
        {view.busy ? <button className="btn btn-line" onClick={game.stopSim}>Stop</button> :
          <button className="btn btn-main" aria-expanded={popup === 'play'} onClick={() => setPopup(popup === 'play' ? null : 'play')}><span aria-hidden="true">▶</span> Play <span aria-hidden="true">▾</span></button>}
        {popup === 'play' && <>
          <button className="gm-scrim" aria-label="Close play menu" onClick={() => setPopup(null)}/>
          <div className="gm-actions"><small>{l.season} · {phase}</small>
            {editing ? <p className="gm-unsaved">Save your XI or undo changes before playing.</p> : actions.map(([label, action]) => <button key={label} disabled={view.save.state === 'conflict'} onClick={() => { setPopup(null); action(); }}>{label}</button>)}
          </div>
        </>}
      </div>
      <div className="gm-date"><button className="current-club" title={teamName(l.userTeam)} onClick={() => onTeam(l.userTeam)}><Paddle id={l.userTeam} size="s"/>{teamName(l.userTeam)}</button><strong>{l.season}</strong> <span>{phase}</span></div>
      {unread>0&&<button className="quick-inbox" aria-label={'Inbox, '+unread+' new'} onClick={()=>go('inbox')}><Icon name="news"/>{unread}</button>}
      <button className="gm-search" aria-label="Search league" onClick={() => setPopup('search')}><Icon name="search"/><span>Search players, teams, pages</span><kbd>/</kbd></button>
      <span className={'save save-' + view.save.state} role="status">{view.save.state === 'saving' ? 'Saving' : view.save.state === 'saved' ? 'Saved' : 'Not saved'}</span>
      <button className="btn btn-quiet" onClick={() => { setPopup(null); menu(); }}>Menu</button>
    </header>
    {popup === 'nav' && <button className="gm-scrim" aria-label="Close navigation" onClick={() => setPopup(null)}/>}
    <nav ref={nav} className={'gm-nav' + (popup === 'nav' ? ' open' : '')} aria-label="League pages">
      <button className="switch-league" title="Switch league" disabled={view.busy} onClick={switchLeague}>
        <Icon name="trades"/><span>Switch League</span>
      </button>
      {groups.map(([group, items]) => {
        const closed = folded.includes(group);
        const active = items.some(([id]) => id === current);
        const region = 'nav-' + (group || 'start');
        return <div key={region} className={'nav-group' + (active ? ' current-group' : '')}>
          {!!group && <button className="group-toggle" title={group} aria-label={group} aria-expanded={!closed}
            aria-controls={region} onClick={() => fold(group)}>
            <Icon name={groupIcons[group as Group]}/><span>{group}</span>
            {group === 'Players' && closed && offers > 0 && <b className="trade-count">{offers}</b>}
          </button>}
          <div hidden={closed} id={region}>
            {items.map(([id,label]) => <button key={id} data-page={id} title={label} aria-label={label} aria-current={current === id ? 'page' : undefined}
              onClick={() => go(id)}>
              {id === 'home' && <Icon name="home"/>}<span>{label}</span>
              {id==='inbox'&&unread>0&&<b className="trade-count">{unread}</b>}
              {id === 'proposals' && offers > 0 && <b className="trade-count">{offers}</b>}
            </button>)}
          </div>
        </div>;
      })}
    </nav>
    <main className="gm-main">
      {view.live && tab !== 'home' && <p className="toast">Squads update when you start the season. <button className="linkish" onClick={() => go('home')}>Auction results</button></p>}
      {!hideScores && l.fixtures.length > 0 && <ScoreStrip l={l} onMatch={onMatch}/>}
      {tab!=='home'&&<><h1 className="gm-title">{labels[current]??names.get(current)??names.get(tab)}</h1>
      {links.length>1&&<PageTabs links={links} tab={tab} names={names} go={go} offers={offers}/>}</>}
      {children}
    </main>
    {popup === 'search' && <Search l={l} pages={pages} go={go} player={onPlayer} team={onTeam} close={() => setPopup(null)}/>}
  </div>;
}
