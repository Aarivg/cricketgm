import { TeamLink } from './LeagueLinks.tsx';
export function Odds({ points, team }: { points?: number[]; team?: string }) {
  if (!points?.length || !team) return null;
  const path = points.map((n, i) => [(i * 500) / Math.max(1, points.length - 1), 100 - n].join(',')).join(' ');
  return (
    <figure style={{ margin: '12px 0', maxWidth: 620 }}>
      <figcaption>
        <strong>
          <TeamLink id={team}>{team}</TeamLink> win probability · {points.at(-1)}%
        </strong>{' '}
        · {Math.min(...points)}–{Math.max(...points)}% range
      </figcaption>
      <svg
        viewBox="0 -4 500 108"
        role="img"
        aria-label={'Estimated win probability for ' + team + ' after each over'}
        style={{ width: '100%', background: '#eef5fd' }}
      >
        <path d="M0 50H500" stroke="#72869d" strokeDasharray="4 4" />
        <polyline points={path} stroke="#1560ba" strokeWidth="3" fill="none" />
      </svg>
      <small>Estimated after each over · dashed line at 50% · excludes Super Overs</small>
    </figure>
  );
}
