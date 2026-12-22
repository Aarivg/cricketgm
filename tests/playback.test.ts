import { expect, it } from 'vitest';
import { commentary } from '../client/src/dynasty/liveCommentary.ts';
import { finishAuction, nextFixture, playMatch } from '../shared/dynasty/league.ts';
import { advance, ballLabel, finishPlayoff, overIndex, prepareBroadcast, preparePlayoff } from '../shared/dynasty/playback.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { newLeague, runAuction } from './dynasty-helpers.ts';

const initial = newLeague('postseason','CSK');
const regular = finishAuction(initial,runAuction(initial));
let playoffs = regular;
while (playoffs.phase === 'season') playoffs = playMatch(playoffs);

it('keeps playback private until the result and advances the bracket exactly like instant play', () => {
  expect(() => preparePlayoff(regular)).toThrow(/playoffs/);
  let current = playoffs;
  while (current.phase === 'playoffs') {
    const before = JSON.stringify(current);
    const broadcast = preparePlayoff(current);
    expect(JSON.stringify(current)).toBe(before);
    expect(nextFixture(current)!.result).toBeNull();
    const after = finishPlayoff(current,broadcast);
    expect(after).toEqual(playMatch(current));
    expect(() => finishPlayoff(after,broadcast)).toThrow(/changed/);
    expect(openSave(JSON.parse(JSON.stringify(after))).ok).toBe(true);
    current = after;
  }
  expect(current.phase).toBe('recap');
  expect(current.history).toHaveLength(1);
},30000);

it('reproduces scorecards including individual figures, extras, catches and wicket balls', () => {
  const { feed, played } = preparePlayoff(playoffs);
  expect(feed.some(b => b.wide)).toBe(true);
  for (const [i,score] of played.result!.innings.entries()) {
    const events = feed.filter(b => b.innings === i+1);
    let runs = 0, balls = 0, wkts = 0;
    for (const b of events) {
      expect(ballLabel(b)).toBe(Math.floor(balls/6) + '.' + (balls%6 + 1));
      balls += Number(!b.wide);
      runs += b.scored;
      wkts += Number(b.wicket);
      expect([b.balls,b.runs,b.wkts]).toEqual([balls,runs,wkts]);
      expect(b.wicket).toBe(!!b.batter!.how);
      expect(!!b.caughtBy).toBe(b.batter!.how === 'caught');
    }
    expect(events.filter(b => b.wide)).toHaveLength(score.extras);
    expect([runs,balls,wkts]).toEqual([score.runs,score.balls,score.wkts]);
    for (const batter of score.bat.filter(x => x.b > 0)) {
      expect(events.findLast(b => b.batter?.id === batter.id)?.batter).toEqual(batter);
    }
    for (const bowler of score.bowl) {
      expect(events.findLast(b => b.bowler?.id === bowler.id)?.bowler).toEqual(bowler);
    }
  }
});

it('steps through overs, wickets, innings breaks and the finish without spilling into another innings', () => {
  const { feed } = preparePlayoff(playoffs);
  const end = advance(feed,0,'innings');
  expect(advance(feed,0,'ball')).toBe(1);
  const wicket=feed.slice(0,end).findIndex(b=>b.wicket);
  expect(advance(feed,0,'wicket')).toBe(wicket<0?end:wicket+1);
  const noWickets=feed.map(b=>({...b,wicket:false}));
  expect(advance(noWickets,0,'wicket')).toBe(end);
  expect(advance([{...feed[0]!,wicket:true},...feed.slice(1)],0,'wicket')).toBe(1);
  expect(feed[advance(feed,0,'over')-1]!.balls).toBe(6);
  expect(feed[end]!.innings).toBe(2);
  expect(advance(feed,end-1,'wicket')).toBe(end);
  expect(advance(feed,end-1,'over')).toBe(end);
  expect(advance(feed,end,'result')).toBe(feed.length);
  expect(advance(feed,feed.length,'ball')).toBe(feed.length);
  const last = feed.find(b => b.balls === 6 && !b.wide)!;
  expect(overIndex(last)).toBe(0);
  expect(ballLabel({ ...last,wide:true })).toBe('1.1');
  expect(commentary(playoffs,{ ...last,scored:2 }).line).not.toMatch(/keeps the strike/);
});

it('covers a tied playoff and Super Over with the same targets and outcome as instant play', () => {
  // Find an actual tie even when the selection and match models evolve.
  const tied = { ...playoffs, seed:'tie18' };
  for(let i=0;i<500&&!preparePlayoff(tied).played.result?.superOver;i++)tied.seed='tie'+i;
  const { feed, played } = preparePlayoff(tied);
  const result = played.result!;
  expect(result.superOver).toBeTruthy();
  expect(playMatch(tied).fixtures.find(f => f.id === played.id)!.result).toEqual(result);
  const first = feed.filter(b => b.innings === 3), chase = feed.filter(b => b.innings === 4);
  expect(first[0]!.teamId).toBe(result.innings[1].teamId);
  expect(chase[0]!.target).toBe(first.at(-1)!.runs+1);
  expect([chase.at(-1)!.runs,first.at(-1)!.runs]).toEqual(result.superOver!.runs);
  expect(chase.every(b => b.balls <= 6 && b.wkts <= 2)).toBe(true);
});

it('watches the next club fixture without committing earlier league games until full time', () => {
  let current = regular;
  while ([nextFixture(current)!.home,nextFixture(current)!.away].includes(current.userTeam)) current = playMatch(current);
  const before = JSON.stringify(current);
  const next = prepareBroadcast(current,'next');
  expect(next.played.id).toBe(nextFixture(current)!.id);
  const game = prepareBroadcast(current);
  expect([game.played.home,game.played.away]).toContain(current.userTeam);
  expect(game.feed.length).toBeGreaterThan(0);
  expect(JSON.stringify(current)).toBe(before);
  let expected = current;
  while (nextFixture(expected)!.id !== game.played.id) expected = playMatch(expected);
  expect(finishPlayoff(current,game)).toEqual(playMatch(expected));
  expect(() => finishPlayoff(game.after,game)).toThrow(/changed/);
  expect(openSave(JSON.parse(JSON.stringify(game.after))).ok).toBe(true);
});
