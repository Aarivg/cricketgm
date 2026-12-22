import type { League } from './types.ts';
export function reputation(l: League, team: string) {
  const seasons = l.history.slice(-4),
    titles = l.history.filter((h) => h.champion === team).length;
  const finals = seasons.filter((h) => [h.champion, h.runnerUp].includes(team)).length;
  const growth = Object.values(l.players).filter((p) =>
    p.seasons.some(
      (s) =>
        s.season >= l.season - 3 &&
        s.teamId === team &&
        s.m >= 5 &&
        p.progress.some((x) => x.season === s.season && x.to - x.from >= 4),
    ),
  ).length;
  const results = seasons.reduce((n, h) => {
    const i = h.table.findIndex((t) => t.teamId === team);
    return i < 0 ? n : n + 4 - (8 * i) / (h.table.length - 1);
  }, 0);
  const score = Math.round(
    Math.min(
      100,
      Math.max(
        0,
        50 +
          titles * 5 +
          finals * 4 +
          results +
          Math.min(10, growth) +
          (team === l.userTeam ? (l.career.fans - 50) / 5 : 0),
      ),
    ),
  );
  return { team, score, titles, finals, growth };
}
