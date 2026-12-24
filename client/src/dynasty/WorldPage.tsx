import { useContext, type ReactNode } from 'react';
import { affiliateProgress } from '../../../shared/dynasty/affiliate.ts';
import { nation } from '../../../shared/dynasty/international.ts';
import { networkOf, pastTour, tour, tours } from '../../../shared/dynasty/tours.ts';
import type { League } from '../../../shared/dynasty/types.ts';
import { DetailPage } from './DetailPage.tsx';
import { Grid } from './Grid.tsx';
import { LeagueLink, PlayerLink, LeagueContext } from './LeagueLinks.tsx';
import type { Page } from './routes.ts';

type World = Extract<Page, { kind: 'world' }>;
export function WorldLink({ children, ...page }: Omit<World, 'kind'> & { children: ReactNode }) {
  const l = useContext(LeagueContext)?.league;
  if (page.entity === 'player' && l && Object.hasOwn(l.players, page.id))
    return <PlayerLink id={page.id}>{children}</PlayerLink>;
  return <LeagueLink to={{ kind: 'world', ...page }}>{children}</LeagueLink>;
}

export function WorldPage({
  l,
  page,
  back,
}: {
  l: League;
  page: World | Extract<Page, { kind: 'international' }>;
  back: () => void;
}) {
  const missing = (
    <DetailPage title="Record unavailable" onClose={back}>
      This record isn’t in this league.
    </DetailPage>
  );
  if (page.kind === 'international') {
    const rows = Object.values(l.players).flatMap(
      (p) =>
        p.international?.flatMap(
          (y) =>
            y.matches
              ?.filter((m) => m.date === page.date && (nation(p) === page.country || m.opponent === page.country))
              .map((m) => ({ p, m })) ?? [],
        ) ?? [],
    );
    const game = rows.find(({ p }) => nation(p) === page.country)?.m;
    if (!game) return missing;
    return (
      <DetailPage title={page.country + ' v ' + game.opponent} onClose={back}>
        <p>
          {page.date} · {game.event} · {game.stage}
        </p>
        <h3>
          {page.country} {game.score} · {game.opponent} {game.against}
        </h3>
        <p>Winner · {game.winner}</p>
        <Grid
          headers={['Country', 'Player', 'Runs', 'Wickets']}
          rows={rows.map(({ p, m }) => [
            nation(p),
            <PlayerLink id={p.id}>{p.name}</PlayerLink>,
            m.runs,
            m.wickets,
          ])}
        />
      </DetailPage>
    );
  }
  const { competition, year, id, entity } = page;
  if (!tours[competition] || year < 2027 || year > l.season) return missing;
  const data =
    year === l.season
      ? tour(competition, l.seed, year, affiliateProgress(l), networkOf(l))
      : pastTour(l, year, competition);
  const link = (type: World['entity'], key: string, label: string) => (
    <WorldLink competition={competition} year={year} entity={type} id={key}>
      {label}
    </WorldLink>
  );
  const club = (name: string) => link('club', name, name);
  const sub = (
    <p>
      {tours[competition]} · {year}
    </p>
  );
  if (entity === 'match') {
    const game = data.games[Number(id)];
    if (!game) return missing;
    return (
      <DetailPage title={game.a + ' v ' + game.b} onClose={back}>
        {sub}
        <p>
          {game.date} · {club(game.a)} v {club(game.b)}
        </p>
        <h3>{game.score}</h3>
        {game.winner && <p>Winner · {club(game.winner)}</p>}
        {game.card?.length ? (
          <Grid
            headers={['Club', 'Player', 'Runs', 'Balls', 'Wickets', 'Balls bowled', 'Conceded']}
            rows={game.card.map((p) => [
              club(p.club),
              link('player', p.id, p.name),
              p.runs,
              p.balls,
              p.wickets,
              p.delivered,
              p.against,
            ])}
          />
        ) : null}
      </DetailPage>
    );
  }
  const players = data.roster.filter((p) => (entity === 'club' ? p.club === id : p.id === id));
  if (!players.length) return missing;
  const games = data.games.flatMap((g, i) => {
    const score = g.card?.find((p) => p.id === id);
    if (entity === 'club' ? ![g.a, g.b].includes(id) : !score) return [];
    return [
      [
        g.date,
        club(g.a),
        club(g.b),
        link('match', String(i), g.score),
        ...(score ? [score.runs, score.wickets] : []),
      ],
    ];
  });
  return (
    <DetailPage title={entity === 'club' ? id : players[0]!.name} onClose={back}>
      {sub}
      {entity === 'club' ? (
        <Grid
          headers={['Player', 'Matches', 'Runs', 'Wickets']}
          rows={players.map((p) => [link('player', p.id, p.name), p.games, p.runs, p.wickets])}
        />
      ) : (
        club(players[0]!.club)
      )}
      <h3>Matches</h3>
      <Grid
        headers={[
          'Date',
          'Batting first',
          'Chasing',
          'Score',
          ...(entity === 'player' ? ['Runs', 'Wickets'] : []),
        ]}
        rows={games}
      />
    </DetailPage>
  );
}
