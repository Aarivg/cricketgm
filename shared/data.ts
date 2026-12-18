import rulesJson from '../data/rules.v1.json' with { type: 'json' };
import expansionJson from '../data/expansion-teams.v1.json' with { type: 'json' };
import quickJson from '../data/real-2027-quick.v1.json' with { type: 'json' };
import { assertDataset } from './validate.ts';
import type { Dataset, Player, Role, TeamData, TeamId } from './types.ts';

export type Rules = Omit<typeof rulesJson, 'scoring'> & {
  scoring: Omit<(typeof rulesJson)['scoring'], 'xiRoles' | 'balanceTargets'> & {
    xiRoles: Record<Role, [number, number]>;
    balanceTargets: Record<Role, number>;
  };
};
export const RULES = rulesJson as unknown as Rules;

/** Active dataset. To switch, add a versioned file in /data and change the import above. */
export const DATASET: Dataset = assertDataset(quickJson, RULES);

export const PLAYERS: ReadonlyMap<string, Player> = new Map(DATASET.players.map((p) => [p.id, p]));
export const TEAMS: ReadonlyMap<TeamId, TeamData> = new Map(DATASET.teams.map((t) => [t.id, t]));
export const TEAM_IDS: readonly TeamId[] = DATASET.teams.map((t) => t.id);

/** Fictional franchises that can join a dynasty later. They are never part of the standalone auction. */
const EXPANSION: ReadonlyMap<TeamId, Pick<TeamData, 'id' | 'name' | 'color' | 'ink'>> = new Map(expansionJson.teams.map((t) => [t.id, t]));
export const EXPANSION_IDS: readonly TeamId[] = [...EXPANSION.keys()];
/** Name and colours of any franchise, original or expansion. */
export const brand = (id: TeamId) => TEAMS.get(id) ?? EXPANSION.get(id) ?? { id, name: id, color: '#8a93b8', ink: '#0b1020' };

export function player(id: string): Player {
  const p = PLAYERS.get(id);
  if (!p) throw new Error(`Unknown player ${id}`);
  return p;
}
export function team(id: TeamId): TeamData {
  const t = TEAMS.get(id);
  if (!t) throw new Error(`Unknown team ${id}`);
  return t;
}
