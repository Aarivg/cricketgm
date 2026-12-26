import { RenameLeague } from './RenameLeague.tsx';
import { WorldPage } from './WorldPage.tsx';
import { LeagueLinks, LeagueMentions, TeamLink, Mentions } from './LeagueLinks.tsx';
import { PageState, useLeaguePage } from './useLeaguePage.ts';
import { DetailPage } from './DetailPage.tsx';
import {Jersey} from './Jersey.tsx'
import { EraMode } from './EraMode.tsx';
import { WORLD_OPENING } from '../../../shared/dynasty/worldPlayers.ts';
import { LivePlayoff } from './LivePlayoff.tsx';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { formatCr } from '../../../shared/money.ts';
import { createLeague } from '../../../shared/dynasty/league.ts';
import { DEFAULT_RULES, rulesProblems, type DynastyRules } from '../../../shared/dynasty/rules.ts';
import { makeExport, openLiveAuction, openSave, readExport } from '../../../shared/dynasty/save.ts';
import { SOURCE } from '../../../shared/dynasty/source.ts';
import type { Fixture, League } from '../../../shared/dynasty/types.ts';
import type { AuctionState, TeamId } from '../../../shared/types.ts';
import { Auction } from '../Auction.tsx';
import { Dialog, GameDataContext, Paddle, teamStyle } from '../ui.tsx';
import { SOLO_ONLY, copyText, download, randomId } from '../util.ts';
import { AuctionSummary, PreAuction, MatchCard, type AuctionOptions } from './AuctionParts.tsx';
import { TeamPage } from './TeamPage.tsx';
import { deleteSlot, renameSlot, listSlots, readLeague, readLive, type Slot } from './db.ts';
import { DynastyGame } from './game.ts';
import { ExpansionDraft } from './Draft.tsx';
import { Hub } from './Hub.tsx';
import { Brand, Shell, type HubTab } from './Shell.tsx';
import './gm.css';
import './league-ui.css';
import { Offseason, Recap } from './Offseason.tsx';
import { PlayerPage, Scorecard, teamName } from './parts.tsx';

const MAX_SLOTS = 8;
const PHASE: Record<string, string> = { auction: 'auction', season: 'regular season', playoffs: 'playoffs', recap: 'season finished', offseason: 'offseason decisions', draft: 'expansion draft' };
type Screen = { at: 'slots' } | { at: 'new'; team?: TeamId } | { at: 'problem'; slot: Slot; title: string; text: string; raw: unknown; restart?: () => void } | { at: 'play'; game: DynastyGame };

const fileName = (l: { name: string; season: number }) => `${l.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Dynasty'} ${l.season}.json`;

