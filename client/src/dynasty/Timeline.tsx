import type { League, DPlayer } from '../../../shared/dynasty/types.ts';
import { formatCr } from '../../../shared/money.ts';
import { Grid } from './Grid.tsx';
import { TX } from './parts.tsx';
export function Timeline({ l, p }: { l: League; p: DPlayer }) {
  const years = Array.from({ length: l.season - p.joined + 1 }, (_, i) => p.joined + i);
  return (
    <>
      <h3>Career timeline</h3>
      <div className="gm-filters">
        {p.ratings.map(([year, score]) => (
          <label key={year}>
            {year} <meter value={score} min={0} max={100} /> {score}
          </label>
        ))}
      </div>
      {years.reverse().map((y) => {
        const stat = p.seasons.find((s) => s.season === y),
          national = p.international?.find((s) => s.season === y);
        const change = p.progress.find((x) => x.season === y);
        const history = l.history.find((h) => h.season === y);
        const staff = y === l.season && Object.entries(l.career.staff ?? {}).find(([, name]) => name === p.name);
        const events = [
          ...(l.affiliate?.moves ?? [])
            .filter((m) => m.id === p.id && m.season === y)
            .map((m) =>
              [l.affiliate!.club, m.kind, m.duty, m.guaranteed ? 'Guaranteed XI' : ''].filter(Boolean).join(' · '),
            ),
          history?.payroll?.[p.id] && 'Salary ' + formatCr(history.payroll[p.id]![1]),
          ...l.transactions
            .filter((t) => t.playerId === p.id && t.season === y)
            .map((t) =>
              [TX[t.type], t.teamId, t.amount ? formatCr(t.amount) : '', t.note].filter(Boolean).join(' · '),
            ),
          l.auctionReports?.find((r) => r.season === y)?.unsold.some((r) => r.id === p.id) && 'Unsold at auction',
          ...p.profile.injuries
            .filter((i) => i.since.startsWith(String(y)))
            .map((i) => i.what + ' · ' + i.matches + ' matches'),
          ...(p.circuitHistory?.[y] ?? []).map(
            (d) => d.event + ' · ' + d.runs + ' runs, ' + d.wickets + ' wickets',
          ),
          stat && stat.teamId + ' · ' + stat.m + ' matches, ' + stat.runs + ' runs, ' + stat.wkts + ' wickets',
          national &&
            p.country +
              ' · ' +
              national.games +
              ' matches, ' +
              national.runs +
              ' runs, ' +
              national.wickets +
              ' wickets',
          change && 'Rating ' + change.from + ' → ' + change.to,
          history?.topBat?.playerId === p.id && 'Orange Cap',
          history?.topBowl?.playerId === p.id && 'Purple Cap',
          history && history.payroll?.[p.id]?.[0] === history.champion && 'Champion · ' + history.champion,
          staff && staff[0],
        ].filter(Boolean);
        return events.length ? (
          <details key={y} className="adv" open={y === l.season}>
            <summary>
              {y} · {events[0]}
            </summary>
            <Grid headers={['Milestones']} rows={events.map((e) => [e])} />
          </details>
        ) : null;
      })}
    </>
  );
}
