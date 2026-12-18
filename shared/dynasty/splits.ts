import type { Splits, SeasonStats, Innings, Fixture } from './types.ts';

export function delivery(rows: Splits, keys: string[], runs: number, wicket: boolean, wide = false) {
  for (const key of keys) {
    const x = rows[key] ??= [0,0,0,0,0];
    x[0] += Number(!wide);
    x[1] += runs;
    x[2] += Number(wicket);
    x[3] += Number(!runs);
    x[4] += Number(runs >= 4);
  }
}

export function addSplits(s: SeasonStats, innings: Innings[], id: string, f: Fixture) {
  const rows = { ...s.splits };
  for (const inn of innings) {
    s.catches = (s.catches ?? 0) + (inn.catches?.[id] ?? 0);
    for (const [key, values] of Object.entries(inn.analysis?.[id] ?? {})) {
      const labels = [key];
      if (key.endsWith('Total')) labels.push(key.slice(0, -5) + (f.stage !== 'league' ? 'Playoffs' : s.teamId === f.home ? 'Home' : 'Away'));
      for (const label of labels) {
        const a = rows[label] ?? [0,0,0,0,0];
        rows[label] = [a[0]+values[0],a[1]+values[1],a[2]+values[2],a[3]+values[3],a[4]+values[4]];
      }
    }
  }
  s.splits = rows;
}
export function bestStand(fixtures: Fixture[]) {
  return fixtures.flatMap(f => f.result?.innings.flatMap(i => i.stand ?? []) ?? []).sort((a,b) => b.runs - a.runs)[0];
}
