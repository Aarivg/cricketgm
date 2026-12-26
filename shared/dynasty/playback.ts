import { standings, playoffPlaces } from './season.ts';
import { nextFixture, nextUserFixture, playMatch, RuleError } from './league.ts';
import type { LiveBall } from './match.ts';
import type { League } from './types.ts';

/** Keep the simulation private until the viewer reaches the last delivery. */
export function preparePlayoff(before: League) {
  const fixture = nextFixture(before);
  if (before.phase !== 'playoffs' || !fixture || fixture.stage === 'league') {
    throw new RuleError('Live coverage starts in the playoffs.');
  }
  return prepareBroadcast(before, 'next');
}

/** Advance intervening fixtures privately. Backing out leaves the entire save unchanged. */
export function prepareBroadcast(before: League, focus: 'club' | 'next' = 'club') {
  const fixture = focus === 'club' && before.phase === 'season' ? nextUserFixture(before) : nextFixture(before);
  if (!fixture || (before.phase !== 'season' && before.phase !== 'playoffs')) {
    throw new RuleError('There is no upcoming match to watch.');
  }
  let start = before;
  while (nextFixture(start)?.id !== fixture.id) start = playMatch(start);
  const feed: LiveBall[] = [];
  const after = playMatch(start, feed);
  const played = after.fixtures.find((f) => f.id === fixture.id)!;
  return { before, after, played, feed };
}
export type Broadcast = ReturnType<typeof preparePlayoff>;

export function finishPlayoff(current: League, match: Broadcast): League {
  if (current !== match.before) throw new RuleError('This fixture has changed. Return to the season screen.');
  return match.after;
}

// Wides belong to the following legal ball, including the first ball of an over.
export const overIndex = (b: LiveBall) => Math.floor((b.balls - Number(!b.wide)) / 6);
export const ballLabel = (b: LiveBall) => overIndex(b) + '.' + (b.balls - 6 * overIndex(b) + Number(b.wide));
export type Jump = 'ball' | 'over' | 'wicket' | 'innings' | 'result';
/** Cursor counts revealed deliveries. Zero is the toss, length is match complete. */
export function advance(feed: LiveBall[], cursor: number, to: Jump) {
  if (to === 'result' || cursor >= feed.length) return feed.length;
  const first = feed[cursor]!;
  let end = cursor;
  do {
    const ball = feed[end++]!;
    if (to === 'ball' || (to === 'wicket' && ball.wicket)) break;
    if (to === 'over' && !ball.wide && ball.balls % 6 === 0) break;
  } while (feed[end]?.innings === first.innings);
  return end;
}

export function liveTable(
  l: League,
  results: { id: string; feed: LiveBall[]; result: NonNullable<League['fixtures'][number]['result']> }[],
  at: number,
  watch?: string,
) {
  const current = results.find((r) => r.id === watch);
  const finished = results.filter(
    (r) => r.feed.length > 0 && (current ? elapsedIndex(current.feed, at, r.feed) : at) >= r.feed.length,
  );
  const fixtures = l.fixtures.map((f) => ({
    ...f,
    result: finished.find((r) => r.id === f.id)?.result ?? f.result,
  }));
  const cutoff = playoffPlaces(l);
  const rows = standings(Object.keys(l.teams), fixtures, l.rules).map((t) => ({
    ...t,
    inside: t.rank <= cutoff,
    ceiling:
      t.points +
      fixtures.filter((f) => !f.result && f.stage === 'league' && [f.home, f.away].includes(t.teamId)).length *
        (l.rules.season.pointsForWin + Number(!!l.rules.bonusPoint)),
  }));
  return rows.map((t) => {
    const others = rows.filter((r) => r.teamId !== t.teamId);
    const group = l.rules.tiers?.upper;
    const outside = group?.length && !group.includes(t.teamId);
    const status =
      outside || others.filter((r) => r.points > t.ceiling).length >= cutoff
        ? 'Out'
        : others.filter((r) => r.ceiling >= t.points).length < cutoff
          ? 'Clinched'
          : t.inside
            ? 'Qualifying'
            : 'Chasing';
    return { ...t, status };
  });
}

// Model elapsed seconds, including wickets, over changes and breaks, without using future scores.
const timelines = new WeakMap<LiveBall[], number[]>();
function elapsed(feed: LiveBall[]) {
  let time = timelines.get(feed);
  if (time) return time;
  let seconds = 0;
  time = feed.map((b, i) => {
    if (i && b.innings !== feed[i - 1]!.innings) seconds += b.innings === 2 ? 900 : 300;
    seconds += 36 + (b.wicket ? 70 : 0) + (!b.wide && b.balls % 6 === 0 ? 40 : 0);
    return seconds;
  });
  timelines.set(feed, time);
  return time;
}
export function elapsedIndex(focus: LiveBall[], at: number, other: LiveBall[]) {
  if (focus === other) return at;
  const now = elapsed(focus)[at - 1] ?? 0;
  const t = elapsed(other);
  let i = 0;
  while (i < t.length && t[i]! <= now) i++;
  return i;
}
