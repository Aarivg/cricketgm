# Paddle Up

Run an IPL franchise. Two ways to play:

- **Single auction:** one quick 2027 mini-auction with the 99 strongest players on the real list, solo against nine AI teams or in a live room with friends.
- **Dynasty:** redo the real 2027 mini-auction, play the season with the squad you build, then run retentions, mega auctions and mini-auctions through the final real-player intake in 2039. Keep ten teams or expand to fourteen. Matches use the Impact Player rule and have injuries, ratings move each season on how players actually performed, and every team's overall (best lawful XI) shows live through the auction, the table and the recap. Solo only. See [DYNASTY.md](DYNASTY.md).

No accounts and no payments. This project is not affiliated with the IPL, the BCCI or any team. Every player is a real cricketer. The four expansion franchises, all ratings, and everything after the 2027 opening state are made up by the game.

## Run it

Needs Node 20 or newer and Git.

```bash
git clone https://github.com/AarivG/paddle-up.git
cd paddle-up
npm install
npm run dev
```

Open http://localhost:3000. The server also prints a network address so phones on the same Wi-Fi can join a room. Set `PORT` to use a different port.

To check everything works: `npm test` (about a minute), then `npm run test:e2e:dynasty` if you have Chrome.

| Command | What it does |
| --- | --- |
| `npm run dev` | App and multiplayer server on one port, with live reload |
| `npm run build` then `npm start` | Production build and server |
| `npm test` | 168 engine, AI, pricing, scoring, data, live-socket, dynasty, Impact Player, progression, team-overall and newcomer tests (a couple of minutes) |
| `npm run test:e2e` | Plays a full solo auction and a full two-browser room in real Chrome (about 7 minutes). Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`. |
| `npm run test:e2e:dynasty` | Plays a dynasty from the 2027 auction through both expansion drafts to the end of 2039 in real Chrome, with reloads, export and import (about 3 minutes) |
| `npm run typecheck` | TypeScript check |
| `npm run data:validate [file]` | Checks a dataset file and lists every problem |
| `npm run data:balance [games]` | Simulates AI-only auctions and shows how often each team wins |
| `npm run data:pacing [auctions]` | Plays seeded 2027 auctions and shows AI bids, buys and open places in the early, middle and late thirds |
| `npm run data:prices [auctions] [all\|out]` | Plays seeded 2027 auctions and shows prices by rating, the dearest sales and any good player left unsold. `out` has your team buy nobody. |
| `npm run data:progression [seeds] [last season]` | Plays whole all-AI dynasties and checks that ratings follow performance, that rating still predicts results, and that low-rated players can rise |
| `npm run data:quick` | Rebuilds the 99-player list for single auctions from the 2027 file |
| `npm run build:solo` | One offline HTML file with solo auctions and Dynasty, in `dist/solo` |

## How it fits together

```
data/      versioned rules and dataset JSON
shared/    auction engine, AI, scoring, message formats (no I/O, used by both sides)
shared/dynasty/  match engine, season, owners, offseason, saves
server/    HTTP + WebSocket server, one Room object per room
client/    React UI
tests/     unit and socket tests
e2e/       real-browser run
```

`shared/engine.ts` holds the rules as pure functions: state and a time go in, new state comes out. `shared/runner.ts` adds the timers and AI turns. A solo game runs that runner in the browser. A room runs the same runner on the server. Dynasty auctions use both as well, with their own players, limits and owner valuations passed in.

## Single auction rules

- Money is whole lakhs everywhere (100 lakh = ₹1 crore) and is only formatted as crore for display.
- The pre-retention total is ₹130 Cr. Each franchise's remaining purse is stored separately and is never worked out from that total.
- Up to 25 players and 8 overseas per squad. The four-overseas limit applies only to the suggested XI on the results screen.
- No Right to Match. Unsold players do not come back.
- Bids go up one step at a time: ₹10 lakh below ₹1 Cr, ₹20 lakh below ₹2 Cr, ₹25 lakh below ₹5 Cr, then ₹50 lakh.
- A valid bid near the end pushes the close back so nobody can snipe. It never shortens the clock.
- **Sit out** skips the current player. When nobody human is still in, the lot plays out quickly. You can bid again while it is open.
- The best players are called first, in rating tiers (80 and over, 77 to 79, 74 to 76, 70 to 73, 65 to 69, 60 to 64, under 60), highest rating first within each tier. Role only breaks ties. Tiers with more than 30 players are called in parts. The auction ends after the last lot, or when every squad is full.

All of this is in `data/rules.v1.json`: increments, clock speeds, extension window, limits, reconnect grace and score weights. The increments and clock speeds were chosen for pace of play and are not official regulations.

### AI teams

AI teams are the same owners as in Dynasty, with the same prices and pacing. [DYNASTY.md](DYNASTY.md#ai-owners) explains how they decide. The seed stays on the server until a game ends, because it would reveal every AI limit.

### Scores

Scores are out of 100 and depend only on the final squads and prices.

| Part | Points | How |
| --- | --- | --- |
| Roster quality | 38 | Average rating of the best XI with at most four overseas. 66 scores 0, 86 scores full marks. |
| Auction gain | 18 | How far the average of your best 15 rose from the players you had retained. Five points scores full marks, so a weak start is no handicap. |
| Role balance | 17 | Progress towards 6 batters, 2 keepers, 5 all-rounders, 6 pace and 3 spin. Loses a fifth if no balanced XI is possible. |
| Depth | 17 | Average rating of the next seven players, from 50 to 76. Missing players count as zero. |
| Auction value | 10 | Going rate of your buys against what you paid. Even money scores half. |

Ties go to the higher quality score, then the larger purse left, then team id. The results screen shows a short code made from the final rosters and scores. In a room it is compared with the server's code.

## Multiplayer behaviour

- The server owns the clock, bids, rosters and purses. Browsers send requests and draw snapshots.
- Messages are handled one at a time in arrival order, so the first valid claim or bid wins.
- Every bid carries a request id and a lot id. Repeats get the original answer and are never applied twice. Bids for an earlier lot are rejected.
- Every snapshot has a version. A client ignores older ones and gets a full snapshot when it joins or reconnects.
- Refreshing keeps your seat. If you close the tab, open the room link again in the same browser to take the seat back.
- If the host is gone for 20 seconds, host controls pass to the next person. The auction carries on.
- A disconnected player's seat is held for the rest of the auction and simply does not bid. Choosing **Leave** hands the franchise to AI.
- If everyone disconnects, the clock stops until someone returns. Empty rooms close after 15 minutes.

## Data provenance

| File | Status | Source | Date |
| --- | --- | --- | --- |
| `data/ipl-2027-auction-data.json` | Supplied 2027 data, used everywhere | Provided by the project owner. Its `metadata.sources` lists the official and press pages behind it | Snapshot of 2026-12-16, marked verified 2026-12-17 |
| `data/real-2027-quick.v1.json` | The real squads and purses, and the 99 strongest of the 296 auction players | Built from the two files around it by `scripts/build-quick-data.ts` | 2026-12-17 |
| `data/dynasty-estimates-2027.v1.json` | Game-only ratings, birth years and bowling styles | Written for this game. Not official and not statistics | 2026-12-17 |
| `data/real-newcomers.v1.json` | 152 real cricketers who join Dynasty from 2028 to 2035. Names, countries, roles, ages and reserve prices are real; joining years and ratings are not. | The IPL auction list of December 2025, [as published by InsideSport](https://www.insidesport.in/?p=1184828) | 2026-12-17 |
| `data/real-youth.v1.json` | 162 additional real players from BCCI and ICC youth squads, with sources and simulated auction debuts through 2039. |
| `data/real-indian-additions.v1.json` | 63 more real Indian cricketers who join Dynasty from 2028 to 2035, eight a season | Uncapped players from the IPL 2025 auction list (via InsideSport and an ESPNcricinfo table) and capped or domestic regulars from public record; birth years approximate | 2026-12-18 |
| `data/expansion-teams.v1.json` | Fictional franchises that join Dynasty in 2028 and 2031 | Invented for this game | 2026-12-17 |
| `data/franchises.v1.json` | Team names and display colours | Colours chosen for legibility, not brand assets | 2026-12-17 |
| `data/dynasty-rules.v1.json` | Dynasty house rules | Chosen for this game | 2026-12-17 |
| `data/rules.v1.json` | Simulator settings | Squad, overseas and ₹130 Cr limits from the project brief. Everything else chosen for play. | 2026-12-17 |

**Before you publish this.** The supplied 2027 file draws on lists published on iplt20.com. That site's [terms](https://www.iplt20.com/terms-and-conditions), checked on 2026-12-17, do not allow its content to be reproduced, distributed or used in derivative works without written permission. Whether that covers facts such as names and salaries is a legal question this project does not answer. Check it before you put this on a public site. Every mode uses real names, so this applies to single auctions and live rooms as well as Dynasty.

**To use your own data in the single auction:**

1. Copy `data/real-2027-quick.v1.json` to a new versioned file, such as `data/licensed-2027.v1.json`.
2. Fill it in. Set `official`, `label`, `source`, `sourceUrl`, `asOf` and `notice` to match where it came from. An official file must have a source URL.
3. Run `npm run data:validate data/licensed-2027.v1.json`.
4. Change the dataset import at the top of `shared/data.ts`. The AI owners value players from the 2027 file, so a different player list also needs its own owners in `shared/quick.ts`.

Retained salaries plus purse may add up to less than ₹130 Cr, because real purses can include trade and retention charges. They may not add up to more. Ratings always need your own source, as official lists do not include them.

## Deploy

Any host that runs a long-lived Node process and allows WebSockets will work, such as Render, Railway, Fly.io or a VPS. Serverless functions will not, because rooms need a process that stays up.

- **Build:** `npm ci --include=dev && npm run build`
- **Start:** `npm start`
- **Health check:** `/healthz`
- **Docker:** `docker build -t paddle-up . && docker run -p 3000:3000 paddle-up`

| Variable | Use |
| --- | --- |
| `PORT`, `HOST` | Where to listen. Defaults to `3000` and `0.0.0.0`. |
| `ALLOWED_ORIGINS` | Comma-separated site origins allowed to open sockets, such as `https://auction.example.com`. Leave unset to allow all. Set it in production. |
| `VITE_WS_URL` | Build-time socket address, only if the page and server are on different hosts |

**Run exactly one instance.** Rooms live in memory, so a restart or deploy ends live auctions, and two instances would not see each other's rooms. Scaling past one process needs shared room storage or routing by room code.
