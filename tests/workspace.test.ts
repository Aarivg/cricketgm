import { expect, it } from 'vitest';
import { menu, labels, pageLinks, menuKeys, related, parentPage } from '../client/src/dynasty/navigation.ts';
import { navigation } from '../client/src/dynasty/Shell.tsx';
import { messages } from '../client/src/dynasty/Office.tsx';
import { newLeague } from './dynasty-helpers.ts';
it('exposes every route exactly once from the sidebar or a related page', () => {
  const ids = [...menuKeys, ...Object.values(related).flat()];
  for (const id of ids) expect(pageLinks(id)).toContain(id);
  expect([...ids].sort()).toEqual(['home', ...Object.values(navigation).flatMap(Object.keys)].sort());
  for (const id of ids) expect(menuKeys).toContain(parentPage(id));
  expect(parentPage('tradeBuilder')).toBe('trades');
});
it('separates read updates from decisions', () => {
  const l = newLeague();
  const m = messages(l)[0]!;
  expect(m.page).toBe('bidBoard');
  expect(messages({ ...l, office: { manual: [], read: [m.id] } })[0]?.read).toBe(true);
  expect(messages({ ...l, phase: 'offseason' })[0]?.urgent).toBe(true);
});
it('keeps league, franchise, player and tool destinations in sidebar order', () => {
  const names = Object.assign({}, ...Object.values(navigation), labels);
  const group = (key: string) => menu[key]!.map((id) => names[id]);
  expect(group('League')).toEqual([
    'Standings',
    'Playoffs',
    'Daily Schedule',
    'Finances',
    'History',
    'Power Rankings',
    'Transactions',
    'News Feed',
    'Notes',
  ]);
  expect(group('Team')).toEqual(['Roster', 'Schedule', 'Finances', 'History', 'GM History']);
  expect(group('Players')).toEqual([
    'Free Agents',
    'Trade',
    'Trading Block',
    'Trade Proposals',
    'Saved Trades',
    'Draft',
    'Compare Players',
    'Watch List',
    'Hall of Fame',
  ]);
  expect(group('Tools')).toEqual([
    'Achievements',
    'Auto Play',
    'Expansion Draft',
    'Fantasy Draft',
    'Frivolities',
    'God Mode',
    'Management',
    'Scheduled Events',
    'Settings',
    'League Data',
    'Manual',
  ]);
});
