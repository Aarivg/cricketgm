/**
 * Full browser check against the production build, in real time (about 10 minutes):
 *   1. a complete solo auction, including a reload part-way
 *   2. a room with two separate browser sessions: create, join, rival bids on one lot, a refresh, finish, compare
 * Needs Chrome or Chromium. Set CHROME_PATH if it is not at /usr/bin/google-chrome.
 */
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const PORT = Number(process.env.E2E_PORT ?? 3199);
const URL = `http://localhost:${PORT}`;
const OUT = 'e2e/output';
mkdirSync(OUT, { recursive: true });
const only = process.argv[2];

const srv = spawn('node', ['dist/server/index.js'], { env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT) }, stdio: 'inherit' });
for (let i = 0; ; i++) {
  try { if ((await fetch(`${URL}/healthz`)).ok) break; } catch { /* starting */ }
  if (i > 50) throw new Error('Server did not start');
  await new Promise((r) => setTimeout(r, 100));
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors: string[] = [];
async function session(width: number, height: number): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1 })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return page;
}
const shot = (p: Page, name: string) => p.screenshot({ path: `${OUT}/${name}.png` });
const step = (t: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${t}`);

/** Clicks the same controls a person would: bids while `wants` says so, else sits out, and resumes set breaks. */
const autoplay = (p: Page, opts: { every: number; maxBids: number }) => p.evaluate(({ every, maxBids }) => {
  const w = window as unknown as { __auto?: ReturnType<typeof setInterval> };
  clearInterval(w.__auto);
  let lot = ''; let mine = 0;
  w.__auto = setInterval(() => {
    const go = document.querySelector<HTMLButtonElement>('.break-go button');
    if (go) { go.click(); return; }
    const stage = document.querySelector<HTMLElement>('.stage');
    if (!stage || stage.dataset.status !== 'open') return;
    if (stage.dataset.lot !== lot) { lot = stage.dataset.lot!; mine = 0; }
    const n = Number(lot.slice(1));
    const bid = document.querySelector<HTMLButtonElement>('[data-testid=bid]')!;
    if (n % every === 0 && mine < maxBids) { if (bid.getAttribute('aria-disabled') === 'false') { mine++; bid.click(); } return; }
    document.querySelector<HTMLButtonElement>('.btn-pass:not(:disabled)')?.click();
  }, 120);
}, opts);

interface Table { digest: string; rows: { team: string; score: string; text: string }[] }
const table = (p: Page): Promise<Table> => p.evaluate(() => {
  const t = document.querySelector<HTMLElement>('[data-testid=table]')!;
  return {
    digest: t.dataset.digest!,
    rows: [...t.querySelectorAll<HTMLElement>(':scope > li')].map((li) => ({ team: li.dataset.team!, score: li.dataset.score!, text: li.querySelector('.tr-text small')!.textContent! })),
  };
});
const noSideScroll = async (p: Page, where: string) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} scrolls sideways`);
};

async function solo(): Promise<void> {
  step('Solo: start as KKR on a phone-sized screen');
  const p = await session(390, 844);
  await p.goto(URL); await p.click('text=Single auction');
  await noSideScroll(p, 'Home');
  await p.click('[data-id=KKR]');
  await shot(p, 'solo-1-home');
  await p.click('text=Play solo'); await p.click('text=Quick'); await p.click('text=Start auction');
  await p.waitForSelector('.stage');
  await noSideScroll(p, 'Auction');

  // Keyboard: B bids.
  await p.waitForSelector('[data-testid=bid][aria-disabled=false]');
  await p.keyboard.press('b');
  await p.waitForFunction(() => document.querySelector('[data-testid=bids]')?.textContent?.includes('(You)'));
  await shot(p, 'solo-2-bid');

  step('Solo: reload mid-lot and continue');
  const before = await p.textContent('.player h1');
  await p.reload();
  await p.click('text=Continue it');
  assert.equal(await p.textContent('.player h1'), before);
  await p.click('.bar >> text=Resume');

  await p.waitForSelector('.call-once', { timeout: 60_000 }); await shot(p, 'solo-3-going-once');
  await p.waitForSelector('[data-status=sold]', { timeout: 60_000 }); await shot(p, 'solo-4-sold');
  await autoplay(p, { every: 4, maxBids: 12 });
  await p.waitForSelector('[data-status=unsold]', { timeout: 900_000, state: 'attached' }); await shot(p, 'solo-5-unsold');
  await p.waitForSelector('[data-testid=table]', { timeout: 900_000 });
  const t = await table(p);
  assert.equal(t.rows.length, 10);
  await noSideScroll(p, 'Results');
  await shot(p, 'solo-6-results');
  await p.screenshot({ path: `${OUT}/solo-7-results-full.png`, fullPage: true });
  step(`Solo finished: ${t.rows.map((r) => `${r.team} ${Number(r.score) / 10}`).join(', ')}`);
  await p.click('text=Play again');
  await p.waitForSelector('.team-grid');
  await p.context().close();
}

