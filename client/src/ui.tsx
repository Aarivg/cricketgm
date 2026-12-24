import { PlayerLink } from './dynasty/LeagueLinks.tsx';
import { createContext, useContext, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { brand, DATASET, RULES, player, team } from '../../shared/data.ts';
import { rosterOf } from '../../shared/engine.ts';
import { formatCr } from '../../shared/money.ts';
import type { PaceId, Role, SquadLimits, TeamId, TeamState } from '../../shared/types.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL } from '../../shared/types.ts';

/** What the auction screens need to know about a player, whichever game it comes from. */
export interface PlayerCard { id: string; name: string; role: Role; overseas: boolean; country: string; rating: number; tags: string[]; facts: [string, string][] }
/** Where the auction screens get names and squads. The standalone game and each dynasty provide their own. */
export interface GameData {
  lineup?: import('../../shared/strength.ts').XiRules;
  label: string; note: string;
  player(id: string): PlayerCard;
  setName(id: string): string;
  roster(t: TeamState): { playerId: string; price: number; retained: boolean }[];
  ownerNote(id: TeamId): string;
  targets: Record<Role, number>;
  /** Batting and bowling skill, where the game knows them. Otherwise team strength estimates them from role and rating. */
  skills?(id: string): { bat: number; bowl: number };
}
export const STANDALONE: GameData = {
  label: DATASET.label, note: ', simulated bidding',
  player: (id) => {
    const p = player(id);
    return { ...p, tags: [p.capped ? 'Capped' : 'Uncapped'], facts: [[p.country, p.style]] };
  },
  setName: (id) => DATASET.sets.find((s) => s.id === id)!.name,
  roster: rosterOf,
  ownerNote: (id) => team(id).style.toLowerCase(),
  targets: RULES.scoring.balanceTargets,
};
export const GameDataContext = createContext<GameData>(STANDALONE);
export const useGameData = () => useContext(GameDataContext);

export const teamStyle = (id: TeamId): CSSProperties => {
  const t = brand(id);
  return { '--team': t.color, '--team-ink': t.ink } as CSSProperties;
};

/** A bidding paddle in franchise colours with the abbreviation on its face. */
export function Paddle({ id, size = 'm' }: { id: TeamId; size?: 's' | 'm' | 'l' }) {
  return <span className={`paddle paddle-${size}`} style={teamStyle(id)}><span className="paddle-face">{id}</span><span className="paddle-grip" /></span>;
}

export function Origin({ p }: { p: { overseas: boolean } }) {
  return p.overseas
    ? <span className="tag tag-os"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M15 7.2 9.6 5.9 6.4 1H4.8l1.5 4.6-3.1-.3L1.8 3.5H.7l.8 3.7-.8 3.7h1.1l1.4-1.8 3.1-.3L4.8 13.4h1.6l3.2-4.9L15 7.2Z" fill="currentColor" /></svg>Overseas</span>
    : <span className="tag">Domestic</span>;
}

export function Dialog({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'dialog dialog-wide' : 'dialog'} aria-labelledby="dialog-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-in">
        <header className="dialog-head"><h2 id="dialog-title">{title}</h2><button className="btn btn-quiet" onClick={onClose}>Close</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function GameSettings({ pace, breaks, disabled, onChange }: { pace: PaceId; breaks: boolean; disabled?: boolean; onChange: (pace: PaceId, breaks: boolean) => void }) {
  return (
    <div className="settings">
      <fieldset className="segmented" disabled={disabled}>
        <legend>Clock speed</legend>
        {(Object.keys(RULES.paces) as PaceId[]).map((id) => (
          <label key={id}>
            <input type="radio" name="pace" checked={pace === id} onChange={() => onChange(id, breaks)} />
            <span>{RULES.paces[id].label}<small>{RULES.paces[id].openMs / 1000}s a lot</small></span>
          </label>
        ))}
      </fieldset>
      <label className="check">
        <input type="checkbox" checked={breaks} disabled={disabled} onChange={(e) => onChange(pace, e.target.checked)} />
        <span>Break between sets<small>Stops after each set so everyone can review squads.</small></span>
      </label>
    </div>
  );
}

export function Roster({ state, highlight }: { state: TeamState; highlight?: ReadonlySet<string> }) {
  const data = useGameData();
  const rows = data.roster(state).map((r) => ({ ...r, p: data.player(r.playerId) }));
  return (
    <div className="roster">
      {ROLES.map((role) => {
        const list = rows.filter((r) => r.p.role === role).sort((a, b) => b.p.rating - a.p.rating);
        return (
          <section key={role}>
            <h3>{list.length === 1 ? ROLE_LABEL[role] : ROLE_PLURAL[role]} <span className="count">{list.length}</span></h3>
            {list.length === 0 && <p className="muted">None yet</p>}
            <ul>
              {list.map((r) => (
                <li key={r.playerId}>
                  <span className="r-rating" title="Rating">{r.p.rating}</span>
                  <span className="r-name"><PlayerLink id={r.p.id}>{r.p.name}</PlayerLink>{r.p.overseas && <abbr title={`Overseas, ${r.p.country}`}>OS</abbr>}{highlight?.has(r.playerId) && <span className="r-xi"> XI</span>}</span>
                  <span className={r.retained ? 'r-price muted' : 'r-price'}>{r.retained ? 'Kept' : 'Won'} {formatCr(r.price)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function TeamFacts({ state, limits = RULES }: { state: Pick<TeamState, 'purse' | 'squadCount' | 'overseasCount'>; limits?: Pick<SquadLimits, 'maxSquad' | 'maxOverseas'> }) {
  return (
    <dl className="facts">
      <div><dt>Purse left</dt><dd>{formatCr(state.purse)}</dd></div>
      <div><dt>Squad</dt><dd>{state.squadCount} of {limits.maxSquad}</dd></div>
      <div><dt>Overseas</dt><dd>{state.overseasCount} of {limits.maxOverseas}</dd></div>
    </dl>
  );
}

export const DataNotice = () => (
  <p className="data-note"><strong>{DATASET.official ? `Official data, ${DATASET.asOf}` : DATASET.label}</strong> {DATASET.notice}</p>
);
