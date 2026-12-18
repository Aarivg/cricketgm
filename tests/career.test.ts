import { describe, expect, it } from 'vitest';
import { advance, createAuction, placeBid, settle } from '../shared/engine.ts';
import { agentTerms, hallOfFame, seasonAwards, windowPlayers } from '../shared/dynasty/career.ts';
import { beginOffseason, finishAuction, playMatch, purseEffect } from '../shared/dynasty/league.ts';
import { chooseToss, offerContract, scout, setMatchLimit, upgradeAcademy } from '../shared/dynasty/management.ts';
import { progress, seasonNorms } from '../shared/dynasty/progression.ts';
import { afterMatch, hurtPlayer } from '../shared/dynasty/profile.ts';
import { openLiveAuction, openSave } from '../shared/dynasty/save.ts';
import { newLeague, openAuction, playSeason, runAuction, lockAndDraft } from './dynasty-helpers.ts';

describe('career', () => {
  const initial = newLeague('academy');
  const season = finishAuction(initial, runAuction(initial));

  it('upgrades an old save and persists scouting, staff and tactics', () => {
    const old = JSON.parse(JSON.stringify(season));
    old.schema = 6;
    delete old.career;
    for (const id of Object.keys(old.players)) delete old.players[id].profile;
    const opened = openSave(old);
    if (!opened.ok) throw new Error(opened.message);
    const id = Object.keys(old.players)[0]!;
    const club = chooseToss(upgradeAcademy(scout(opened.league, id)), 'field');
    expect(club.career).toMatchObject({ academy: 1, scouts: [id], budget: 625, spent: 375, toss: 'field' });
    expect(() => scout(club, id)).toThrow();
    const played = playMatch(club);
    expect(played.fixtures[0]!.result?.conditions).toContain('won the toss');
    expect(played.fixtures[0]!.result?.recap).toContain('Player of the match');
    const loaded = openSave(JSON.parse(JSON.stringify(played)));
    expect(loaded.ok && loaded.league).toEqual(played);
  });

  it('trains the roles a young player actually uses and leaves bench talent alone', () => {
    const young = Object.values(season.players).find(p => p.age < 24 && p.role === 'BAT' && p.potential > p.bat)!;
    const p = { ...young, profile: { ...young.profile, practice: { spin: 100, powerplay: 0, pace: 0, death: 0 } } };
    const stats = { season: 2027, teamId: season.userTeam, m: 10, inn: 10, runs: 145, balls: 100, outs: 6, hs: 32, fours: 12, sixes: 3,
      bowlBalls: 0, conceded: 0, wkts: 0, bestW: 0, bestR: 0 };
    const norms = seasonNorms([], 2027);
    const train = (academy: number, play: boolean) => progress({ ...p, seasons: play ? [stats] : [] }, 2027, 'usage', norms, season.rules, academy);
    const coached = train(3, true);
    expect(coached.profile.talent.bat).toBeGreaterThan(train(0, true).profile.talent.bat);
    expect(train(3, false).profile.talent.bat).toBe(train(0, false).profile.talent.bat);
    expect(coached.profile.skills.spin - p.profile.skills.spin).toBeGreaterThan(coached.profile.skills.pace - p.profile.skills.pace);
  });

  it('records long injuries once and counts down recovery on appearances', () => {
    const p = Object.values(initial.players).find(p => p.role === 'BAT')!;
    const hurt = hurtPlayer(p, { since: '2027-04-12', kind: 'long', left: 5, matches: 5, what: 'fracture' });
    expect(hurt.bat).toBeCloseTo(p.bat - 2);
    expect(hurt.profile.talent.bat).toBeCloseTo(p.profile.talent.bat - 2);
    expect(hurt.profile.injuries).toHaveLength(1);
    expect(afterMatch({ ...hurt, injury: null }, 1, []).recovery).toBe(2);
    expect(p.profile.injuries).toHaveLength(0);
  });

  it('keeps match cards, awards and negotiated deals across seasons', () => {
    const recap = playSeason(season);
    expect(recap.history[0]?.board).toBeDefined();
    const mvp = seasonAwards(recap, 2027).mvp!;
    expect(hallOfFame(recap).some(x => x.p.id === mvp.p.id)).toBe(true);
    const mega = lockAndDraft(beginOffseason(recap));
    const options = mega.auction!.setup.rights!.options;
    const id = Object.keys(options).find(id => options[id]!.teamId === mega.userTeam)!;
    const planned = setMatchLimit(mega, id, 800);
    const live = openAuction(planned);
    expect(openLiveAuction(planned, JSON.parse(JSON.stringify(live)))?.rights?.options[id]?.limit).toBe(800);
    const sold = runAuction(planned);
    expect(sold.history.some(h => h.matched && h.teamId !== planned.userTeam)).toBe(true);
    expect(openLiveAuction(planned, JSON.parse(JSON.stringify(sold)))?.rights).toEqual(sold.rights);
    const off = beginOffseason(playSeason(finishAuction(planned, sold)));
    const p = windowPlayers(off).find(p => p.contract && !p.overseas && agentTerms(off, p).ask < 100)!;
    const before = purseEffect(off, off.userTeam, off.decisions);
    const rejected = offerContract(off, p.id, 10);
    const { fee, counter } = agentTerms(rejected, p);
    expect(rejected.players[p.id]!.contract).toEqual(p.contract);
    const signed = offerContract(rejected, p.id, counter);
    expect(signed.players[p.id]!.contract?.teamId).toBe(off.userTeam);
    expect(signed.career.budget).toBe(off.career.budget - fee);
    expect(purseEffect(signed, signed.userTeam, signed.decisions).after).toBe(before.after - counter);
    expect(() => offerContract(signed, p.id, counter)).toThrow();
    expect(openSave(signed).ok).toBe(true);
  }, 30000);
});

it('matches a rival at the hammer exactly once and respects the remaining card count', () => {
  let s = createAuction({ seed: 'card', now: 0, breaks: false, pace: 'quick' }, {
    datasetId: 'rtm', limits: { minSquad: 0, minFillCost: 0, maxOverseas: 8, maxSquad: 25 },
    teams: ['MI', 'DC'].map(id => ({ id, purse: 500, squadCount: 0, overseasCount: 0 })),
    order: ['a', 'b'].map(playerId => ({ playerId, basePrice: 100, setId: 'set', overseas: false })),
    rights: { cards: { MI: 1 }, options: { a: { teamId: 'MI', limit: 100 }, b: { teamId: 'MI', limit: 100 } } },
  });
  for (const requestId of ['a', 'b']) {
    s = placeBid(s, { lotId: s.lot!.id, requestId, amount: 100, teamId: 'DC' }, s.lot!.openedAt).state;
    s = settle(s, s.lot!.deadline);
    expect(settle(s, s.lot!.deadline)).toBe(s);
    s = advance(s, s.lot!.deadline);
  }
  expect(s.history.map(h => h.teamId)).toEqual(['MI', 'DC']);
  expect(s.rights!.cards.MI).toBe(0);
  expect(s.teams.MI!.purse).toBe(400);
  expect(s.teams.DC!.purse).toBe(400);
});
