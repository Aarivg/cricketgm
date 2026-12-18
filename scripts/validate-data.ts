import { readFileSync } from 'node:fs';
import { datasetProblems } from '../shared/validate.ts';
import type { Rules } from '../shared/data.ts';
import { INDIAN_ADDITIONS, NEWCOMERS } from '../shared/dynasty/newcomers.ts';
import { openingPlayers } from '../shared/dynasty/source.ts';

const file = process.argv[2] ?? 'data/real-2027-quick.v1.json';
const rules = JSON.parse(readFileSync('data/rules.v1.json', 'utf8')) as Rules;
const problems = datasetProblems(JSON.parse(readFileSync(file, 'utf8')), rules).map((p) => `${file}: ${p}`);

// The real newcomers: every player once, nobody already in the 2027 file, real roles and believable ages.
const clean = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
const seen = new Map<string, string>();
for (const p of openingPlayers()) seen.set(clean(p.name), 'the 2027 file');
for (const [where, list] of [['real-newcomers', NEWCOMERS.players], ['real-indian-additions', INDIAN_ADDITIONS.players]] as const) {
  const ids = new Set<string>();
  for (const p of list) {
    if (ids.has(p.id)) problems.push(`${where}: ${p.id} is listed twice.`);
    ids.add(p.id);
    const k = clean(p.name), was = seen.get(k);
    if (was) problems.push(`${where}: ${p.name} is already in ${was}.`);
    seen.set(k, where);
    if (p.born < 1985 || p.born > 2010) problems.push(`${where}: ${p.name} has an unlikely birth year, ${p.born}.`);
    if (p.basePriceLakh < 20 || p.basePriceLakh > 200) problems.push(`${where}: ${p.name} has an unlikely reserve price.`);
  }
}
for (const p of INDIAN_ADDITIONS.players) if (!INDIAN_ADDITIONS.sources[p.source]) problems.push(`real-indian-additions: ${p.name} cites an unknown source, ${p.source}.`);

if (problems.length) {
  console.error(`${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
const indian = NEWCOMERS.players.filter((p) => !p.overseas).length + INDIAN_ADDITIONS.players.length;
console.log(`${file} is valid. Newcomers are valid: ${NEWCOMERS.players.length} from the 2026 list and ${INDIAN_ADDITIONS.players.length} Indian additions (${indian} Indian in all), none already in the game.`);
