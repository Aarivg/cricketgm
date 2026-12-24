import { Mentions, PlayerLink, TeamLink } from './dynasty/LeagueLinks.tsx';
import { useMemo } from 'react';
import { strengthRanks, teamStrength, type TeamStrength } from '../../shared/strength.ts';
import type { PublicAuction } from '../../shared/engine.ts';
import type { TeamId } from '../../shared/types.ts';
import { Paddle, teamStyle, useGameData } from './ui.tsx';

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const fmt = (n: number) => n.toFixed(1);
const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0.0');

export interface SaleEffect { teamId: TeamId; playerId: string; before: TeamStrength; after: TeamStrength; rankBefore: number; rankAfter: number }
export interface Strengths { strengths: Record<TeamId, TeamStrength>; ranks: Record<TeamId, number>; last: SaleEffect | null; lastByTeam: Record<TeamId, SaleEffect> }

/**
 * Every franchise's overall during an auction, from its squad as it stands. Recomputed after every sale. For each team's
 * latest buy, also its overall without him, so the screen can show what each buy changed.
 */
export function useStrengths(a: PublicAuction): Strengths {
  const { roster, player, skills, lineup } = useGameData();
  const sold = a.history.filter((h) => h.status === 'sold').length;
  return useMemo(() => {
    const ids = Object.keys(a.teams);
    const squadOf = (t: TeamId, without?: string) => roster(a.teams[t]!).filter((x) => x.playerId !== without).map((x) => {
      const p = player(x.playerId), s = skills?.(x.playerId);
      return { id: p.id, role: p.role, overseas: p.overseas, rating: p.rating, ...(s ?? {}) };
    });
    const strengths = Object.fromEntries(ids.map((t) => [t, teamStrength(squadOf(t), lineup)]));
    const ranks = strengthRanks(strengths);
    const lastByTeam: Record<TeamId, SaleEffect> = {};
    let last: SaleEffect | null = null;
    for (const h of [...a.history].reverse()) {
      if (h.status !== 'sold' || !h.teamId || lastByTeam[h.teamId] || !(h.teamId in a.teams)) continue;
      const before = teamStrength(squadOf(h.teamId, h.playerId), lineup);
      const rankBefore = strengthRanks({ ...strengths, [h.teamId]: before })[h.teamId]!;
      const e = { teamId: h.teamId, playerId: h.playerId, before, after: strengths[h.teamId]!, rankBefore, rankAfter: ranks[h.teamId]! };
      lastByTeam[h.teamId] = e;
      last ??= e;
    }
    return { strengths, ranks, last, lastByTeam };
    // Squads only change when a player is sold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sold, a.history.length, Object.keys(a.teams).length]);
}

/** One team's overall with its sub-scores. */
export function StrengthLine({ s, rank, of }: { s: TeamStrength; rank: number; of: number }) {
  return (
    <p className="strength-line">
      <span className="so"><strong>{fmt(s.overall)}</strong> overall</span>
      <span>{ordinal(rank)} of {of}</span>
      <span>Batting {fmt(s.batting)}</span><span>Bowling {fmt(s.bowling)}</span><span>Depth {fmt(s.depth)}</span>
      {!s.complete && <span className="muted">XI not complete yet: gaps count as replacement players</span>}
    </p>
  );
}

/** All franchises by overall, with the change from each one's latest buy. */
export function StrengthBoard({ st, me, onTeam, name }: { st: Pick<Strengths, 'strengths' | 'ranks'> & Partial<Pick<Strengths, 'lastByTeam'>>; me: TeamId | null; onTeam?: (id: TeamId) => void; name?: (playerId: string) => string }) {
  const order = Object.keys(st.strengths).sort((a, b) => st.ranks[a]! - st.ranks[b]!);
  const n = order.length;
  return (
    <div className="strength">
      {me && st.ranks[me] && <p className="strength-me">Your overall <strong>{fmt(st.strengths[me]!.overall)}</strong> is {ordinal(st.ranks[me]!)} of {n}<Mentions>{st.ranks[me] === 1 ? ', the best in the league' : `, ${fmt(st.strengths[order[0]!]!.overall - st.strengths[me]!.overall)} behind ${order[0]}`}</Mentions>.</p>}
      <div className="scroll"><table className="stats card strength-table">
        <thead><tr><th>#</th><th>Team</th><th>Overall</th><th>Bat</th><th>Bowl</th><th>Depth</th>{st.lastByTeam && <th>Last buy</th>}</tr></thead>
        <tbody>{order.map((id) => {
          const s = st.strengths[id]!, e = st.lastByTeam?.[id];
          const d = e ? e.after.overall - e.before.overall : 0;
          return (
            <tr key={id} className={id === me ? 'mine' : ''}>
              <td>{st.ranks[id]}</td>
              <td>{onTeam ? <TeamLink id={id} className="linkish team-code" style={teamStyle(id)} onClick={() => onTeam(id)}>{id}</TeamLink> : <span className="team-code" style={teamStyle(id)}><TeamLink id={id}>{id}</TeamLink></span>}</td>
              <td><strong>{fmt(s.overall)}</strong>{!s.complete && <span className="muted" title="XI not complete yet"> *</span>}</td>
              <td>{fmt(s.batting)}</td><td>{fmt(s.bowling)}</td><td>{fmt(s.depth)}</td>
              {st.lastByTeam && <td>{e ? <span className={d > 0 ? 'delta up' : d < 0 ? 'delta down' : 'delta'}>{signed(d)}{name ? <small><PlayerLink id={e.playerId}>{name(e.playerId)}</PlayerLink></small> : null}</span> : <span className="muted">-</span>}</td>}
            </tr>
          );
        })}</tbody>
      </table></div>
      {order.some((id) => !st.strengths[id]!.complete) && <p className="muted">* Cannot field a full lawful XI yet; the gaps count as replacement players rated 55.</p>}
    </div>
  );
}

/** What the sale just made did to the buyer. */
export function SaleNote({ e, name }: { e: SaleEffect; name: string }) {
  const d = e.after.overall - e.before.overall;
  return (
    <p className="sale-effect" role="status">
      <TeamLink id={e.teamId} className="club-badge"><Paddle id={e.teamId} size="s" /></TeamLink> <PlayerLink id={e.playerId}>{name}</PlayerLink> takes <TeamLink id={e.teamId}>{e.teamId}</TeamLink> from {fmt(e.before.overall)} to <strong>{fmt(e.after.overall)}</strong> ({signed(d)})
      {e.rankAfter !== e.rankBefore ? `, ${ordinal(e.rankBefore)} to ${ordinal(e.rankAfter)}` : `, still ${ordinal(e.rankAfter)}`}.
    </p>
  );
}
