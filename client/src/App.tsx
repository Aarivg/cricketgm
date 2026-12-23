import { leagueURL, readLeagueRoute } from './dynasty/routes.ts';
import { Suspense, lazy, useRef, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { TEAMS } from '../../shared/data.ts';
import { NAME_MAX } from '../../shared/protocol.ts';
import type { PaceId, TeamId } from '../../shared/types.ts';
import { Auction } from './Auction.tsx';
import { Home } from './Home.tsx';
import { Lobby } from './Lobby.tsx';
import { Results } from './Results.tsx';
import { RoomClient, forgetSeat, lastSeat, thisTabSeat } from './room.ts';
import { SoloGame, savedSolo } from './solo.ts';
import { SOLO_ONLY, store } from './util.ts';

const codeInUrl = () => (SOLO_ONLY ? null : /^\/room\/([A-Za-z0-9]{5})\/?$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null);
const go = (path: string) => { if (!SOLO_ONLY && location.pathname !== path) history.pushState(null, '', path); };

/** Loaded on demand, so the single auction and rooms don't download the dynasty data. */
const DynastyApp = lazy(() => import('./dynasty/DynastyApp.tsx').then((m) => ({ default: m.DynastyApp })));

const OPEN_KEY = 'paddleup.dynasty.open';
function dynastyAt(): { id: string | null } | null {
  const route = readLeagueRoute(location, SOLO_ONLY);
  if (route || !SOLO_ONLY || location.hash) return route;
  const saved = store.get('session', OPEN_KEY);
  return saved === null ? null : { id: saved || null };
}
function markDynasty(at: { id: string | null } | null): void {
  if (SOLO_ONLY) store.set('session', OPEN_KEY, at ? at.id ?? '' : null);
  const route = readLeagueRoute(location, SOLO_ONLY);
  // Resuming an existing link must preserve its page and browser history state.
  if (at && route?.id === at.id) return;
  history.replaceState(null, '', at ? leagueURL(SOLO_ONLY, at.id) : SOLO_ONLY ? location.href.split('#')[0]! : '/');
}

type Session = { kind: 'solo'; game: SoloGame } | { kind: 'room'; client: RoomClient } | null;

export function App() {
  const [session, setSession] = useState<Session>(null);
  const [name, setNameState] = useState(() => store.get('local', 'paddleup.name') ?? '');
  const [teamId, setTeam] = useState<TeamId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urlCode, setUrlCode] = useState(codeInUrl);
  const [dynasty, setDynasty] = useState(() => dynastyAt() ?? (codeInUrl() || savedSolo() ? null : { id: null }));
  const active = useRef(dynasty?.id);
  const markOpen = useCallback((id: string | null) => {
    active.current = id;
    markDynasty({ id });
  }, []);
  const setName = (n: string) => { setNameState(n); store.set('local', 'paddleup.name', n.trim() || null); };

  const toHome = useCallback((message: string | null = null) => { setSession(null); setUrlCode(null); setError(message); go('/'); }, []);
  const openRoom = useCallback((entry: ConstructorParameters<typeof RoomClient>[0], as: string) => {
    setError(null);
    setSession({ kind: 'room', client: new RoomClient(entry, as, (code) => { setUrlCode(code); go(`/room/${code}`); }) });
  }, []);
  const startSolo = useCallback((me: TeamId, from: ConstructorParameters<typeof SoloGame>[1]) => {
    const game = new SoloGame(me, from, () => { setSession(null); setTeam(me); });
    setSession({ kind: 'solo', game });
    game.start();
  }, []);

  // A refresh inside a room goes straight back to the same seat.
  useEffect(() => {
    const code = codeInUrl();
    const seat = code && thisTabSeat(code);
    if (code && seat) openRoom({ type: 'rejoin', code, token: seat.token }, seat.name);
  }, [openRoom]);
  useEffect(() => {
    const onPop = () => {
      const route = readLeagueRoute(location, SOLO_ONLY);
      if (route && route.id === active.current) return;
      if (SOLO_ONLY && !route && !active.current) return;
      if (session?.kind === 'room') session.client.dispose();
      if (session?.kind === 'solo') session.game.stop();
      location.reload();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [session]);

  if (dynasty) return <Suspense fallback={<main className="message"><p role="status">Loading Cricket GM…</p></main>}><DynastyApp openId={dynasty.id} onOpen={markOpen} onExit={() => { active.current = undefined; markDynasty(null); setDynasty(null); }} /></Suspense>;
  if (session?.kind === 'solo') return <SoloScreen game={session.game} />;
  if (session?.kind === 'room') return <RoomScreen client={session.client} onHome={toHome} />;
  if (urlCode) {
    return <Invite code={urlCode} name={name} setName={setName} onHome={() => toHome()}
      onJoin={() => openRoom({ type: 'join', code: urlCode, name }, name)}
      onReclaim={(token, as) => openRoom({ type: 'rejoin', code: urlCode, token }, as)} />;
  }
  const saved = savedSolo();
  return (
    <Home name={name} setName={setName} team={teamId} setTeam={setTeam} error={error}
      resumable={saved?.me ?? null} onResumeSolo={() => { if (saved) startSolo(saved.me, { state: saved.state }); }}
      onDynasty={() => { markOpen(null); setDynasty({ id: null }); }}
      onSolo={(pace: PaceId, breaks: boolean) => { if (teamId) startSolo(teamId, { pace, breaks }); }}
      onCreate={() => openRoom({ type: 'create', name, teamId }, name)}
      onJoin={(code) => openRoom({ type: 'join', code, name }, name)} />
  );
}

function SoloScreen({ game }: { game: SoloGame }) {
  const g = useSyncExternalStore(game.subscribe, game.getView);
  return g.auction.phase === 'complete' ? <Results g={g} /> : <Auction g={g} />;
}

function RoomScreen({ client, onHome }: { client: RoomClient; onHome: (message?: string | null) => void }) {
  const view = useSyncExternalStore(client.subscribe, client.getView);
  if (view.status === 'ended') return <Message title="You are not in this room" text={view.ended!.message} action="Back to home" onAction={() => onHome()} />;
  if (!view.room) return <Message title="Connecting" text="Opening the room." action="Cancel" onAction={() => { client.dispose(); onHome(); }} />;
  if (view.room.phase === 'lobby') return <Lobby client={client} view={view} onLeave={() => { client.leave(); onHome(); }} />;
  const g = client.gameView(() => onHome())!;
  return view.room.phase === 'results' ? <Results g={g} /> : <Auction g={g} />;
}

function Message({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return <main className="message"><h1>{title}</h1><p role="status">{text}</p><button className="btn btn-main" onClick={onAction}>{action}</button></main>;
}

function Invite({ code, name, setName, onJoin, onReclaim, onHome }: {
  code: string; name: string; setName: (n: string) => void; onJoin: () => void; onReclaim: (token: string, name: string) => void; onHome: () => void;
}) {
  const [seat, setSeat] = useState(() => lastSeat(code));
  return (
    <main className="message">
      <h1>Join room <span className="room-code">{code}</span></h1>
      {seat && (
        <div className="banner">
          <span>You were here as {seat.name}{seat.teamId ? `, running ${TEAMS.get(seat.teamId)?.name}` : ''}.</span>
          <button className="btn btn-line" onClick={() => onReclaim(seat.token, seat.name)}>Take that seat back</button>
          <button className="btn btn-quiet" onClick={() => { forgetSeat(code); setSeat(null); }}>Forget it</button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); onJoin(); }}>
        <label className="field"><span>Display name</span><input autoFocus value={name} maxLength={NAME_MAX} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn btn-main btn-wide" disabled={!name.trim()}>Join room</button>
      </form>
      <button className="btn btn-quiet" onClick={onHome}>Go to home instead</button>
    </main>
  );
}