export function DynastyApp({ openId, onOpen, onExit }: { openId: string | null; onOpen: (id: string | null) => void; onExit: () => void }) {
  const [screen, setScreen] = useState<Screen>({ at: 'slots' });
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const game = useRef<DynastyGame | null>(null);

  const refresh = useCallback(async () => {
    try { setSlots(await listSlots()); } catch { setSlots([]); setError('This browser is not letting the game store saves. You can still play, but export your dynasty before you close the page.'); }
  }, []);
  const play = useCallback((league: League, live: AuctionState | null, isNew: boolean) => {
    game.current?.close();
    game.current = new DynastyGame(league, live, isNew);
    setError(null); setScreen({ at: 'play', game: game.current }); onOpen(league.id);
  }, [onOpen]);

  const resume = useCallback(async (id: string) => {
    setError(null);
    try {
      const [raw, rawLive, all] = await Promise.all([readLeague(id), readLive(id), listSlots()]);
      const slot = all.find((s) => s.id === id);
      if (!raw || !slot) { setError('That dynasty is not saved in this browser.'); onOpen(null); return; }
      const opened = openSave(raw);
      if (!opened.ok) { setScreen({ at: 'problem', slot, title: opened.reason === 'newer' ? 'This save needs a newer version' : 'This save can’t be opened', text: opened.message, raw }); return; }
      const l = opened.league;
      const live = rawLive ? openLiveAuction(l, rawLive) : null;
      const sameAuction = l.auction && (rawLive as { datasetId?: string } | undefined)?.datasetId === l.auction.setup.datasetId;
      if (rawLive && !live && sameAuction) {
        setScreen({ at: 'problem', slot, title: 'The auction in progress is damaged', text: 'Your dynasty is fine, but the half-finished auction saved with it does not add up. You can restart this auction from its first player. Nobody has been charged.', raw: { league: raw, live: rawLive }, restart: () => play(l, null, false) });
        return;
      }
      play(l, live, false);
    } catch { setError('This browser could not read its saves.'); }
  }, [onOpen, play]);

  useEffect(() => { void refresh(); if (openId) void resume(openId); return () => game.current?.close(); }, []); // only on first open
  const toSlots = () => {
    const g = game.current;
    game.current = null;
    g?.close();
    onOpen(null); setScreen({ at: 'slots' });
    void (g?.settled() ?? Promise.resolve()).then(refresh);
  };

  if (screen.at === 'play') return <Play key={screen.game.view.league.id} game={screen.game} onLeave={toSlots} />;
  if (screen.at === 'new') return <NewDynasty initial={screen.team} onBack={() => setScreen({ at: 'slots' })} onCreate={(l) => play(l, null, true)} />;
  if (screen.at === 'problem') return (
    <main className="message">
      <h1>{screen.title}</h1><p>{screen.text}</p><p className="muted">{screen.slot.name} has not been changed or deleted.</p>
      <div className="row">
        {screen.restart && <button className="btn btn-main" onClick={screen.restart}>Restart the auction</button>}
        {SOLO_ONLY
          ? <button className="btn btn-line" onClick={async (e) => { const b = e.currentTarget; b.textContent = (await copyText(JSON.stringify(screen.raw))) ? 'Raw save copied' : 'Copying is blocked here'; }}>Copy the raw save</button>
          : <button className="btn btn-line" onClick={() => download(`${screen.slot.name} backup.json`, JSON.stringify(screen.raw))}>Export the raw save</button>}
        <button className="btn btn-line" onClick={() => { onOpen(null); setScreen({ at: 'slots' }); }}>Back to dynasties</button>
      </div>
    </main>
  );
  return <Slots slots={slots} error={error} onExit={onExit} onNew={team => setScreen({ at: 'new', team })} onResume={(id) => void resume(id)} onSlotsChanged={refresh}
    onImport={(l, live) => play(l, live, true)} />;
}

