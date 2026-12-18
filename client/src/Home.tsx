import { useRef, useState, type KeyboardEvent } from 'react';
import { DATASET, RULES, TEAMS } from '../../shared/data.ts';
import { croreDigits, formatCr } from '../../shared/money.ts';
import { NAME_MAX } from '../../shared/protocol.ts';
import type { PaceId, TeamId } from '../../shared/types.ts';
import { DataNotice, Dialog, GameSettings, Paddle, teamStyle } from './ui.tsx';
import { SOLO_ONLY } from './util.ts';

interface Props {
  name: string; setName: (n: string) => void;
  team: TeamId | null; setTeam: (t: TeamId) => void;
  error: string | null;
  resumable: TeamId | null; onResumeSolo: () => void;
  onSolo: (pace: PaceId, breaks: boolean) => void;
  onDynasty: () => void;
  onCreate: () => void; onJoin: (code: string) => void;
}

export function Home(p: Props) {
  const [dialog, setDialog] = useState<'solo' | 'join' | null>(null);
  const [pace, setPace] = useState<PaceId>('standard');
  const [breaks, setBreaks] = useState(true);
  const [code, setCode] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  const withName = (go: () => void) => {
    if (p.name.trim()) { setHint(null); go(); return; }
    setHint('Enter a display name so others know who is bidding.');
    nameRef.current?.focus();
  };
  const withTeam = (go: () => void) => {
    if (p.team) { setHint(null); go(); return; }
    setHint('Pick a franchise first.');
    grid.current?.querySelector<HTMLElement>('[role=radio]')?.focus();
  };
  const arrows = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const ids = DATASET.teams.map((t) => t.id);
    const at = p.team ? ids.indexOf(p.team) : step > 0 ? -1 : 0;
    const id = ids[(at + step + ids.length) % ids.length]!;
    p.setTeam(id);
    grid.current?.querySelector<HTMLElement>(`[data-id=${id}]`)?.focus();
  };
  const chosen = p.team ? TEAMS.get(p.team) : null;

  return (
    <div className="home">
      <header className="home-head">
        <h1 className="wordmark">Paddle Up</h1>
        <p>Run a franchise through the {DATASET.season} mini-auction. {DATASET.sets.reduce((n, s) => n + s.playerIds.length, 0)} players, nine rivals.</p>
      </header>
      {p.resumable && (
        <div className="banner"><span>Your solo auction as {TEAMS.get(p.resumable)?.name} is paused.</span><button className="btn btn-line" onClick={p.onResumeSolo}>Continue it</button></div>
      )}
      <section className="dyn-card">
        <div><h2>Dynasty</h2><p>Redo the real 2027 mini-auction, then run your franchise for years: seasons, playoffs, retentions and mega auctions.</p></div>
        <button className="btn btn-main" onClick={p.onDynasty}>Play dynasty</button>
      </section>
      <main>
        <h2 id="pick">Single auction</h2>
        <p className="muted">One auction with the 99 strongest players on the real list, solo or with friends. Pick a franchise to start.</p>
        <div className="team-grid" role="radiogroup" aria-labelledby="pick" ref={grid} onKeyDown={arrows}>
          {DATASET.teams.map((t, i) => {
            const on = p.team === t.id;
            const open = RULES.maxSquad - t.retained.length;
            return (
              <button key={t.id} data-id={t.id} role="radio" aria-checked={on} tabIndex={on || (!p.team && i === 0) ? 0 : -1}
                className="team-card" style={teamStyle(t.id)} onClick={() => { p.setTeam(t.id); setHint(null); }}
                aria-label={`${t.name}, purse ${formatCr(t.purse)}, ${t.retained.length} retained, ${open} open slots`}>
                <span className="team-card-top"><Paddle id={t.id} size="s" /><span className="team-purse"><small>₹</small>{croreDigits(t.purse)}<small> Cr</small></span></span>
                <span className="team-name">{t.name}</span>
                <span className="team-meta"><span>{t.retained.length} retained</span><span>{open} open</span></span>
                {on && <span className="team-on">Your pick</span>}
              </button>
            );
          })}
        </div>
      </main>
      <div className="dock">
        <div className="dock-in">
          {(hint ?? p.error) && <p className="dock-hint" role="alert">{hint ?? p.error}</p>}
          {!SOLO_ONLY && (
            <label className="field"><span>Display name</span>
              <input ref={nameRef} value={p.name} maxLength={NAME_MAX} autoComplete="nickname" placeholder="For rooms only" onChange={(e) => p.setName(e.target.value)} />
            </label>
          )}
          <div className="dock-actions">
            <button className="btn btn-main" onClick={() => withTeam(() => setDialog('solo'))}>Play solo</button>
            {!SOLO_ONLY && <button className="btn btn-line" onClick={() => withName(p.onCreate)}>Create room</button>}
            {!SOLO_ONLY && <button className="btn btn-line" onClick={() => withName(() => setDialog('join'))}>Join room</button>}
          </div>
        </div>
      </div>
      <DataNotice />
      {dialog === 'solo' && chosen && (
        <Dialog title={`Play solo as ${chosen.name}`} onClose={() => setDialog(null)}>
          <p>You start with {formatCr(chosen.purse)} and {RULES.maxSquad - chosen.retained.length} open slots. Nine AI teams bid against you.</p>
          <GameSettings pace={pace} breaks={breaks} onChange={(a, b) => { setPace(a); setBreaks(b); }} />
          <button className="btn btn-main btn-wide" autoFocus onClick={() => p.onSolo(pace, breaks)}>Start auction</button>
        </Dialog>
      )}
      {dialog === 'join' && (
        <Dialog title="Join a room" onClose={() => setDialog(null)}>
          <form onSubmit={(e) => { e.preventDefault(); p.onJoin(code); }}>
            <label className="field field-code"><span>Room code</span>
              <input autoFocus value={code} maxLength={5} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
            </label>
            <p className="muted">Five characters. Ask the host, or open the link they sent.</p>
            <button className="btn btn-main btn-wide" disabled={code.length !== 5}>Join room</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
