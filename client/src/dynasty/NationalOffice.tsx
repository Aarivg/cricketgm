import { LeagueLink } from './LeagueLinks.tsx';
import { usePageState } from './useLeaguePage.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import type { DynastyGame } from './game.ts';
import { Grid } from './Grid.tsx';


import { nation, calendar, eligibleNation } from '../../../shared/dynasty/international.ts';
import { overall } from '../../../shared/dynasty/lineup.ts';
export function NationalOffice(props: { l: League; game: DynastyGame; onPlayer: (id: string) => void }) {
  const { l } = props;
  const countries = [
      ...new Set(
        Object.values(l.players)
          .map(nation)
          .filter((n): n is string => !!n),
      ),
    ].sort(),
    [country, set] = usePageState('national.country', l.national?.country ?? countries[0] ?? 'India'),
    plan = l.national?.year === l.season && l.national.country === country ? l.national : null,
    ids = plan?.ids ?? [],
    captain = plan?.captain ?? '';
  return (
    <section className="gm-panel">
      <h2>National selection</h2>
      <select value={country} onChange={(e) => set(e.target.value)}>
        {countries.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <p>
        Prioritize up to 15 for one nation. Selectors fill vacancies and can omit unavailable or out-of-form
        players. Changing squads releases earlier selections.
      </p>
      <Grid
        headers={['Pick', 'Name', 'Role', 'OVR', 'Captain']}
        rows={eligibleNation(l, country).map((p) => [
          <input
            type="checkbox"
            checked={ids.includes(p.id)}
            onChange={() =>
              props.game.selectNation(
                country,
                ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id],
                captain === p.id ? '' : captain,
              )
            }
          />,
          p.name,
          p.role,
          overall(p),
          <input
            type="radio"
            disabled={!ids.includes(p.id)}
            checked={p.id === captain}
            onChange={() => props.game.selectNation(country, ids, p.id)}
          />,
        ])}
      />
      <h3>Projected internationals</h3>
      <Grid
        headers={['Date', 'Competition', 'Opponent']}
        rows={calendar(l, country).map((x) => [x.date, x.event, x.opponent])}
      />
      <h3>International results</h3>
      <p>Only nations with a full XI compete. The cup uses a group table and knockout rounds.</p>
      <Grid
        headers={['Date', 'Stage', 'Opponent', 'Runs', 'Against', 'Winner']}
        rows={[
          ...new Map(
            Object.values(l.players)
              .filter((p) => nation(p) === country)
              .flatMap(
                (p) =>
                  p.international?.flatMap(
                    (line) =>
                      line.matches
                        ?.filter((m) => m.winner)
                        .map(
                          (m) => [m.date, [m.date, m.stage, m.opponent, <LeagueLink to={{kind:"international",country,date:m.date}}>{m.score}</LeagueLink>, m.against, <LeagueLink to={{kind:"international",country,date:m.date}}>{m.winner}</LeagueLink>]] as const,
                        ) ?? [],
                  ) ?? [],
              ),
          ).values(),
        ]
          .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
          .map((x) => [...x])}
      />
      <h3>International appearances</h3>
      <p>
        Only players represented in your save appear here. Figures cover selected players and exclude unlisted
        teammates.
      </p>
      <Grid
        headers={['Date', 'Opponent', 'Player', 'Runs', 'W']}
        rows={Object.values(l.players)
          .filter((p) => nation(p) === country)
          .flatMap(
            (p) =>
              p.international?.at(-1)?.matches?.map((m) => [m.date, m.opponent, p.name, m.runs, m.wickets]) ?? [],
          )
          .sort((a, b) => String(b[0]).localeCompare(String(a[0])))}
      />
    </section>
  );
}
