import { WorldLink } from './WorldPage.tsx';
import { MatchLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';

import { tours, pastTour } from '../../../shared/dynasty/tours.ts';
export function WorldRecords(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const [league, L] = usePageState('WorldRecords.league', -1),
    [season, Y] = usePageState('WorldRecords.season', l.history.at(-1)?.season ?? l.season),
    [match, M] = usePageState('WorldRecords.match', 0);
  const h = l.history.find((x) => x.season === season);
  const games =
    league < 0
      ? (h?.matches ?? []).map((g) => ({
          label: g.date + ' · ' + g.score,
          rows:
            g.card?.flatMap((inn, i) => [
              ...inn.bat.map((p) => [
                inn.teamId,
                l.players[p.id]?.name,
                p.r,
                p.b,
                p.how ?? 'Not out',
                '—',
                '—',
                '—',
              ]),
              ...inn.bowl.map((p) => [
                g.card![1 - i]!.teamId,
                l.players[p.id]?.name,
                '—',
                '—',
                '—',
                p.w,
                p.b,
                p.r,
              ]),
            ]) ?? [],
        }))
      : season < 2027 || !h
        ? []
        : pastTour(l,season,league).games.map((g) => ({
            label: g.date + ' · ' + g.a + ' v ' + g.b + ' · ' + g.score,
            rows:
              g.card?.map((p) => [p.club, p.name, p.runs, p.balls, '—', p.wickets, p.delivered, p.against]) ?? [],
          }));
  const totals = new Map<string, { name: string; r: number; w: number; m: number; hs: number; best: number }>();
  for (const y of l.history) {
    const data =
      league < 0
        ? Object.values(l.players).flatMap((p) =>
            p.seasons
              .filter((s) => s.season === y.season)
              .map((s) => ({
                id: p.id,
                name: p.name,
                runs: s.runs,
                wickets: s.wkts,
                games: s.m,
                hs: s.hs,
                best: s.bestW,
              })),
          )
        : y.season < 2027
          ? []
          : (() => {
              const t = pastTour(l,y.season,league);
              return t.roster.map((p) => {
                const lines = t.games.flatMap((g) => g.card?.filter((q) => q.id === p.id) ?? []);
                return {
                  ...p,
                  hs: Math.max(0, ...lines.map((q) => q.runs)),
                  best: Math.max(0, ...lines.map((q) => q.wickets)),
                };
              });
            })();
    for (const p of data) {
      const x = totals.get(p.id) ?? { name: p.name, r: 0, w: 0, m: 0, hs: 0, best: 0 };
      x.r += p.runs;
      x.w += p.wickets;
      x.m += p.games;
      x.hs = Math.max(x.hs, p.hs);
      x.best = Math.max(x.best, p.best);
      totals.set(p.id, x);
    }
  }
  const rows = [...l.history].reverse().flatMap((h) => {
    const year = h.season,
      ipl = Object.values(l.players).flatMap((p) =>
        p.seasons.filter((s) => s.season === year).map((s) => ({ name: p.name, runs: s.runs, wickets: s.wkts })),
      );
    function line(t: string, champion: string, p: { name: string; runs: number; wickets: number }[]) {
      const bat = [...p].sort((a, b) => b.runs - a.runs)[0],
        bowl = [...p].sort((a, b) => b.wickets - a.wickets)[0];
      return [year, t, champion, bat?.name, bat?.runs, bowl?.name, bowl?.wickets];
    }
    return [
      line('IPL', h.champion, ipl),
      ...(year < 2027
        ? []
        : tours.map((t, i) => {
            const x = pastTour(l,year,i);
            return line(t, x.champion, x.roster);
          })),
    ];
  });
  return (
    <section className="gm-panel">
      <h2>World records</h2>
      <select
        value={league}
        onChange={(e) => {
          L(+e.target.value);
          M(0);
        }}
      >
        {['IPL', ...tours].map((x, i) => (
          <option value={i - 1} key={x}>
            {x}
          </option>
        ))}
      </select>
      <select
        value={season}
        onChange={(e) => {
          Y(+e.target.value);
          M(0);
        }}
      >
        {l.history.map((x) => (
          <option key={x.season}>{x.season}</option>
        ))}
      </select>
      <details>
        <summary>Historical scorecards</summary>
        <select value={match} onChange={(e) => M(+e.target.value)}>
          {games.map((g, i) => (
            <option key={i} value={i}>
              {g.label}
            </option>
          ))}
        </select>
        {games[match] && (league<0 ? h?.matches?.[match] && <MatchLink id={h.matches[match].id} year={season}>{games[match].label}</MatchLink> :
          <WorldLink year={season} competition={league} entity="match" id={String(match)}>{games[match].label}</WorldLink>)}
        <Grid
          headers={['Team', 'Name', 'Runs', 'Balls', 'Dismissal', 'W', 'Bowled', 'Against']}
          rows={games[match]?.rows ?? []}
        />
      </details>
      <details>
        <summary>Career records</summary>
        <Grid
          headers={['Player', 'M', 'Runs', 'HS', 'W', 'Best']}
          rows={[...totals.values()]
            .filter((x) => x.m)
            .sort((a, b) => b.r + 20 * b.w - a.r - 20 * a.w)
            .map((x) => [x.name, x.m, x.r, x.hs, x.w, x.best])}
        />
      </details>
      <Grid headers={['Season', 'League', 'Champion', 'Top batter', 'Runs', 'Top bowler', 'W']} rows={rows} />
    </section>
  );
}
