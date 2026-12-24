import { strict as assert } from 'node:assert';
import type { Page } from 'playwright-core';

/** Start with a saved regular season, on either the static or server build. */
export async function checkNavigation(p: Page) {
  const go = async (tab: string) => {
    if (await p.isVisible('.gm-toggle')) await p.click('.gm-toggle');
    await p.click('.gm-nav [data-page="' + tab + '"]');
  };
  const ready = async (selector: string) => {
    await p.waitForSelector(selector);
  };
  const width = async () => assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  const dashboard = p.url();
  assert.match(dashboard, /(#\/league|\/dynasty)\/[\w-]+\/dashboard$/);
  const newTab = async (selector: string, expected: string) => {
    const link = p.locator(selector).first();
    await link.scrollIntoViewIfNeeded();
    const initial = p.url();
    const position = await p.evaluate(() => scrollY);
    const destination = await link.evaluate((el) => (el as HTMLAnchorElement).href);
    const [opened] = await Promise.all([p.context().waitForEvent('page'), link.click({ button: 'middle' })]);
    try {
      await opened.waitForSelector(expected);
      assert.equal(opened.url(), destination);
      assert.equal(p.url(), initial);
      assert.equal(await p.evaluate(() => scrollY), position);
    } finally {
      await opened.close();
    }
  };
  await go('table');
  await ready('.ladder-team');
  const standings = p.url();
  assert.ok(standings.endsWith('/standings'));
  await newTab('a.ladder-team', '.gm-detail .pname');
  await p.locator('.ladder-team').first().click();
  await ready('.gm-detail .pname');
  const team = p.url();
  assert.match(team, /\/team\//);
  await width();
  const row = p.locator('.gm-detail .pname').last();
  await row.scrollIntoViewIfNeeded();
  const scroll = await p.evaluate(() => scrollY);
  await row.click();
  await ready('.player-tags');
  assert.match(p.url(), /\/player\//);
  await p.click('.gm-detail .gm-tabs >> text=Stats');
  await width();
  await p.reload();
  await ready('.gm-detail h3:has-text("Seasons")');
  await p.goBack();
  await ready('.gm-detail .pname');
  assert.equal(p.url(), team);
  assert.ok(Math.abs((await p.evaluate(() => scrollY)) - scroll) < 2);
  await p.goBack();
  await ready('.ladder-team');
  assert.equal(p.url(), standings);
  await p.goForward();
  await ready('.gm-detail .pname');
  assert.equal(p.url(), team);
  await go('fixtures');
  await p.selectOption('[aria-label="Franchise"]', 'MI');
  await p.click('.gm-tabs >> text=Upcoming');
  await p.selectOption('[aria-label="Round"]', { index: 1 });
  const round = await p.inputValue('[aria-label="Round"]');
  await newTab('.season-log a', '.ground-report');
  await p.locator('.season-log tbody tr td:nth-child(7) a').first().click();
  await ready('.ground-report');
  assert.match(p.url(), /\/scorecard\/\d{4}\//);
  await p.reload();
  await ready('.ground-report');
  await p.click('.gm-detail >> text=← Back');
  await ready('.season-log');
  assert.equal(await p.inputValue('[aria-label="Franchise"]'), 'MI');
  assert.equal(await p.inputValue('[aria-label="Round"]'), round);
  assert.equal(await p.innerText('.gm-tabs [aria-pressed=true]'), 'Upcoming');
  await go('roster');
  await p.selectOption('.player-filters [aria-label="Team"]', 'MI');
  await p.fill('[aria-label="Find a player"]', 'a');
  await p.locator('.gm-data thead button').last().click();
  const list = await p.locator('.gm-data .pname').allTextContents();
  await newTab('.gm-data a.pname', '.player-tags');
  assert.equal(await p.inputValue('[aria-label="Find a player"]'), 'a');
  await p.locator('.gm-data .pname').first().click();
  await ready('.player-tags');
  await p.goBack();
  await ready('.gm-data .pname');
  assert.equal(await p.inputValue('[aria-label="Find a player"]'), 'a');
  assert.equal(await p.inputValue('.player-filters [aria-label="Team"]'), 'MI');
  assert.deepEqual(await p.locator('.gm-data .pname').allTextContents(), list);
  await go('home');
  await ready('.gm-record');
  assert.equal(p.url(), dashboard);
}
