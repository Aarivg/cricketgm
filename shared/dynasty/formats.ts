import type { Setup } from './era.ts';
import { DEFAULT_RULES } from './rules.ts';
import { openPool } from './league.ts';
import { archiveClass } from './archive.ts';
import { clubs, field, price, starts } from './era.ts';
import { createLeague, fillSquads } from './league.ts';
import { overall } from './lineup.ts';
import { rulesSchema } from './rules.ts';
import { makeSchedule } from './season.ts';
import { preseason } from './preview.ts';
import type { League } from './types.ts';

export function historical(id: string, year: number, user: string): League {
  const ids = clubs(year);
  if (!starts.includes(year) || !ids.includes(user)) throw Error('Choose a historical season and club.');
  const l = createLeague({ id, seed: id, name: user + ' · ' + year, userTeam: 'DC' });
  l.userTeam = user;
  l.season = l.agedFor = year;
  l.developed = year - 1;
  l.phase = 'season';
  l.auction = null;
  l.transactions = [];
  const cap =
    year < 2011 ? 5000 : year < 2014 ? 5500 : year < 2018 ? 6500 : year < 2022 ? 8500 : year < 2025 ? 9500 : 12000;
  l.rules = rulesSchema.parse({
    ...l.rules,
    ipl: true,
    finalSeason: 2026,
    lineup:{...l.rules.lineup,subs:year<2023?0:5},
    format: { kind: 'history', start: year, clubs: ids, upper: [], spots: 4, rounds: 2, color: '#2266bb' },
    squad: { ...l.rules.squad, min: 15, max: 19 },
    purse: { capLakh2028: cap, growthPerSeasonLakh: 350 },
    retention: {
      ...l.rules.retention,
      costsLakh: l.rules.retention.costsLakh.map((x) => Math.round((x * cap) / 13000)),
    },
    auctionCycle: { firstMegaSeason: year + 3, megaEverySeasons: 3 },
    expansion: { ...l.rules.expansion, waves: [] },
  });
  l.players = Object.fromEntries(archiveClass(year, l.seed).map((p) => [p.id, p]));
  l.teams = {};
  for (const t of ids) {
    const team = (l.teams[t] = {
      id: t,
      purse: cap,
      style: l.rules.teamStyles[t] ?? 'value',
      lineup: null,
      subs: null,
    });
    const group = field(year)
      .filter((p) => p.clubs[year] === t)
      .sort((a, b) => overall(l.players[b.id]!) - overall(l.players[a.id]!));
    let os = 0;
    const kept = group.filter((p) => !p.overseas || ++os <= 8).slice(0, 19);
    const total = kept.reduce((n, p) => n + price(p, year), 0);
    for (const p of kept) {
      const salary = Math.max(30, Math.floor(price(p, year) * Math.min(1, (cap - 700) / total)));
      team.purse -= salary;
      l.players[p.id]!.contract = { teamId: t, salary, since: year, until: year + 1, via: 'opening' };
      l.transactions.push({ season: year, type: 'opening', playerId: p.id, teamId: t, amount: salary });
    }
  }
  l.fixtures = makeSchedule(ids, year, l.seed, l.rules);
  const ready = fillSquads(l);
  return { ...ready, previews: [preseason(ready)] };
}

export function customDynasty(id: string, setup: Setup): League {
  const { teams, cap, tiers, spots, rounds, expand, retain, color } = setup;
  if (
    !Number.isInteger(cap) ||
    cap < 5000 ||
    cap > 30000 ||
    retain < 0 ||
    retain > 5 ||
    teams.some((t) => ['EXP 1', 'EXP 2'].includes(t)) ||
    (expand && teams.length > 18)
  )
    throw Error('Check custom club names, cap and expansion settings.');
  const l = createLeague({
    id,
    seed: id,
    name: teams[0] + ' · Custom',
    userTeam: 'DC',
    rules: { ...DEFAULT_RULES, ipl: true },
  });
  l.userTeam = teams[0]!;
  l.rules = rulesSchema.parse({
    ...l.rules,
    format: {
      kind: 'custom',
      start: 2027,
      clubs: teams,
      upper: tiers ? teams.slice(0, Math.ceil(teams.length / 2)) : [],
      spots,
      rounds,
      color,
    },
    auctionCycle: { firstMegaSeason: 2029, megaEverySeasons: 3 },
    expansion: { ...l.rules.expansion, waves: expand ? [{ season: 2029, teams: ['EXP 1', 'EXP 2'] }] : [] },
    purse: { capLakh2028: cap, growthPerSeasonLakh: 0 },
    retention: {
      ...l.rules.retention,
      maxPlayers: retain,
      costsLakh: l.rules.retention.costsLakh.map((x) => Math.round((x * cap) / 13000)),
    },
  });
  l.teams = Object.fromEntries(
    teams.map((t) => [
      t,
      { id: t, purse: cap, style: l.rules.teamStyles[t] ?? 'value', lineup: null, subs: null },
    ]),
  );
  l.transactions = [];
  for (const p of Object.values(l.players)) {
    p.contract = null;
    p.basePrice = Math.max(30, Math.min(200, Math.round((overall(p) - 55) * 5)));
  }
  return openPool(l);
}
