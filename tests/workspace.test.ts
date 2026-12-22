import { expect, it } from 'vitest';
import { menuKeys, related, parentPage } from '../client/src/dynasty/navigation.ts';
import { navigation } from '../client/src/dynasty/Shell.tsx';
import { messages } from '../client/src/dynasty/Office.tsx';
import { newLeague } from './dynasty-helpers.ts';
it('exposes every route exactly once from 30 primary destinations', () => {
  const ids = [...menuKeys, ...Object.values(related).flat()];
  expect(menuKeys.length).toBe(30);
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