function Slots({ slots, error, onExit, onNew, onResume, onSlotsChanged, onImport }: {
  slots: Slot[] | null; error: string | null; onExit: () => void; onNew: (team?: TeamId) => void; onResume: (id: string) => void; onSlotsChanged: () => void; onImport: (l: League, live: AuctionState | null) => void;
}) {
  const [gone, setGone] = useState<Slot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const full = (slots?.length ?? 0) >= MAX_SLOTS;
  const load = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    if (file.size > 40_000_000) { setProblem('That file is too large to be a dynasty save.'); return; }
    const r = readExport(await file.text());
    if (!r.ok) { setProblem(r.message); return; }
    // Always a new slot, so importing never overwrites a dynasty. The auction is tied to its league id, so both move together.
    const id = randomId(), old = r.league.id;
    const swap = (x: string) => x.replace(old, id);
    const league: League = { ...r.league, id, auction: r.league.auction && { ...r.league.auction, id: swap(r.league.auction.id), setup: { ...r.league.auction.setup, datasetId: swap(r.league.auction.setup.datasetId) } } };
    onImport(league, r.live && { ...r.live, datasetId: swap(r.live.datasetId) });
  };
  return (
    <div className="gm-start"><div className="dyn-page career-home">
      <header className="gm-launch"><Brand /><button className="btn btn-line" onClick={onExit}>Single auction</button></header>
      <section className="gm-welcome">
        <h1>My leagues <span className="count">{slots?.length ?? 0} / {MAX_SLOTS}</span></h1>
        <div className="row">
          <button className="btn btn-main" disabled={full} onClick={() => onNew()}>＋ New league</button>
          <label className={full ? 'btn btn-line off' : 'btn btn-line'}>Import league<input className="sr" type="file" accept="application/json,.json" disabled={full} onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>
      </section>
      {(error ?? problem) && <p className="dock-hint" role="alert">{error ?? problem}</p>}
      <EraMode full={full} launch={l=>onImport(l,null)} />
      <ul className="slots">
        {slots?.map((s) => (
          <li key={s.id} style={teamStyle(s.userTeam)}>
            <Jersey id={s.userTeam}/><span className="r-name"><strong>{s.name}</strong><small>{s.season}, {PHASE[s.phase] ?? s.phase}. {s.titles ? `${s.titles} title${s.titles > 1 ? 's' : ''}. ` : ''}Saved {new Date(s.updated).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></span>
            <button className="btn btn-main" onClick={() => onResume(s.id)}>Resume<span className="sr"> {s.name}</span></button>
            <RenameLeague name={s.name} onSave={async name => { await renameSlot(s, name); await onSlotsChanged(); }} />
            <button className="btn btn-quiet" aria-label={`Delete ${s.name}`} onClick={() => setGone(s)}>Delete</button>
          </li>
        ))}
        {slots?.length === 0 && <li className="empty">Create a league or import a save to get started.</li>}
      </ul>
      {full && <p className="muted">All {MAX_SLOTS} slots are in use. Delete one to make room.</p>}
      <p className="muted">Leagues autosave in this browser. Use Menu inside your league to export a backup.</p>
      {!full && <section>
        <h2>Start with a franchise</h2>
        <p className="muted">2027 IPL mini-auction · {SOURCE.auctionPlayers.length+WORLD_OPENING} players in the pool · Play through {DEFAULT_RULES.finalSeason}</p>
        <div className="gm-choose">{[0, 5].map(start => <div key={start}>
          {SOURCE.teams.slice(start,start+5).map(t => <button key={t.id} onClick={() => onNew(t.id)}>
            <Jersey id={t.id}/>
            <span>{t.name}<small>{t.retainedPlayers.length} retained · {DEFAULT_RULES.squad.max - t.retainedPlayers.length} open slots</small></span>
            <b>{formatCr(t.remainingPurseLakh)}<small>Purse left</small></b>
          </button>)}
        </div>)}</div>
      </section>}
      {gone && <Dialog title={`Delete ${gone.name}?`} onClose={() => setGone(null)}><p>This removes the {gone.season} save from this browser. It can’t be undone.</p><div className="row"><button className="btn btn-line" autoFocus onClick={() => setGone(null)}>Keep it</button><button className="btn btn-danger" onClick={() => { void deleteSlot(gone.id).then(onSlotsChanged); setGone(null); }}>Delete dynasty</button></div></Dialog>}
    </div></div>
  );
}

