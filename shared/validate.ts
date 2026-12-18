import { z } from 'zod';
import type { Rules } from './data.ts';
import type { Dataset } from './types.ts';

const money = z.number().int().nonnegative();
const role = z.enum(['BAT', 'WK', 'AR', 'PACE', 'SPIN']);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const schema = z.object({
  id: z.string().min(1),
  season: z.string(),
  official: z.boolean(),
  label: z.string().min(1),
  source: z.string().min(1),
  sourceUrl: z.url().nullable(),
  asOf: z.iso.date(),
  notice: z.string(),
  teams: z.array(z.object({
    id: z.string().regex(/^[A-Z]{2,5}$/),
    name: z.string(), color: hex, ink: hex, purse: money,
    retained: z.array(z.object({ playerId: z.string(), salary: money })),
    style: z.string().min(1),
  })).length(10),
  players: z.array(z.object({
    id: z.string(), name: z.string(), role, country: z.string(), overseas: z.boolean(), capped: z.boolean(),
    rating: z.number().int().min(1).max(99), style: z.string(), basePrice: money.nullable(),
  })),
  sets: z.array(z.object({ id: z.string(), name: z.string(), playerIds: z.array(z.string()).min(1) })).min(1),
});

/** Every problem found, as readable sentences. Empty means the dataset is playable. */
export function datasetProblems(raw: unknown, rules: Rules): string[] {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  const d = parsed.data;
  const out: string[] = [];
  const byId = new Map(d.players.map((p) => [p.id, p]));
  if (byId.size !== d.players.length) out.push('Player ids are not unique');
  const used = new Map<string, string>();
  const use = (id: string, where: string) => {
    if (!byId.has(id)) out.push(`${where} refers to unknown player ${id}`);
    if (used.has(id)) out.push(`${id} appears in both ${used.get(id)} and ${where}`);
    used.set(id, where);
  };
  for (const t of d.teams) {
    t.retained.forEach((r) => use(r.playerId, t.id));
    const overseas = t.retained.filter((r) => byId.get(r.playerId)?.overseas).length;
    if (t.retained.length > rules.maxSquad) out.push(`${t.id} retains more than ${rules.maxSquad} players`);
    if (overseas > rules.maxOverseas) out.push(`${t.id} retains more than ${rules.maxOverseas} overseas players`);
    const spent = t.retained.reduce((s, r) => s + r.salary, 0);
    // Real purses can carry extra deductions (trades, retention charges), so only over-allocation is an error.
    if (spent + t.purse > rules.totalPurse) out.push(`${t.id} retentions plus purse exceed the total purse`);
  }
  for (const s of d.sets) for (const id of s.playerIds) {
    use(id, `set ${s.id}`);
    if (byId.get(id)?.basePrice == null) out.push(`${id} is in set ${s.id} but has no base price`);
  }
  if (new Set(d.teams.map((t) => t.id)).size !== 10) out.push('Team ids are not unique');
  if (d.official && !d.sourceUrl) out.push('An official dataset must name its source URL');
  return out;
}

export function assertDataset(raw: unknown, rules: Rules): Dataset {
  const problems = datasetProblems(raw, rules);
  if (problems.length) throw new Error(`Invalid dataset:\n- ${problems.join('\n- ')}`);
  return raw as Dataset;
}
