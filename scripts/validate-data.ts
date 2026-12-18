import { readFileSync } from 'node:fs';
import { datasetProblems } from '../shared/validate.ts';
import type { Rules } from '../shared/data.ts';

const file = process.argv[2] ?? 'data/real-2027-quick.v1.json';
const rules = JSON.parse(readFileSync('data/rules.v1.json', 'utf8')) as Rules;
const problems = datasetProblems(JSON.parse(readFileSync(file, 'utf8')), rules);
if (problems.length) {
  console.error(`${file} has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`${file} is valid.`);
