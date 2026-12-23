import { usePageState } from './useLeaguePage.ts';
import { clubLines } from '../../../shared/dynasty/clubStats.ts';
import { wins } from '../../../shared/dynasty/wins.ts';
import type { ClubStats } from '../../../shared/dynasty/types.ts';
function combine(lines: ClubStats[]) {
  const total = { ...lines[0]! };
  for (const s of lines.slice(1)) {
    for (const key of [
      'runs',
      'wkts',
      'm',
      'balls',
      'bowlBalls',
      'conceded',
      'fours',
      'sixes',
      'outs',
      'inn',
    ] as const)
      total[key] += s[key];
    total.hs = Math.max(s.hs, total.hs);
    total.bestW = Math.max(s.bestW, total.bestW);
    total.catches = (total.catches ?? 0) + (s.catches ?? 0);
  }
  return { ...total, teamId: [...new Set(lines.map((s) => s.teamId))].join(' / ') };
}
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';
import { PName } from './parts.tsx';

export function RecordBook(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const fields = [
    'runs',
    'wkts',
    'hs',
    'bestW',
    'fours',
    'sixes',
    'catches',
    'm',
    'rate',
    'economy',
    'war',
    'prob',
    'clutch',
  ] as const;
  const [metric, set] = usePageState<(typeof fields)[number]>('RecordBook.metric', 'runs'),
    [year, yearSet] = usePageState('RecordBook.year', 0),
    [team, club] = usePageState('RecordBook.team', '');
  const [career, scope] = usePageState('RecordBook.career', false);
  const rows = Object.values(l.players)
    .flatMap((p) => {
      const lines = p.seasons
        .filter((s) => career || !year || s.season === year)
        .flatMap((s) => (team ? clubLines(s).filter((c) => c.teamId === team) : [s]));
      if (!lines.length) return [];
      return (career ? [lines] : lines.map((s) => [s])).map((group) => {
        const s = combine(group),
          w = wins(group);
        const value =
          metric === 'war'
            ? w.total
            : metric === 'prob'
              ? w.first + w.wpa
              : metric === 'clutch'
                ? w.clutch
                : metric === 'rate'
                  ? s.balls >= 100
                    ? (100 * s.runs) / s.balls
                    : 0
                  : metric === 'economy'
                    ? s.bowlBalls >= 120
                      ? (6 * s.conceded) / s.bowlBalls
                      : 0
                    : (s[metric] ?? 0);
        return { p, s, value };
      });
    })
    .filter((x) => x.value > 0)
    .sort((a, b) => (metric === 'economy' ? a.value - b.value : b.value - a.value))
    .slice(0, 100);
  return (
    <section>
      <h2>Record book · Top 100 {career ? 'careers' : 'seasons'}</h2>
      <div className="gm-filters">
        <select
          aria-label="Record scope"
          value={career ? 'career' : 'season'}
          onChange={(e) => scope(e.target.value === 'career')}
        >
          <option value="season">Single season</option>
          <option value="career">Career totals</option>
        </select>
        <select aria-label="Record" value={metric} onChange={(e) => set(e.target.value as typeof metric)}>
          {fields.map((f, i) => (
            <option key={f} value={f}>
              {
                [
                  'Runs',
                  'Wickets',
                  'Highest score',
                  'Best spell wickets',
                  'Fours',
                  'Sixes',
                  'Catches',
                  'Appearances',
                  'Strike rate (100 balls)',
                  'Economy (20 overs)',
                  'Wins above replacement',
                  'Win probability added',
                  'Clutch WPA',
                ][i]
              }
            </option>
          ))}
        </select>
        <select disabled={career} aria-label="Season" value={year} onChange={(e) => yearSet(+e.target.value)}>
          <option value="0">All years</option>
          {Array.from(new Set([l.season, ...l.history.map((h) => h.season)])).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select aria-label="Team" value={team} onChange={(e) => club(e.target.value)}>
          <option value="">All teams</option>
          {Object.keys(l.teams).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <Grid
        headers={['Player', 'Rank', career ? 'Scope' : 'Season', 'Team', 'M', 'Value']}
        rows={rows.map(({ p, s, value }, i) => [
          <PName p={p} onOpen={props.onPlayer} />,
          i + 1,
          career ? 'Career' : s.season,
          s.teamId,
          s.m,
          +value.toFixed(2),
        ])}
      />
    </section>
  );
}
