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
import { SOLO_ONLY, copyText, randomId } from '../util.ts';
import { AuctionSummary, PreAuction, MatchCard } from './AuctionParts.tsx';
import { TeamPage } from './TeamPage.tsx';
import { deleteSlot, listSlots, readLeague, readLive, type Slot } from './db.ts';
import { DynastyGame } from './game.ts';
import { ExpansionDraft } from './Draft.tsx';
import { History, Hub, type HubTab } from './Hub.tsx';
import { Offseason, Recap } from './Offseason.tsx';
import { PlayerDialog, Scorecard, Src, teamName } from './parts.tsx';

const MAX_SLOTS = 8;
const PHASE: Record<string, string> = { auction: 'auction', season: 'regular season', playoffs: 'playoffs', recap: 'season finished', offseason: 'offseason decisions', draft: 'expansion draft' };
type Screen = { at: 'slots' } | { at: 'new' } | { at: 'problem'; slot: Slot; title: string; text: string; raw: unknown; restart?: () => void } | { at: 'play'; game: DynastyGame };

function download(name: string, text: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch { return false; }
}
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
  if (screen.at === 'new') return <NewDynasty onBack={() => setScreen({ at: 'slots' })} onCreate={(l) => play(l, null, true)} />;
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
  return <Slots slots={slots} error={error} onExit={onExit} onNew={() => setScreen({ at: 'new' })} onResume={(id) => void resume(id)} onDeleted={refresh}
    onImport={(l, live) => play(l, live, true)} />;
}

function Slots({ slots, error, onExit, onNew, onResume, onDeleted, onImport }: {
  slots: Slot[] | null; error: string | null; onExit: () => void; onNew: () => void; onResume: (id: string) => void; onDeleted: () => void; onImport: (l: League, live: AuctionState | null) => void;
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
    <div className="dyn-page career-home">
      <header className="bar flush"><span className="wordmark wordmark-s">IPL Dynasty</span><button className="btn btn-quiet" onClick={onExit}>Back to home</button></header>
      <section className="dyn-card">
        <div className="hero-content">
          <div className="kicker">Career mode <span>2027 – {DEFAULT_RULES.finalSeason}</span></div>
          <h1>Dynasty</h1>
          <p>Take over a franchise at the 2027 mini-auction. Every bid shapes the squad you take into the season.</p>
          <div className="row">
            <button className="btn btn-main" disabled={full} onClick={onNew}>New dynasty</button>
            <label className={full ? 'btn btn-line off' : 'btn btn-line'}>Import a save<input className="sr" type="file" accept="application/json,.json" disabled={full} onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} /></label>
          </div>
        </div>
      </section>
      <h2>Saved dynasties <span className="count">{slots?.length ?? 0} / {MAX_SLOTS}</span></h2>
      {(error ?? problem) && <p className="dock-hint" role="alert">{error ?? problem}</p>}
      <ul className="slots">
        {slots?.map((s) => (
          <li key={s.id} style={teamStyle(s.userTeam)}>
            <Paddle id={s.userTeam} size="m" /><span className="r-name"><strong>{s.name}</strong><small>{s.season}, {PHASE[s.phase] ?? s.phase}. {s.titles ? `${s.titles} title${s.titles > 1 ? 's' : ''}. ` : ''}Saved {new Date(s.updated).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></span>
            <button className="btn btn-main" onClick={() => onResume(s.id)}>Resume<span className="sr"> {s.name}</span></button>
            <button className="btn btn-quiet" aria-label={`Delete ${s.name}`} onClick={() => setGone(s)}>Delete</button>
          </li>
        ))}
        {slots?.length === 0 && <li className="empty">No dynasties yet. Start one and it saves itself here as you play.</li>}
      </ul>
      {full && <p className="muted">All {MAX_SLOTS} slots are in use. Delete one to make room.</p>}
      <p className="muted">Dynasties are kept in this browser only. Export one to back it up or move it.</p>
      {slots?.length === 0 && <section className="career-intro">
        <div><strong>{SOURCE.auctionPlayers.length} players</strong><h3>Opening auction</h3><p>Star targets before bidding. Check each rival’s purse and keep enough to fill your open slots.</p></div>
        <div><strong>14–18 matches</strong><h3>League stage</h3><p>Play 14 matches with 10 teams, 16 with 12 and 18 with 14. Six teams qualify after expansion.</p></div>
        <div><strong>2028</strong><h3>New XI rule</h3><p>Start up to five overseas players from 2028. The squad limit stays at eight.</p></div>
      </section>}
      {gone && <Dialog title={`Delete ${gone.name}?`} onClose={() => setGone(null)}><p>This removes the {gone.season} save from this browser. It can’t be undone.</p><div className="row"><button className="btn btn-line" autoFocus onClick={() => setGone(null)}>Keep it</button><button className="btn btn-danger" onClick={() => { void deleteSlot(gone.id).then(onDeleted); setGone(null); }}>Delete dynasty</button></div></Dialog>}
    </div>
  );
}

