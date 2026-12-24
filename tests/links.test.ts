import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { newLeague } from './dynasty-helpers.ts';
import {
  LeagueLinks,
  LeagueMentions,
  TeamLink,
  MatchLink,
  PlayerLink,
  Mentions,
  mentionIndex,
} from '../client/src/dynasty/LeagueLinks.tsx';

const league = newLeague();
const player = Object.values(league.players)[0]!;
function render(content: ReactNode, separate = false) {
  return renderToStaticMarkup(h(LeagueLinks, { value: { league, visit: () => {}, separate } }, content));
}
it('renders native league-scoped links for new tabs including historical results', () => {
  expect(render(h(PlayerLink, { id: player.id }, player.name))).toContain(
    'href="/dynasty/test/player/' + encodeURIComponent(player.id) + '"',
  );
  expect(render(h(TeamLink, { id: league.userTeam }))).toContain('href="/dynasty/test/team/CSK"');
  expect(render(h(MatchLink, { id: 'F/1', year: 2030 }, 'Final'))).toContain(
    'href="/dynasty/test/scorecard/2030/F%2F1"',
  );
  expect(render(h(PlayerLink, { id: player.id }, player.name), true)).toContain('target="_blank" rel="noopener"');
  expect(render(h(TeamLink, { id: 'NR' }))).toBe('NR');
});
it('resolves whole names in commentary, skipping ambiguous names and partial words', () => {
  const linked = render(
    h(LeagueMentions, { league, children: h(Mentions, { children: player.name + ' (CSK) vs CSKA.' }) }),
  );
  expect(linked.match(/<a /g)).toHaveLength(2);
  const duplicate = { ...player, id: player.id + '-duplicate' };
  const index = mentionIndex({ teams: {}, players: { [player.id]: player, [duplicate.id]: duplicate } });
  expect(index.size).toBe(0);
});