function NewDynasty({ initial, onBack, onCreate }: { initial?: TeamId; onBack: () => void; onCreate: (l: League) => void }) {
  const [team, setTeam] = useState<TeamId | null>(initial ?? null);
  const [name, setName] = useState('');
  const [seed, setSeed] = useState(() => randomId().slice(0, 8));
  const [rules, setRules] = useState<DynastyRules>({ ...DEFAULT_RULES, ipl: true });
  const [costs, setCosts] = useState(DEFAULT_RULES.retention.costsLakh.map((c) => c / 100).join(', '));
  const parsed: DynastyRules = { ...rules, retention: rules.ipl ? { ...DEFAULT_RULES.retention, rightToMatch: rules.retention.rightToMatch, costsLakh: [1800,1400,1100,1800,1400,400] } : { ...rules.retention, costsLakh: costs.split(',').map((x) => Math.round(Number(x.trim()) * 100)) } };
  const problems = rulesProblems(parsed);
  const num = (label: string, value: number, put: (n: number) => DynastyRules) => <label className="field"><span>{label}</span><input type="number" inputMode="decimal" value={Number.isNaN(value) ? '' : value} onChange={(e) => setRules(put(e.target.valueAsNumber))} /></label>;
  return (
    <div className="gm-start"><div className="dyn-page with-dock new-dynasty">
      <header className="bar flush"><Brand /><button className="btn btn-quiet" onClick={onBack}>Back</button></header>
      <h1>New league</h1>
      <p className="lede">{SOURCE.teams.reduce((n, t) => n + t.retainedPlayers.length, 0)} retained players, {SOURCE.auctionPlayers.length+(rules.ipl?WORLD_OPENING:0)} in the pool, and each side’s real opening purse. {rules.ipl && <>Includes {WORLD_OPENING} additional real players. The seed affects who registers each year.</>}</p>
      <h2 id="dyn-pick">Pick your franchise</h2>
      <div className="team-grid" role="radiogroup" aria-labelledby="dyn-pick">
        {SOURCE.teams.map((t) => {
          const style = rules.styles[rules.teamStyles[t.id] ?? 'value'];
          return (
            <button key={t.id} role="radio" aria-checked={team === t.id} data-id={t.id} className="team-card" style={teamStyle(t.id)} onClick={() => setTeam(t.id)}>
              <span className="team-card-top"><Paddle id={t.id} size="s" /><span className="team-purse">{formatCr(t.remainingPurseLakh).replace(' Cr', '')}<small> Cr</small></span></span>
              <span className="team-name">{t.name}</span>
              <span className="team-meta"><span>{t.retainedPlayers.length} retained</span><span>{rules.squad.max - t.retainedPlayers.length} open</span></span>
              <span className="team-meta"><span>{team === t.id ? 'Run by you' : `AI: ${style.label.toLowerCase()}`}</span></span>
              {team === t.id && <span className="team-on">Your pick</span>}
            </button>
          );
        })}
      </div>
      <div className="filters"><label className="field"><span>Dynasty name</span><input value={name} maxLength={40} placeholder={team ? `${teamName(team)} dynasty` : 'Optional'} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Seed</span><input value={seed} maxLength={40} onChange={(e) => setSeed(e.target.value)} /></label></div>
      <p className="muted">The same seed and the same decisions always give the same results.</p>
      {rules.ipl && <label className="check"><input type="checkbox" checked={!rules.fixedRules} onChange={e=>setRules({...rules,fixedRules:!e.target.checked})}/><span>Seasonal rule changes<small>From 2029, each season has a 40% chance of a league vote on match rules, standings, trades or roster limits. You can vote or delegate.</small></span></label>}
      <label className="check"><input type="checkbox" checked={rules.expansion.waves.length > 0} onChange={(e) => setRules({ ...rules, expansion: { ...rules.expansion, waves: e.target.checked ? DEFAULT_RULES.expansion.waves : [] } })} /><span>Expansion teams<small>Two clubs join at each of the first two mega auctions. With 12 teams, the playoffs grow from four spots to six. Change future drafts under Tools → Expansion draft.</small></span></label>
      <details className="adv"><summary>House rules</summary>
        <p className="muted">These are game settings, not predictions of official rules. 2027 always uses the file’s own limits.</p>
        <label className="check"><input type="checkbox" checked={rules.ipl} onChange={e => setRules({ ...rules, ipl: e.target.checked })}/><span>IPL auction format<small>Role sets, overseas availability and six combined retentions and RTMs through 2028 (up to five capped and two uncapped). From 2029, eight total slots in any capped or uncapped mix, including RTMs. Overrides custom retention slots and prices below.</small></span></label>
        <div className="rules-grid">
          {num('First mega auction', rules.auctionCycle.firstMegaSeason, (n) => ({ ...rules, auctionCycle: { ...rules.auctionCycle, firstMegaSeason: n } }))}
          {num('Seasons between mega auctions', rules.auctionCycle.megaEverySeasons, (n) => ({ ...rules, auctionCycle: { ...rules.auctionCycle, megaEverySeasons: n } }))}
          {num('Retained players allowed', rules.retention.maxPlayers, (n) => ({ ...rules, retention: { ...rules.retention, maxPlayers: n } }))}
          {num('2028 purse (₹ Cr)', rules.purse.capLakh2028 / 100, (n) => ({ ...rules, purse: { ...rules.purse, capLakh2028: Math.round(n * 100) } }))}
          {num('Purse rise each season (₹ Cr)', rules.purse.growthPerSeasonLakh / 100, (n) => ({ ...rules, purse: { ...rules.purse, growthPerSeasonLakh: Math.round(n * 100) } }))}
          {num('Minimum squad', rules.squad.min, (n) => ({ ...rules, squad: { ...rules.squad, min: n } }))}
        </div>
        <label className="field"><span>Retention costs in ₹ Cr, first player to last</span><input value={costs} onChange={(e) => setCosts(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={rules.retention.rightToMatch} onChange={e => setRules({ ...rules, retention: { ...rules.retention, rightToMatch: e.target.checked } })} /><span>Right to Match<small>Each unused retention becomes a card at the mega auction.</small></span></label>
        <button className="btn btn-line" onClick={() => { setRules({ ...DEFAULT_RULES, ipl: true }); setCosts(DEFAULT_RULES.retention.costsLakh.map((c) => c / 100).join(', ')); }}>Use the defaults</button>
      </details>
      <div className="dock"><div className="dock-in dock-one">
        {problems.length > 0 && <p className="dock-hint" role="alert">{problems[0]}</p>}
        <button className="btn btn-main" disabled={!team || !seed.trim() || problems.length > 0} onClick={() => onCreate({...createLeague({ id: randomId(), name: name.trim() || `${teamName(team!)} dynasty`.slice(0, 40), seed: seed.trim(), userTeam: team!, rules: parsed }),office:{manual:[]}})}>{team ? 'Start the 2027 auction' : 'Pick a franchise to start'}</button>
      </div></div>
    </div></div>
  );
}

function Play({ game, onLeave }: { game: DynastyGame; onLeave: () => void }) {
  const view = useSyncExternalStore(game.subscribe, game.getView);
  const l = view.league;
  const { page, tab, visit, back, entry } = useLeaguePage(l.id);
  const setTeam = (id: string) => visit({ kind: 'team', id });
  const setPlayer = (id: string) => visit({ kind: 'player', id });
  const setMatch = (f: Pick<Fixture, 'id'>, year = l.season) => visit({ kind: 'scorecard', id: f.id, year });
  const [editing, setEditing] = useState(false);
  const [options, setOptions] = useState<AuctionOptions>({ pace: 'standard', breaks: false });
  const [menu, setMenu] = useState(false);
  const navigate = (t: HubTab) => { game.hush(); visit({ kind: 'tab', tab: t }); };
  const [copied, setCopied] = useState('');
  useEffect(() => { setMenu(false); }, [entry]);
  const live = view.live && view.live.phase !== 'complete' && view.auction;
  const data = game.gameData();

  const hub = <Hub onEditing={setEditing} game={game} view={view} tab={tab} setTab={navigate} onPlayer={setPlayer} onMatch={setMatch} onTeam={setTeam} />;
  function detailPage() {
    if (page.kind === 'tab') return null;
    if (page.kind === 'world' || page.kind === 'international') return <WorldPage l={l} page={page} back={back}/>;
    if (page.kind === 'scorecard') return <Scorecard key={page.year + page.id} l={l} year={page.year} id={page.id} onClose={back} onPlayer={setPlayer}/>;
    if (page.kind === 'team' && Object.hasOwn(l.teams, page.id)) {
      return <TeamPage key={page.id} l={l} id={page.id} onClose={back} onPlayer={setPlayer}/>;
    }
    if (page.kind === 'player' && Object.hasOwn(l.players, page.id)) {
      const club = l.players[page.id]!.contract?.teamId;
      return <PlayerPage key={page.id} game={live ? undefined : game} l={l} id={page.id} onClose={back}>
        {club && <div className="mail-tools">
          <TeamLink className="btn btn-line" id={club}>View team</TeamLink>
          {club === l.userTeam && l.phase === 'season' && <button className="btn btn-line" onClick={() => navigate('trainingPlans')}>Training & tactics</button>}
        </div>}
      </PlayerPage>;
    }
    return <DetailPage title="Page unavailable" onClose={back}>This page could not be found in this league.</DetailPage>;
  }
  const detail = detailPage();
  const broadcast = view.broadcast;
  const body = live && detail ? <main className="dyn-page">{detail}</main> : broadcast ? <LivePlayoff match={broadcast} game={game} onScorecard={f => { game.leaveBroadcast(); setMatch(f); }} /> : view.live?.rtm ? <MatchCard game={game} view={view} /> : live
    ? <Auction g={{ ...view.auction!, leave: onLeave }} />
    : detail ?? (tab !== 'home' ? hub
      : l.phase === 'auction' ? (view.live ? <AuctionSummary game={game} view={view} onPlayer={setPlayer} /> : <PreAuction options={options} setOptions={setOptions} game={game} view={view} onPlayer={setPlayer} />)
        : l.phase === 'draft' ? <ExpansionDraft game={game} view={view} onPlayer={setPlayer} />
        : l.phase === 'offseason' ? <Offseason game={game} view={view} onPlayer={setPlayer} />
          : l.phase === 'recap' ? <Recap game={game} view={view} onPlayer={setPlayer} onMatch={setMatch} onTeam={setTeam} onHistory={() => navigate('history')} />
            : hub);
  const text = () => makeExport(l, view.live, new Date().toISOString());
  const content = <>
      {broadcast && (
        <header className="bar dyn-bar" style={teamStyle(l.userTeam)}>
          <TeamLink id={l.userTeam} className="club-badge"><Paddle id={l.userTeam} size="s" /></TeamLink><span className="dyn-title"><strong>{l.name}</strong><small>{l.season}, {PHASE[l.phase]}</small></span>
          <span className={`save save-${view.save.state}`} role="status">{view.save.state === 'saving' ? 'Saving' : view.save.state === 'saved' ? 'Saved' : 'Not saved'}</span>
          <button className="btn btn-quiet" onClick={game.leaveBroadcast}>Back</button>
        </header>
      )}
      {(view.save.state === 'failed' || view.save.state === 'conflict') && <div className="banner banner-warn" role="alert"><span>{view.save.text}</span>{view.save.state === 'conflict' ? <button className="btn btn-line" onClick={() => location.reload()}>Reload</button> : <button className="btn btn-line" onClick={() => setMenu(true)}>Export</button>}</div>}
      {view.message && !live && <p key={view.message.id} className={`toast toast-${view.message.tone}`} role="status"><Mentions>{view.message.text}</Mentions></p>}
      {body}
  </>;
  return (
    <GameDataContext.Provider value={data}>
      <LeagueLinks value={{league:l,visit,separate:!!broadcast || (!!live && !detail)}}>
      <LeagueMentions league={l}>
      <PageState value={entry}>
      {live || broadcast ? content :
        <Shell detail={!!detail} switchLeague={() => { if (view.save.state === 'failed' || view.save.state === 'conflict') setMenu(true); else onLeave(); }} editing={editing} options={options} view={view} game={game} phase={PHASE[l.phase]!} tab={tab} navigate={navigate} menu={() => setMenu(true)}
          onPlayer={setPlayer} onTeam={setTeam} onMatch={setMatch}>{content}</Shell>}
      </PageState>
      </LeagueMentions>
      </LeagueLinks>
      {menu && (
        <Dialog title={l.name} onClose={() => { setMenu(false); setCopied(''); }}>
          <p>Saved after every match and decision. Seed <code>{l.seed}</code>.</p>
          <div className="menu">
            <button className="btn btn-line" onClick={() => { setMenu(false); navigate('history'); }}>History, records and rules</button>
            {!SOLO_ONLY && <button className="btn btn-line" onClick={() => setCopied(download(fileName(l), text()) ? 'Export started. If no file appears, use Copy export instead.' : 'Downloads are blocked here. Use Copy export instead.')}>Export to a file</button>}
            <button className="btn btn-line" onClick={async () => setCopied((await copyText(text())) ? 'Export copied. Paste it into a .json file to keep it.' : 'Copying is blocked here.')}>Copy export</button>
            <button className="btn btn-line" onClick={onLeave}>Save and leave</button>
          </div>
          <p role="status" className="muted">{copied}</p>
        </Dialog>
      )}
    </GameDataContext.Provider>
  );
}