function NewDynasty({ onBack, onCreate }: { onBack: () => void; onCreate: (l: League) => void }) {
  const [team, setTeam] = useState<TeamId | null>(null);
  const [name, setName] = useState('');
  const [seed, setSeed] = useState(() => randomId().slice(0, 8));
  const [rules, setRules] = useState<DynastyRules>({ ...DEFAULT_RULES, ipl: true });
  const [costs, setCosts] = useState(DEFAULT_RULES.retention.costsLakh.map((c) => c / 100).join(', '));
  const parsed: DynastyRules = { ...rules, retention: rules.ipl ? { ...DEFAULT_RULES.retention, rightToMatch: rules.retention.rightToMatch, costsLakh: [1800,1400,1100,1800,1400,400] } : { ...rules.retention, costsLakh: costs.split(',').map((x) => Math.round(Number(x.trim()) * 100)) } };
  const problems = rulesProblems(parsed);
  const num = (label: string, value: number, put: (n: number) => DynastyRules) => <label className="field"><span>{label}</span><input type="number" inputMode="decimal" value={Number.isNaN(value) ? '' : value} onChange={(e) => setRules(put(e.target.valueAsNumber))} /></label>;
  return (
    <div className="dyn-page with-dock new-dynasty">
      <header className="bar flush"><span className="wordmark wordmark-s">IPL Dynasty</span><button className="btn btn-quiet" onClick={onBack}>Back</button></header>
      <h1>New dynasty</h1>
      <p className="lede">{SOURCE.teams.reduce((n, t) => n + t.retainedPlayers.length, 0)} retained players, {SOURCE.auctionPlayers.length} in the pool, and each side’s real opening purse. The real winning bids are not loaded, because you are about to make your own. <Src kind="real" /></p>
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
      <details className="adv"><summary>House rules after 2027</summary>
        <p className="muted">These are game settings, not predictions of official rules. 2027 always uses the file’s own limits.</p>
        <label className="check"><input type="checkbox" checked={rules.ipl} onChange={e => setRules({ ...rules, ipl: e.target.checked })}/><span>IPL auction format<small>Role sets, overseas availability and six combined keeps and matches. Up to five capped (₹18/14/11/18/14 Cr) and two uncapped (₹4 Cr each). Overrides custom retention slots and prices below.</small></span></label>
        <div className="rules-grid">
          {num('First mega auction', rules.auctionCycle.firstMegaSeason, (n) => ({ ...rules, auctionCycle: { ...rules.auctionCycle, firstMegaSeason: n } }))}
          {num('Seasons between mega auctions', rules.auctionCycle.megaEverySeasons, (n) => ({ ...rules, auctionCycle: { ...rules.auctionCycle, megaEverySeasons: n } }))}
          {num('Retained players allowed', rules.retention.maxPlayers, (n) => ({ ...rules, retention: { ...rules.retention, maxPlayers: n } }))}
          {num('2028 purse (₹ Cr)', rules.purse.capLakh2028 / 100, (n) => ({ ...rules, purse: { ...rules.purse, capLakh2028: Math.round(n * 100) } }))}
          {num('Purse rise each season (₹ Cr)', rules.purse.growthPerSeasonLakh / 100, (n) => ({ ...rules, purse: { ...rules.purse, growthPerSeasonLakh: Math.round(n * 100) } }))}
          {num('Minimum squad', rules.squad.min, (n) => ({ ...rules, squad: { ...rules.squad, min: n } }))}
        </div>
        <label className="field"><span>Retention costs in ₹ Cr, first player to last</span><input value={costs} onChange={(e) => setCosts(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={rules.expansion.waves.length > 0} onChange={(e) => setRules({ ...rules, expansion: { ...rules.expansion, waves: e.target.checked ? DEFAULT_RULES.expansion.waves : [] } })} /><span>Expansion teams<small>Two fictional franchises join at each of the first two mega auctions. The season grows to 16 matches per team, then 18.</small></span></label>
        <label className="check"><input type="checkbox" checked={rules.retention.rightToMatch} onChange={e => setRules({ ...rules, retention: { ...rules.retention, rightToMatch: e.target.checked } })} /><span>Right to Match<small>Each unused retention becomes a card at the mega auction.</small></span></label>
        <button className="btn btn-line" onClick={() => { setRules({ ...DEFAULT_RULES, ipl: true }); setCosts(DEFAULT_RULES.retention.costsLakh.map((c) => c / 100).join(', ')); }}>Use the defaults</button>
      </details>
      <div className="dock"><div className="dock-in dock-one">
        {problems.length > 0 && <p className="dock-hint" role="alert">{problems[0]}</p>}
        <button className="btn btn-main" disabled={!team || !seed.trim() || problems.length > 0} onClick={() => onCreate(createLeague({ id: randomId(), name: name.trim() || `${teamName(team!)} dynasty`.slice(0, 40), seed: seed.trim(), userTeam: team!, rules: parsed }))}>{team ? 'Start the 2027 auction' : 'Pick a franchise to start'}</button>
      </div></div>
    </div>
  );
}

function Play({ game, onLeave }: { game: DynastyGame; onLeave: () => void }) {
  const view = useSyncExternalStore(game.subscribe, game.getView);
  const l = view.league;
  const [player, setPlayer] = useState<string | null>(null);
  const [match, setMatch] = useState<Fixture | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [tab, setTab] = useState<HubTab>('home');
  const [menu, setMenu] = useState(false);
  const [past, setPast] = useState(false);
  const [copied, setCopied] = useState('');
  const stage = `${l.season}|${l.phase}`;
  useEffect(() => { window.scrollTo(0, 0); setPast(false); }, [stage, tab]);
  const live = view.live && view.live.phase !== 'complete' && view.auction;
  const data = game.gameData();

  const body = view.broadcast ? <LivePlayoff match={view.broadcast} game={game} onScorecard={setMatch} /> : view.live?.rtm ? <MatchCard game={game} view={view} /> : live
    ? <Auction g={{ ...view.auction!, leave: onLeave }} />
    : past ? <div className="dyn-page"><button className="btn btn-line" onClick={() => setPast(false)}>Back</button><History view={view} onPlayer={setPlayer} /></div>
      : l.phase === 'auction' ? (view.live ? <AuctionSummary game={game} view={view} onPlayer={setPlayer} /> : <PreAuction game={game} view={view} onPlayer={setPlayer} />)
        : l.phase === 'draft' ? <ExpansionDraft game={game} view={view} onPlayer={setPlayer} />
        : l.phase === 'offseason' ? <Offseason game={game} view={view} onPlayer={setPlayer} />
          : l.phase === 'recap' ? <Recap game={game} view={view} onPlayer={setPlayer} onMatch={setMatch} onTeam={setTeam} onHistory={() => setPast(true)} />
            : <Hub game={game} view={view} tab={tab} setTab={(t) => { game.hush(); setTab(t); }} onPlayer={setPlayer} onMatch={setMatch} onTeam={setTeam} />;
  const text = () => makeExport(l, view.live, new Date().toISOString());
  return (
    <GameDataContext.Provider value={data}>
      {!live && (
        <header className="bar dyn-bar" style={teamStyle(l.userTeam)}>
          <Paddle id={l.userTeam} size="s" /><span className="dyn-title"><strong>{l.name}</strong><small>{l.season}, {PHASE[l.phase]}</small></span>
          <span className={`save save-${view.save.state}`} role="status">{view.save.state === 'saving' ? 'Saving' : view.save.state === 'saved' ? 'Saved' : 'Not saved'}</span>
          {view.broadcast ? <button className="btn btn-quiet" onClick={game.leaveBroadcast}>Back</button> :
            <button className="btn btn-quiet" onClick={() => setMenu(true)}>Menu</button>}
        </header>
      )}
      {(view.save.state === 'failed' || view.save.state === 'conflict') && <div className="banner banner-warn" role="alert"><span>{view.save.text}</span>{view.save.state === 'conflict' ? <button className="btn btn-line" onClick={() => location.reload()}>Reload</button> : <button className="btn btn-line" onClick={() => setMenu(true)}>Export</button>}</div>}
      {view.message && !live && <p key={view.message.id} className={`toast toast-${view.message.tone}`} role="status">{view.message.text}</p>}
      {body}
      {team && !live && <TeamPage l={l} id={team} onClose={() => setTeam(null)} onPlayer={setPlayer} />}
      {player && <PlayerDialog game={game} l={l} id={player} onClose={() => setPlayer(null)} />}
      {match && <Scorecard l={l} f={match} onClose={() => setMatch(null)} />}
      {menu && (
        <Dialog title={l.name} onClose={() => { setMenu(false); setCopied(''); }}>
          <p>Saved after every match and decision. Seed <code>{l.seed}</code>.</p>
          <div className="menu">
            <button className="btn btn-line" onClick={() => { setMenu(false); setPast(true); }}>History, records and rules</button>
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
