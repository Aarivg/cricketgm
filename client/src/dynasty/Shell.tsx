import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ground } from '../../../shared/dynasty/grounds.ts';
import { forecast } from '../../../shared/dynasty/match.ts';
import { venueFor } from '../../../shared/dynasty/season.ts';
import { inbox } from '../../../shared/dynasty/trades.ts';
import { draftDone, nextFixture, nextUserFixture } from '../../../shared/dynasty/league.ts';
import type { Fixture, League } from '../../../shared/dynasty/types.ts';
import { store } from '../util.ts';
import { Dialog, Paddle } from '../ui.tsx';
import type { AuctionOptions } from './AuctionParts.tsx';
import type { DynastyGame, DynastyView } from './game.ts';
import { inningsScore, niceDate, stageName, teamName } from './parts.tsx';

const paths = {
  home: 'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',
  news: 'M5 5h16v15H4a2 2 0 0 1-2-2V8h3v10 M9 9h8M9 13h8M9 17h4',
  squad: 'm8 3-6 4 3 5 2-1v10h10V11l2 1 3-5-6-4a4 4 0 0 1-8 0Z',
  trades: 'M3 7h17l-5-5M21 17H4l5 5',
  club: 'M4 6h16v14H4z M4 6l13-3v3 M20 11h-6v4h6',
  fixtures: 'M3 5h18v16H3z M7 3v4m10-4v4M4 10h16M8 14h1m5 0h1m-7 3h1',
  table: 'M3 4h18v16H3z M3 9h18M3 14h18M10 9v11',
  playoffs: 'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 15v5m-5 1h10',
  stats: 'M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z',
  circuit: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  history: 'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v6l4 2',
  teams: 'M4 4l8-2 8 2v8q-1 6-8 10-7-4-8-10zM12 3v18M4 10h16',
  transactions: 'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h5',
  roster: 'M3 20v-2q0-5 6-5t6 5v2zM5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M17 4q6 4 0 7m1 3q4 1 3 6',
  players: 'M2 4h20v16H2z M5 16q3-6 6 0M6 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 9h5m-5 5h5',
  shortlist: 'm12 2 3 7 7 .5-5.4 5 1.8 7-6.4-4-6.4 4 1.8-7-5.4-5L9 9Z',
  teamStats: 'M3 20h18M5 16V8m5 8V3m5 13V9m5 7v-4',
  numbers: 'M3 20h18M4 15l5-6 5 3 6-8m-6 1 6-1v6',
  contracts: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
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

export type HubTab = Exclude<keyof typeof paths, 'search' | 'menu'>;
type Page = [HubTab, string];
function sections(l: League, complete: boolean): [string, Page[]][] {
  const season = l.phase === 'season' || l.phase === 'playoffs';
  const home = season ? 'Dashboard' : complete ? 'Auction results' : l.phase === 'auction' ? 'Auction room' :
    l.phase === 'draft' ? 'Expansion draft' : l.phase === 'recap' ? 'Season review' : 'Offseason';
  const team: Page[] = [['roster','Roster']];
  if (season) team.push(['squad', 'Squad and XI'], ['trades', 'Trades']);
  team.push(['club', 'Finances'], ['shortlist','Shortlist']);
  const league: Page[] = [['news', 'News'], ['teams','Franchises'], ['transactions','Transactions']];
  if (l.fixtures.length) league.push(['fixtures', 'Schedule'], ['table', 'Standings'], ['playoffs', 'Playoff bracket']);
  const reports: Page[] = [['stats','Leaders'],['circuit','Domestic circuit'],['history','History']];
  if (l.fixtures.length) reports.unshift(['teamStats','Team stats']);
  return [['Office', [['home', home]]], ['Team', team], ['League', league],
    ['Players', [['players','Player ratings'], ['contracts','Contracts'], ['numbers','Player stats']]],
    ['Stats & history', reports]];
}

interface Props {
  editing: boolean; options: AuctionOptions;
  game: DynastyGame; view: DynastyView; tab: HubTab; phase: string; children: ReactNode;
  navigate: (id: HubTab) => void; menu: () => void;
  onPlayer: (id: string) => void; onTeam: (id: string) => void; onMatch: (f: Fixture) => void;
}
function ScoreStrip({ l, onMatch }: { l: League; onMatch: Props['onMatch'] }) {
  const [preview, setPreview] = useState<Fixture | null>(null);
  const venue = preview && venueFor(l, preview);
  const played = l.fixtures.filter(f => f.result).slice(-5);
  const games = [...played, ...l.fixtures.filter(f => !f.result).slice(0, 8 - played.length)];
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = Math.max(0, (el.querySelector<HTMLElement>('[data-next]')?.offsetLeft ?? el.scrollWidth) - el.clientWidth / 2);
  }, [games.find(f => !f.result)?.id]);
  return <><div className="gm-strip" ref={strip}>{games.map(f =>
    <button key={f.id} className={f.home === l.userTeam || f.away === l.userTeam ? 'is-mine' : ''}
      data-next={!f.result || undefined} onClick={() => f.result ? onMatch(f) : setPreview(f)}>
      <span>{niceDate(f.date)}<small>{f.result ? f.result.superOver ? 'SO' : 'FT' : stageName(l, f)}</small></span>
      {[f.home, f.away].map(id => {
        const i = f.result?.innings.find(x => x.teamId === id);
        return <span key={id} className={f.result?.winner === id ? 'won' : ''}>{id}<b>{i ? inningsScore(i) : '–'}</b></span>;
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
    ...pages.filter(([, name]) => match(name)).map(([id, name]) => ({ name, hint: 'Page', action: () => go(id) })),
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

export function Shell({ game, view, editing, options, phase, tab, navigate, menu, onPlayer, onTeam, onMatch, children }: Props) {
  const [compact, setCompact] = useState(() => store.get('local','cricketgm.compactNav') === '1');
  const [popup, setPopup] = useState<'play' | 'search' | 'nav' | null>(null);
  const l = view.league;
  const groups = sections(l, !!view.live);
  const pages = groups.flatMap(([, items]) => items);
  const offers = inbox(l).length;
  const go = (id: HubTab) => { setPopup(null); navigate(id); };
  const next = nextFixture(l);
  const mine = nextUserFixture(l);
  const season = l.phase === 'season', playoffs = l.phase === 'playoffs';
  const home = pages[0]![1];
  const actions: [string, () => void][] = [];
  if (season) {
    if (mine) actions.push(['Sim next match · ' + niceDate(mine.date), () => void game.sim('match')], ['Sim week', () => void game.sim('week')]);
    actions.push(['Sim to playoffs', () => void game.sim('playoffs')]);
  } else if (playoffs && next) {
    actions.push(['Watch live · ' + stageName(l, next), game.watchPlayoff], ['Play instantly', () => void game.sim('match')]);
  } else if (view.live) actions.push(['Start the season', () => game.closeAuction()]);
  else if (l.phase === 'auction') {
    actions.push(['Enter auction · ' + options.pace, () => { go('home'); game.openAuction(options.pace, options.breaks); }]);
  } else if (l.phase === 'draft') {
    if (draftDone(l)) actions.push(['Go to mega auction', game.closeDraft]);
    else actions.push(['Next pick', () => { go('home'); game.draftPick(); }], ['Finish draft', () => { go('home'); game.draftRest(); }]);
  } else if (l.phase === 'recap' && l.season < l.rules.finalSeason) {
    actions.push(['Go to ' + (l.season + 1) + ' offseason', game.startOffseason]);
  }
  actions.push([l.phase === 'offseason' ? 'Review contracts and decisions' : home, () => go('home')]);
  if (season || playoffs) actions.push(['Set lineup', () => go('squad')]);
  if (offers) actions.push(['Review offers (' + offers + ')', () => go('trades')]);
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
      <div className="gm-date"><strong>{l.season}</strong> <span>{phase}</span></div>
      <button className="gm-search" aria-label="Search league" onClick={() => setPopup('search')}><Icon name="search"/><span>Search league</span><kbd>/</kbd></button>
      <span className={'save save-' + view.save.state} role="status">{view.save.state === 'saving' ? 'Saving' : view.save.state === 'saved' ? 'Saved' : 'Not saved'}</span>
      <button className="btn btn-quiet" onClick={() => { setPopup(null); menu(); }}>Menu</button>
    </header>
    {popup === 'nav' && <button className="gm-scrim" aria-label="Close navigation" onClick={() => setPopup(null)}/>}
    <nav className={'gm-nav' + (popup === 'nav' ? ' open' : '')} aria-label="League pages">
      <button className="gm-franchise" title={teamName(l.userTeam)} onClick={() => { setPopup(null); onTeam(l.userTeam); }}>
        <Paddle id={l.userTeam} size="s"/><span>{teamName(l.userTeam)}<small>{l.name}</small></span>
      </button>
      {groups.map(([group, items]) => <div key={group}><div className="gm-label">{group}</div>
        {items.map(([id, label]) => <button key={id} title={label} aria-label={label} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
          <Icon name={id}/><span>{label}</span>{id === 'trades' && offers > 0 && <b className="trade-count">{offers}</b>}
        </button>)}</div>)}
    </nav>
    <main className="gm-main">
      {view.live && tab !== 'home' && <p className="toast">Squads update when you start the season. <button className="linkish" onClick={() => go('home')}>Auction results</button></p>}
      {l.fixtures.length > 0 && <ScoreStrip l={l} onMatch={onMatch}/>}
      {tab !== 'home' && <h1 className="gm-title">{pages.find(([id]) => id === tab)?.[1]}</h1>}
      {children}
    </main>
    {popup === 'search' && <Search l={l} pages={pages} go={go} player={onPlayer} team={onTeam} close={() => setPopup(null)}/>}
  </div>;
}
