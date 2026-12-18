/** Final scores. A pure function of the rosters, so every client and the server get the same table. */
import { RULES, TEAM_IDS, player, team } from './data.ts';
import { rosterOf, type PublicAuction } from './engine.ts';
import { marketValue } from './quick.ts';
import { formatCr } from './money.ts';
import { hash } from './rng.ts';
import type { Player, Role, TeamId } from './types.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL } from './types.ts';

export interface ScorePart { key: 'quality' | 'gain' | 'balance' | 'depth' | 'value'; label: string; points: number; max: number; detail: string }
export interface TeamResult {
  rank: number; teamId: TeamId;
  /** Out of 100, one decimal, held as tenths to keep sums exact. */
  scoreTenths: number;
  parts: ScorePart[]; strengths: string[]; gaps: string[];
  xi: string[]; xiOverseas: number; xiComplete: boolean;
  roleCounts: Record<Role, number>;
  squadCount: number; overseasCount: number; purse: number; spent: number; boughtCount: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const byRating = (a: Player, b: Player) => b.rating - a.rating || a.id.localeCompare(b.id);

/**
 * Highest-rated XI with at most four overseas players and sensible role ranges.
 * Dynamic programming over (players picked, overseas picked), so it is exact rather than greedy.
 */
export function suggestXI(squad: Player[]): { xi: Player[]; complete: boolean } {
  type Cell = { sum: number; picks: Player[] };
  const limit = RULES.xiOverseasLimit;
  const run = (ranges: Record<Role, [number, number]>): Player[] | null => {
    let table = new Map<string, Cell>([['0,0', { sum: 0, picks: [] }]]);
    for (const role of ROLES) {
      const home = squad.filter((p) => p.role === role && !p.overseas).sort(byRating);
      const away = squad.filter((p) => p.role === role && p.overseas).sort(byRating);
      const [lo, hi] = ranges[role];
      const next = new Map<string, Cell>();
      for (const [key, cell] of table) {
        const [n, o] = key.split(',').map(Number) as [number, number];
        for (let a = 0; a <= Math.min(away.length, limit - o); a++) for (let h = 0; h <= home.length; h++) {
          const k = a + h;
          if (k < lo || k > hi || n + k > 11) continue;
          const picks = [...away.slice(0, a), ...home.slice(0, h)];
          const sum = cell.sum + picks.reduce((t, p) => t + p.rating, 0);
          const at = `${n + k},${o + a}`;
          const old = next.get(at);
          if (!old || sum > old.sum) next.set(at, { sum, picks: [...cell.picks, ...picks] });
        }
      }
      table = next;
    }
    let best: Cell | null = null;
    for (let o = 0; o <= limit; o++) {
      const c = table.get(`11,${o}`);
      if (c && (!best || c.sum > best.sum)) best = c;
    }
    return best?.picks ?? null;
  };
  const proper = run(RULES.scoring.xiRoles);
  if (proper) return { xi: proper, complete: true };
  // Not enough players in some role: show the best legal-overseas side available and flag it.
  const xi: Player[] = [];
  for (const p of [...squad].sort(byRating)) {
    if (xi.length < 11 && (!p.overseas || xi.filter((q) => q.overseas).length < limit)) xi.push(p);
  }
  return { xi, complete: false };
}

function scoreTeam(a: Pick<PublicAuction, 'teams'>, teamId: TeamId): Omit<TeamResult, 'rank'> {
  const { weights, quality, gain, depth, balanceTargets } = RULES.scoring;
  const t = a.teams[teamId]!;
  const squad = rosterOf(t).map((r) => player(r.playerId));
  const roleCounts = Object.fromEntries(ROLES.map((r) => [r, squad.filter((p) => p.role === r).length])) as Record<Role, number>;

  const { xi, complete } = suggestXI(squad);
  const xiIds = new Set(xi.map((p) => p.id));
  const xiAvg = xi.reduce((s, p) => s + p.rating, 0) / 11; // an empty place counts as zero
  const qualityShare = clamp01((xiAvg - quality.floor) / (quality.ceiling - quality.floor));

  const fills = ROLES.map((r) => Math.min(1, roleCounts[r] / balanceTargets[r]));
  const balanceShare = avg(fills) * (complete ? 1 : 0.8);

  const bench = squad.filter((p) => !xiIds.has(p.id)).sort(byRating).slice(0, depth.benchSize);
  const benchAvg = bench.reduce((s, p) => s + p.rating, 0) / depth.benchSize;
  const depthShare = clamp01((benchAvg - depth.floor) / (depth.ceiling - depth.floor));

  // Real squads start unequal, so part of the score is how far the best fifteen have come since the retentions.
  const core = (ps: readonly Player[]) => { const top = [...ps].sort(byRating).slice(0, gain.players); return (top.reduce((s, p) => s + p.rating, 0) + (gain.players - top.length) * gain.emptyRating) / gain.players; };
  const before = core(team(teamId).retained.map((r) => player(r.playerId))), after = core(squad);
  const gainShare = clamp01((after - before) / gain.full);

  const spent = t.bought.reduce((s, b) => s + b.price, 0);
  const worth = t.bought.reduce((s, b) => s + marketValue(player(b.playerId)), 0);
  // Paying exactly model value earns half. Getting 1.5x value or better earns all of it.
  const valueShare = spent ? clamp01(worth / spent - 0.5) : 0;

  const tenths = (share: number, max: number) => Math.round(share * max * 10);
  const raw: [ScorePart['key'], string, number, number, string][] = [
    ['quality', 'Roster quality', qualityShare, weights.quality, `Suggested XI averages ${xiAvg.toFixed(1)}`],
    ['gain', 'Auction gain', gainShare, weights.gain, `Best ${gain.players} went from ${before.toFixed(1)} to ${after.toFixed(1)}`],
    ['balance', 'Role balance', balanceShare, weights.balance, ROLES.map((r) => `${roleCounts[r]}/${balanceTargets[r]} ${ROLE_PLURAL[r].toLowerCase()}`).join(', ')],
    ['depth', 'Depth', depthShare, weights.depth, `Next ${depth.benchSize} players average ${benchAvg.toFixed(1)}`],
    ['value', 'Auction value', valueShare, weights.value, spent ? `Paid ${formatCr(spent)} for players the model values at ${formatCr(worth)}` : 'No players bought'],
  ];
  const parts = raw.map(([key, label, share, max, detail]) => ({ key, label, points: tenths(share, max) / 10, max, detail }));
  const scoreTenths = raw.reduce((s, [, , share, max]) => s + tenths(share, max), 0);

  const strengths: string[] = [];
  const gaps: string[] = [];
  const top = [...squad].sort(byRating)[0];
  const roleAvg = (r: Role) => avg(squad.filter((p) => p.role === r).sort(byRating).slice(0, RULES.scoring.xiRoles[r][0] + 1).map((p) => p.rating));
  const ranked = ROLES.filter((r) => roleCounts[r] > 0).sort((x, y) => roleAvg(y) - roleAvg(x));
  if (top) strengths.push(`${top.name} (${top.rating}) leads the side as ${ROLE_LABEL[top.role].toLowerCase()}`);
  if (ranked[0]) strengths.push(`${ROLE_PLURAL[ranked[0]]} are the strongest group, front-line average ${roleAvg(ranked[0]).toFixed(0)}`);
  if (balanceShare === 1) strengths.push('Every role is covered to target');
  if (depthShare >= 0.6) strengths.push(`Strong cover: the next ${depth.benchSize} players average ${benchAvg.toFixed(0)}`);
  if (valueShare >= 0.65) strengths.push(`Shopped well: ${formatCr(worth)} of players for ${formatCr(spent)}`);

  for (const r of ROLES) {
    const short = balanceTargets[r] - roleCounts[r];
    if (short > 0) gaps.push(`Short of ${short} ${(short === 1 ? ROLE_LABEL[r] : ROLE_PLURAL[r]).toLowerCase()}`);
  }
  if (!complete) gaps.push('Cannot field a balanced XI from this squad');
  const weak = ranked[ranked.length - 1];
  if (weak && roleAvg(weak) < 74) gaps.push(`${ROLE_PLURAL[weak]} are the weakest group, front-line average ${roleAvg(weak).toFixed(0)}`);
  if (squad.length < RULES.maxSquad - 2) gaps.push(`${RULES.maxSquad - squad.length} squad places left empty`);
  if (depthShare < 0.35) gaps.push('Thin bench if injuries hit');
  if (spent && valueShare < 0.35) gaps.push(`Overpaid: ${formatCr(spent)} for players the model values at ${formatCr(worth)}`);
  if (t.purse >= 800) gaps.push(`${formatCr(t.purse)} left unspent`);
  if (!gaps.length) gaps.push('No clear gaps');

  return {
    teamId, scoreTenths, parts, strengths: strengths.slice(0, 4), gaps: gaps.slice(0, 4),
    xi: xi.map((p) => p.id), xiOverseas: xi.filter((p) => p.overseas).length, xiComplete: complete,
    roleCounts, squadCount: squad.length, overseasCount: squad.filter((p) => p.overseas).length,
    purse: t.purse, spent, boughtCount: t.bought.length,
  };
}

/** All teams, best first. Ties go to the higher quality score, then the larger purse left, then team id. */
export function scoreAuction(a: Pick<PublicAuction, 'teams'>): TeamResult[] {
  const q = (r: Omit<TeamResult, 'rank'>) => r.parts[0]!.points;
  return TEAM_IDS.map((id) => scoreTeam(a, id))
    .sort((x, y) => y.scoreTenths - x.scoreTenths || q(y) - q(x) || y.purse - x.purse || x.teamId.localeCompare(y.teamId))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

export const formatScore = (tenths: number) => (tenths / 10).toFixed(1);

export function shareText(results: TeamResult[], teamId: TeamId, url: string): string {
  const me = results.find((r) => r.teamId === teamId)!;
  const name = (id: TeamId) => team(id).name;
  return [
    `I finished #${me.rank} of ${results.length} as ${name(teamId)} in a 2027 mini-auction sim: ${formatScore(me.scoreTenths)}/100`,
    me.parts.map((p) => `${p.label} ${p.points}/${p.max}`).join(', '),
    `Bought ${me.boughtCount} for ${formatCr(me.spent)}, ${formatCr(me.purse)} left`,
    `Top three: ${results.slice(0, 3).map((r) => `${r.teamId} ${formatScore(r.scoreTenths)}`).join(', ')}`,
    url,
  ].join('\n');
}

/** Same rosters, purses and scores give the same eight characters on every machine. */
export function resultDigest(s: Pick<PublicAuction, 'teams'>): string {
  const rows = scoreAuction(s).map((r) => [r.rank, r.teamId, r.scoreTenths, s.teams[r.teamId]!.purse, s.teams[r.teamId]!.bought]);
  return hash(JSON.stringify(rows)).toString(16).padStart(8, '0');
}
