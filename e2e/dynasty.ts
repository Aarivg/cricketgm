/**
 * Dynasty in a real browser on a phone-sized screen, against the production build:
 * new dynasty, bid on a lot, reload mid-bid, finish 2027 with an edited XI, reload mid-season, playoffs,
 * 2028 retentions and mega auction with another reload, export and import, then the expansion drafts and on to 2039.
 */
import { checkNavigation } from './navigation.ts';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { openSave, readExport } from '../shared/dynasty/save.ts';

const PORT = Number(process.env.E2E_PORT ?? 3198), URL = `http://localhost:${PORT}`, OUT = 'e2e/output';
mkdirSync(OUT, { recursive: true });
const srv = spawn('node', ['dist/server/index.js'], { env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT) }, stdio: 'ignore' });
for (let i = 0; ; i++) { try { if ((await fetch(`${URL}/healthz`)).ok) break; } catch { /* starting */ } if (i > 50) throw new Error('Server did not start'); await new Promise((r) => setTimeout(r, 100)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors: string[] = [];
const step = (t: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${t}`);
let shots = 0;
const shot = async (p: Page, name: string) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} scrolls sideways`);
  await p.screenshot({ path: `${OUT}/dynasty-${String(++shots).padStart(2, '0')}-${name}.png` });
};
/** Reads the save straight from the browser's storage. */
const stored = (p: Page) => p.evaluate(() => new Promise<{ league: any; live: any }>((ok, no) => { // eslint-disable-line
  const r = indexedDB.open('paddleup-dynasty'); r.onerror = () => no(r.error);
  r.onsuccess = () => { const id = location.pathname.split('/')[2]!; const t = r.result.transaction(['leagues', 'live']); const a = t.objectStore('leagues').get(id), b = t.objectStore('live').get(id); t.oncomplete = () => { r.result.close(); ok({ league: a.result, live: b.result ?? null }); }; };
}));
const saved = (p: Page) => p.waitForSelector('.save-saved');
const check = async (p: Page, where: string) => { const r = openSave((await stored(p)).league); assert.ok(r.ok, `${where}: ${r.ok ? '' : r.message}`); return r.league; };
const lotName = (p: Page) => p.textContent('.player h1');
async function skipToEnd(p: Page) { await p.click('.skip-row >> text=To the end'); await p.click('.dialog .btn-main'); await p.waitForSelector('text=The hammer is down'); }
async function toPlayoffs(p: Page) { while (await p.locator('.sim-row >> text=Sim to playoffs').count()) { await p.click('.sim-row >> text=Sim to playoffs'); await p.waitForSelector('.toast', { timeout: 60_000 }); await p.waitForSelector('.sim-row .btn-main:not(:disabled), .champ'); } while (await p.locator('text=Finish the league stage').count()) { await p.click('text=Finish the league stage'); await p.waitForSelector('.sim-row button:text-matches("Play (Qualifier|Wild card) 1")'); } }
async function playoffs(p: Page) {
  const l = await check(p, 'playoff draw');
  const rounds = Object.keys(l.teams).length >= 12 ? 5 : 4;
  for (let i = 0; i < rounds; i++) {
    await p.waitForSelector('.sim-row .play-now:not(:disabled)');
    if (i === 0 && l.season === 2027) {
      const press = (name: string) => p.getByRole('button',{ name, exact:true }).click();
      await press('Watch live');
      await press('Pause');
      await press('End over');
      const score = await p.innerText('.live-score');
      assert.ok(score.includes('1.0'));
      await press('Back');
      await press('Watch live');
      assert.equal(await p.innerText('.live-score'),score);
      await press('End innings');
      await press('Next ball');
      await shot(p,'live-playoff');
      await press('Skip to result');
      await press('Continue playoffs');
    } else {
      await p.click('.sim-row .play-now');
      await p.waitForSelector('.toast');
    }
    await saved(p);
  }
  await p.waitForSelector('.champ');
  assert.equal((await check(p, 'final')).history.at(-1)!.playoffs.length, rounds);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const navigate = async (label: string) => {
    if (await p.isVisible('.gm-toggle')) await p.click('.gm-toggle');
    await p.getByRole('navigation', { name: 'League pages' }).getByText(label, { exact: true }).click();
  };
  step('New dynasty as DC');
  await p.goto(URL); await p.click('text=New league');
  await p.click('[data-id=DC]'); await p.fill('label:has-text("Seed") input', 'e2e-seed'); await p.fill('label:has-text("Dynasty name") input', 'Capital Gains');
  await p.click('summary:has-text("House rules")');
  assert.ok(await p.isChecked('label:has-text("Expansion teams") input'), 'Expansion is on by default');
  await p.click('text=Start the 2027 auction');
  await p.click('[aria-label="Target Matheesha Pathirana"]');
  await p.click('text=Enter the auction');

  step('Bid, then reload with the bid standing');
  await p.click('.skip-row >> text=Next target'); // the first unstarred lot is skipped; the target is next
  await p.waitForFunction(() => document.querySelector('.player h1')?.textContent === 'Matheesha Pathirana');
  await p.keyboard.press('b');
  await p.waitForFunction(() => document.querySelector('[data-testid=bids]')?.textContent?.includes('(You)'));
  await p.click('.bar >> text=Pause'); await p.waitForFunction(() => document.querySelector('.call')?.textContent === 'Paused');
  await p.waitForTimeout(200);
  const before = { lot: await lotName(p), bids: await p.textContent('[data-testid=bids]'), purse: (await stored(p)).live.teams.DC.purse };
  await shot(p, 'live-bid');
  await p.reload(); await p.waitForSelector('.stage');
  assert.equal(await lotName(p), before.lot); assert.equal(await p.textContent('[data-testid=bids]'), before.bids);
  assert.equal((await stored(p)).live.teams.DC.purse, before.purse);
  await p.click('.bar >> text=Resume');
  // Keep bidding until the player is ours or sold.
  await p.evaluate(() => { const w = window as any; w.auto = setInterval(() => { const b = document.querySelector<HTMLButtonElement>('[data-testid=bid]'); if (document.querySelector('.player h1')?.textContent === 'Matheesha Pathirana' && b?.getAttribute('aria-disabled') === 'false') b.click(); }, 150); }); // eslint-disable-line
  await p.waitForFunction(() => /Sold to you/.test(document.querySelector('.call')?.textContent ?? ''), null, { timeout: 240_000 });
  await shot(p, 'won');
  // The sale shows what the buy did to the team's overall, and the Teams tab ranks every franchise.
  assert.match((await p.textContent('.sale-effect')) ?? '', /Matheesha Pathirana takes DC from [\d.]+ to [\d.]+/);
  await p.click('[role=tab] >> text=Teams'); await p.locator('#panel-teams .strength').screenshot({ path: `${OUT}/dynasty-overalls-auction.png` });
  assert.match((await p.textContent('.strength-me')) ?? '', /Your overall [\d.]+ is \d+(st|nd|rd|th) of 10/);
  await p.click('[role=tab] >> text=Bids');
  await p.evaluate(() => clearInterval((window as any).auto)); // eslint-disable-line
  await skipToEnd(p); await shot(p, 'summary');
  await p.reload(); await p.waitForSelector('text=The hammer is down'); // finished but not yet applied: nothing charged twice
  await p.click('text=Start the 2027 season'); await p.waitForSelector('text=Sim next match'); await saved(p);
  let l = await check(p, 'season start');
  const mp = Object.values(l.players).find((x) => x.name === 'Matheesha Pathirana')!;
  assert.equal(mp.contract?.teamId, 'DC');
  assert.equal(l.transactions.filter((t) => t.playerId === mp.id && t.type === 'bought').length, 1);
  const spent = l.transactions.filter((t) => t.teamId === 'DC' && (t.type === 'bought' || t.type === 'signed')).reduce((n, t) => n + t.amount!, 0);
  assert.equal(l.teams.DC!.purse, 3950 - spent);
  step(`Won Pathirana for ${mp.contract!.salary} lakh, purse debited once`);

  await checkNavigation(p);
  await navigate('Roster');
  await p.waitForSelector('tr.in-xi');
  assert.equal(await p.locator('tr.in-xi').count(), 11);
  await p.locator('button.start-deal').first().click();
  assert.equal(await p.locator('.trade-list tr.picked').count(), 1);
  await shot(p, 'build-trade');
  await p.click('text=Save trade'); await saved(p);
  await navigate('Saved trades');
  await p.click('text=Open draft');
  assert.equal(await p.locator('.trade-list tr.picked').count(), 1);
  await navigate('Notes');
  await p.fill('#note','Check pace depth / auction');
  await p.click('text=Save note'); await saved(p);
  await p.click('.gm-toggle');
  await p.click('.group-toggle[aria-label="League"]');
  assert.equal(await p.isVisible('#nav-League'), false);
  await p.keyboard.press('Escape');
  await p.keyboard.press('/'); await p.fill('.gm-query','Daily schedule'); await p.keyboard.press('Enter');
  await p.waitForSelector('.match-day');
  await p.click('.gm-toggle');
  assert.ok(await p.isVisible('#nav-League'));
  await p.keyboard.press('Escape');
  await navigate('Player ratings');
  await p.locator('.gm-star').first().click();
  await saved(p);
  const compare = p.locator('.gm-data input[type=checkbox]');
  await compare.nth(0).check(); await compare.nth(1).check();
  await p.click('text=Compare (2/3)'); await p.waitForSelector('text=Player comparison');
  await p.keyboard.press('Escape');
  await navigate('Watch list');
  assert.equal(await p.locator('.gm-data tbody tr').count(), 1);
  await p.keyboard.press('/'); await p.fill('.gm-query', 'Kohli'); await p.keyboard.press('Enter');
  await p.waitForSelector('.player-tags');
  await p.click('.gm-detail .gm-tabs >> text=Stats');
  await p.waitForSelector('.gm-detail h3:has-text("Seasons")');
  await p.goBack();
  await navigate('Dashboard');
  await p.selectOption('.match-plan select', 'field');
  await navigate('Finances');
  await p.click('text=Upgrade for');
  await saved(p);
  await shot(p, 'club');
  step('Edit the XI, sim a match, reload, carry on');
  await navigate('Squad and XI');
  await p.click('.xi li:first-child .pname');
  await p.click('text=Scout for');
  await p.waitForSelector('text=Scout report');
  await shot(p, 'scouting');
  await p.goBack();
  await p.click('.xi li:nth-child(2) [aria-label$=" up"]'); await p.click('text=Save XI'); await p.waitForSelector('h2:has-text("Your XI")'); await shot(p, 'xi');
  await navigate('Dashboard');
  const strip=await p.locator('.gm-strip .strip-game').allInnerTexts();
  assert.ok(strip.length && strip.every(text=>text.includes('DC')));
  await p.click('.sim-row >> text=Watch live');
  await p.click('.live-controls >> text=Pause');
  assert.ok((await p.innerText('.live-title')).includes('DC'));
  await p.click('.live-controls >> text=End over');
  await p.waitForSelector('.live-feed a[href*="/player/"]');
  assert.equal(await p.getByText(/Live playoff race/i).count(), 0);
  const feed = p.locator('.live-feed');
  assert.equal(await feed.locator('h2').innerText(), 'Ball by ball');
  const deliveries = feed.locator('.live-time');
  const deliveryCount = await deliveries.count();
  await p.click('.live-controls >> text=Next ball');
  await deliveries.nth(deliveryCount).waitFor();
  assert.equal(await deliveries.count(), deliveryCount + 1);
  await feed.getByRole('button', { name: 'Highlights' }).click();
  await feed.getByRole('button', { name: 'All balls' }).click();
  assert.equal(await deliveries.count(), deliveryCount + 1);
  const commentary = await p.locator('.live-feed').boundingBox();
  const stats = await p.locator('.live-stats').boundingBox();
  assert.ok(commentary && stats && commentary.y < stats.y, 'Play by play first on mobile');
  await p.setViewportSize({width:1440, height:940});
  const right = await p.locator('.live-feed').boundingBox();
  const left = await p.locator('.live-stats').boundingBox();
  assert.ok(right && left && right.x >= left.x + left.width && Math.abs(right.y - left.y) < 2);
  await p.setViewportSize({width:390, height:844});
  await p.getByRole('button',{name:'Back',exact:true}).click();
  assert.equal((await check(p,'unfinished live league match')).fixtures.filter(f=>f.result).length,0);
  await p.click('text=Sim next match'); await p.waitForSelector('.toast'); await saved(p); await shot(p, 'hub');
  await p.click('text=Sim week'); await p.waitForSelector('text=A week has been played'); await saved(p);
  const played = (await check(p, 'mid-season')).fixtures.filter((f) => f.result).length;
  await p.reload(); await p.waitForSelector('text=Sim next match');
  const club = (await check(p, 'club after reload')).career;
  const office = await check(p, 'office after reload');
  assert.equal(office.gmNotes?.[0]?.text, 'Check pace depth / auction');
  assert.equal(office.savedTrades?.length, 1);
  assert.equal(club.academy, 1);
  assert.equal(club.toss, 'field');
  assert.equal(club.scouts.length, 1);
  assert.equal((await check(p, 'after reload')).fixtures.filter((f) => f.result).length, played);
  await toPlayoffs(p); await saved(p);
  await navigate('Award races');
  assert.deepEqual(await p.locator('.award-tables tbody').evaluateAll(tables=>tables.map(t=>t.children.length)),[10,10,10,10]);
  await shot(p,'award-races');
  await navigate('Team stats');
  const sumRuns = () => p.locator('.gm-data tbody tr').evaluateAll(rows => rows.reduce((n,row) => n + Number(row.children[2]?.textContent),0));
  const scored = await sumRuns();
  assert.ok(scored > 0);
  await p.getByRole('button',{ name: 'Bowling', exact: true }).click();
  assert.equal(await sumRuns(),scored);
  for (const t of ['Standings', 'League leaders', 'Schedule', 'History']) { await navigate(t); await p.waitForTimeout(60); await shot(p, t.toLowerCase()); }
  await navigate('Dashboard'); await playoffs(p); await shot(p, 'champions');
  await p.locator('section:has(> h2:has-text("Team overalls"))').screenshot({ path: `${OUT}/dynasty-overalls-recap.png` });
  await p.locator('section:has(> h2:has-text("Rating changes"))').screenshot({ path: `${OUT}/dynasty-rating-changes.png` });

  step('Season review: inspect the skill breakdown for a squad member');
  await p.locator('.r-rating.move + .r-name .pname').first().click();
  await p.locator('.gm-tabs').getByText('Development', { exact: true }).click();
  const review = p.locator('.player-development');
  await review.locator('.grade-detail').first().waitFor();
  assert.equal(await review.getByLabel('Review season').inputValue(), '2027');
  assert.match(await review.innerText(), /Total change/);
  await shot(p, 'development');
  await p.goBack();
  await review.waitFor({ state: 'hidden' });

  step('2028: retentions, reload, lock, mega auction, reload');
  await p.click('text=Go to the 2028 offseason'); await p.waitForSelector('button:text-is("Lock decisions")');
  await p.click('.choose li:nth-child(1) .btn'); await p.click('.choose li:nth-child(2) .btn'); await saved(p);
  const sum = await p.textContent('.sum'); assert.match(sum!, /₹103\.00 Cr to spend/); await shot(p, 'retentions');
  await p.reload(); await p.waitForSelector('.sum'); assert.equal(await p.textContent('.sum'), sum);
  await p.waitForSelector('text=Guwahati Monsoon and Indore Arrows join this season');
  await p.click('button:text-is("Lock decisions")'); await p.click('text=Lock and go to the expansion draft'); await p.waitForSelector('text=2028 expansion draft'); await saved(p); await shot(p, 'draft-start');
  await p.click('text=Next pick'); await p.click('text=Next pick'); await saved(p);
  l = await check(p, 'draft'); assert.equal(l.draft!.picks.length, 2); assert.equal(Object.keys(l.teams).length, 12);
  await p.reload(); await p.waitForSelector('text=Next pick'); assert.deepEqual((await check(p, 'draft after reload')).draft, l.draft);
  await p.click('text=Finish the draft'); await p.waitForSelector('text=The draft is done'); await shot(p, 'draft-done');
  await p.click('text=Go to the mega auction'); await p.waitForSelector('h1:has-text("2028 mega auction")'); await saved(p);
  l = await check(p, 'mega'); assert.equal(l.teams.DC!.purse, 10300); assert.equal(l.auction!.kind, 'mega'); await shot(p, 'mega');
  await p.click('summary:has-text("Right to Match")');
  await p.locator('[aria-label^="Match limit"]').first().fill('900');
  await saved(p);
  await shot(p, 'match-cards');
  await p.click('text=Enter the auction'); await p.waitForSelector('.stage'); assert.equal(await p.locator('.floor li').count(), 12); await p.click('.skip-row >> text=Next set'); await p.waitForTimeout(400); await shot(p, 'twelve-teams');
  await p.click('.bar >> text=Pause'); await p.waitForTimeout(250);
  const lot = await lotName(p); await p.reload(); await p.waitForSelector('.stage'); assert.equal(await lotName(p), lot);

  step('Export, import into a new slot, and compare');
  await p.click('.bar >> text=Leave'); await p.click('.dialog >> text=Leave auction'); await p.waitForSelector('.slots li >> text=Capital Gains');
  await p.click('.slots >> text=Resume'); await p.waitForSelector('.stage'); await skipToEnd(p); await p.click('text=Start the 2028 season'); await p.waitForSelector('text=Sim next match'); await saved(p);
  await p.click('text=Menu'); const dl = p.waitForEvent('download'); await p.click('text=Export to a file'); const file = await (await dl).path();
  const out = readExport(readFileSync(file, 'utf8')); assert.ok(out.ok); assert.deepEqual(out.league, (await check(p, 'export')));
  await p.click('text=Save and leave'); await p.waitForSelector('.slots');
  await p.setInputFiles('input[type=file]', { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"nope"}') }); await p.waitForSelector('[role=alert]');
  await p.setInputFiles('input[type=file]', file); await p.waitForSelector('text=Sim next match'); await saved(p);
  const copy = await check(p, 'import'); assert.notEqual(copy.id, out.league.id); assert.deepEqual(copy.players, out.league.players);
  await p.click('text=Menu'); await p.click('text=Save and leave'); await p.waitForSelector('.slots li:nth-child(2)'); await shot(p, 'slots');

  step('A second tab cannot overwrite newer progress');
  await p.click('.slots li:nth-child(1) >> text=Resume'); await p.waitForSelector('text=Sim next match');
  const other = await ctx.newPage(); await other.goto(p.url()); await other.waitForSelector('text=Sim next match'); await other.click('text=Sim next match'); await other.waitForSelector('.toast'); await saved(other);
  await p.click('text=Sim next match'); await p.waitForSelector('text=played on in another tab'); await other.close();
  await Promise.all([p.waitForEvent('load'), p.click('.banner-warn button')]); await p.waitForSelector('text=Sim next match');

  step('Play on to 2039');
  for (;;) {
    await toPlayoffs(p); await playoffs(p); await saved(p);
    l = await check(p, 'season end'); const h = l.history.at(-1)!;
    step(`  ${h.season}: ${h.champion} champions, DC ${h.user.note.toLowerCase()}`);
    if (l.season === 2039) break;
    await p.click('.btn-main >> text=offseason'); await p.waitForSelector('button:text-is("Lock decisions")'); await p.click('text=Suggest'); await saved(p);
    if (l.season === 2028) {
      await p.click('.transfer > summary');
      await p.fill('.transfer label:has-text("Annual salary") input', '0.1');
      await p.click('text=Make offer');
      await p.waitForSelector('text=The agent counters');
      await shot(p, 'negotiation');
    }
    await p.click('button:text-is("Lock decisions")'); await p.click('.dialog .btn-main');
    if (l.season + 1 === 2031) { await p.waitForSelector('text=2031 expansion draft'); await p.click('text=Finish the draft'); await p.click('text=Go to the mega auction'); }
    await p.waitForSelector('text=Enter the auction');
    if (l.season + 1 === 2031) assert.match((await p.textContent('h1'))!, /2031 mega auction/);
    await p.click('text=Enter the auction'); await p.waitForSelector('.stage'); if (l.season + 1 === 2031) { assert.equal(await p.locator('.floor li').count(), 14); await shot(p, 'fourteen-teams'); }
    await skipToEnd(p); await p.click('button:has-text("Start the ' + (l.season + 1) + ' season")'); await p.waitForSelector('text=Sim next match'); await saved(p);
  }
  assert.deepEqual(l.history.map((h) => h.season), [2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039]);
  await p.waitForSelector('text=Your dynasty, 2027 to 2039'); await shot(p, 'finale');
  const finalUrl = p.url();
  await p.click('.finale [aria-label^="Rename "]');
  await p.getByLabel('League name').fill('   ');
  assert.ok(await p.getByRole('button', { name: 'Save name' }).isDisabled());
  await p.getByLabel('League name').fill('  Delhi XI  ');
  await p.getByLabel('League name').press('Enter');
  await p.waitForSelector('.finale :text-is("Delhi XI")');
  await saved(p);
  assert.equal(p.url(), finalUrl);
  await p.click('text=Menu');
  await p.click('text=Save and leave');
  await p.click('.slots [aria-label="Rename Delhi XI"]');
  await p.getByLabel('League name').fill('Delhi Archive');
  await p.click('dialog >> text=Save name');
  await p.waitForSelector('.slots :text-is("Delhi Archive")');
  await p.goto(finalUrl);
  await p.reload();
  await p.waitForSelector('.finale :text-is("Delhi Archive")');
  const archive = await check(p, 'renamed completed league');
  assert.equal(archive.id, l.id);
  assert.deepEqual(archive.history, l.history);
  await p.click('text=See history and records'); await p.waitForSelector('h2:has-text("Hall of Fame")'); await shot(p, 'history-2039');
  assert.deepEqual(errors, [], 'no browser errors');
  console.log('PASS');
} catch (e) { console.error('FAIL', e, errors); process.exitCode = 1; } finally { await browser.close(); srv.kill(); }