async function room(): Promise<void> {
  step('Room: A creates, B joins from the link');
  const a = await session(1440, 900);
  const b = await session(390, 844);
  await a.goto(URL); await a.click('text=Single auction');
  await a.click('[data-id=CSK]');
  await a.fill('input[autocomplete=nickname]', 'Asha');
  await a.click('text=Create room');
  await a.waitForSelector('.lobby');
  const link = (await a.textContent('.link-line'))!;
  assert.match(link, /\/room\/[A-Z2-9]{5}$/);
  await b.goto(link);
  await b.fill('input[autocomplete=nickname]', 'Ben');
  await b.click('button:has-text("Join room")');
  await b.waitForSelector('.lobby');
  assert.equal(await b.locator('[aria-label="Claim Chennai Super Kings"]').count(), 0, 'a taken franchise cannot be claimed');
  assert.equal(await b.locator('text=Start auction').count(), 0, 'only the host can start');
  await b.click('[aria-label="Claim Mumbai Indians"]');
  await a.waitForSelector('.claim-owner:has-text("Ben")');
  assert.match((await a.textContent('.lobby-grid'))!, /8 of 10 seats remaining/);
  await a.click('text=Quick');
  await noSideScroll(b, 'Lobby');
  await shot(a, 'room-1-lobby-host'); await b.screenshot({ path: `${OUT}/room-1-lobby-guest.png`, fullPage: true });
  await a.click('text=Start auction');

  step('Room: both bid on the same lot');
  await Promise.all([a.waitForSelector('.stage'), b.waitForSelector('.stage')]);
  const lotA = await a.getAttribute('.stage', 'data-lot');
  for (const p of [a, b]) {
    await p.waitForSelector('[data-testid=bid][aria-disabled=false]');
    await p.click('[data-testid=bid]');
  }
  const bothIn = () => { const t = document.querySelector('[data-testid=bids]')?.textContent ?? ''; return t.includes('(You)') && (t.includes('(Asha)') || t.includes('(Ben)')); };
  for (let i = 0; i < 12; i++) {
    if ((await a.evaluate(bothIn)) && (await b.evaluate(bothIn))) break;
    for (const p of [a, b]) await p.evaluate(() => { const x = document.querySelector<HTMLElement>('[data-testid=bid]'); if (x?.getAttribute('aria-disabled') === 'false') x.click(); });
    await a.waitForTimeout(250);
  }
  assert.ok((await a.evaluate(bothIn)) && (await b.evaluate(bothIn)), 'each session sees both people bidding on the lot');
  assert.equal(await b.getAttribute('.stage', 'data-lot'), lotA);
  await shot(a, 'room-2-live-host'); await shot(b, 'room-2-live-guest');

  step('Room: refresh B mid-auction');
  await b.reload();
  await b.waitForSelector('.stage');
  const purse = (p: Page, id: string) => p.evaluate((t) => [...document.querySelectorAll('.floor button')].map((x) => x.getAttribute('aria-label')!).find((l) => l.startsWith(t)), id);
  assert.match((await purse(b, 'Mumbai Indians'))!, /your franchise/, 'B is back in the same seat');
  assert.equal(await a.locator('text=(away)').count(), 0);

  step('Room: play to the end');
  const progress = setInterval(async () => step(`  room at ${await a.textContent('.lot-line').catch(() => '-')}`), 45_000);
  await autoplay(a, { every: 5, maxBids: 8 });
  await autoplay(b, { every: 5, maxBids: 8 });
  let refreshed = false;
  for (;;) {
    if (await a.locator('[data-testid=table]').count()) break;
    const n = Number((await a.getAttribute('.stage', 'data-lot').catch(() => null))?.slice(1) ?? 0);
    if (!refreshed && n > 40) { // a second refresh, deep into the auction
      refreshed = true;
      await b.reload(); await b.waitForSelector('.auction'); await autoplay(b, { every: 5, maxBids: 8 });
    }
    await a.waitForTimeout(500);
  }
  clearInterval(progress);
  await b.waitForSelector('[data-testid=table]');
  const [ta, tb] = [await table(a), await table(b)];
  assert.deepEqual(ta, tb, 'both sessions show the same final table');
  for (const p of [a, b]) assert.match((await p.textContent('.results'))!, /matches the server/);
  await shot(a, 'room-3-results-host'); await shot(b, 'room-3-results-guest');
  step(`Room finished, result code ${ta.digest} in both: ${ta.rows.map((r) => `${r.team} ${Number(r.score) / 10}`).join(', ')}`);

  await a.click('text=Play again');
  await b.waitForSelector('.lobby');
  step('Room: play again returns both to the lobby');
}

try {
  await Promise.all([only !== 'room' && solo(), only !== 'solo' && room()]);
  assert.deepEqual(errors, [], 'no browser errors');
  console.log('PASS');
} catch (e) {
  console.error('FAIL', e, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  srv.kill();
}
