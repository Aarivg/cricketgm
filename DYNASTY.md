# Dynasty

Pick a franchise, redo the real 2027 mini-auction, play the season with the squad you actually build, then keep going: retentions, mega auctions, two waves of expansion teams, and a new season every year to 2035.

## Start or resume

1. Run the game (`npm install && npm run dev`) and choose **Play dynasty**.
2. **New dynasty** picks your team, name, seed and house rules. **Resume** opens a saved one at the exact step you left.
3. It saves by itself after every decision, bid and match. You can close the tab at any point, including mid-auction.

Up to eight dynasties are kept in this browser (IndexedDB). **Menu, Export to a file** makes a backup. In the single-file build, where downloads may be blocked, use **Copy export** instead. **Import a save** always creates a new slot and never overwrites one.

## What is real and what is simulated

| | Source |
| --- | --- |
| 2027 teams, 181 retained players and salaries, opening purses, 296-player pool, base prices, roles, May availability dates | **Supplied 2027 data:** `data/ipl-2027-auction-data.json` |
| Ratings, ages, bowling styles, potential, form | **Game only.** 321 known players have an estimate written for this game in `data/dynasty-estimates-2027.v1.json`. The other 156 get a role-based start from their base price plus a fixed per-player roll. None of these are official ratings. |
| Every bid, squad, fixture, score, stat, retirement and transfer | **Simulated.** Alternate history, not a forecast. |
| New players from 2028 on | **Real people.** 152 cricketers from the published December 2025 IPL auction list who are not in the 2027 file (`data/real-newcomers.v1.json`). Their names, countries, roles and ages are real. When they join and how good they become is simulated. No player is ever invented. |
| Expansion franchises | **Fictional.** Guwahati Monsoon, Indore Arrows, Ranchi Cascades and Vizag Mariners are made up for this game. |
| Rules after 2027 | **House rules.** Not official IPL regulations. |

The real winning bids are not in the game. The file's `historicalOutcome` totals are not used.

Player pages keep the two apart: "From the 2027 file" on one side, "In this game" on the other.

## The loop

**Auction, season, playoffs, recap, offseason, auction.** In 2028 and 2031 an expansion draft comes between the offseason and the mega auction. 2035 is the last season and ends with a summary of your dynasty.

- **Auction.** The same engine as the single auction. Star players as targets, then use **Next target**, **Next set** or **To the end** to skip. Skipped lots are played by the AI teams under normal rules, instantly. At the end you can have the AI bid for you or sit out.
- **Season.** 14 matches each, seven home and seven away: 70 league matches with 10 teams, 84 with 12 and 98 with 14. **Sim next match**, **Sim week** and **Sim to playoffs** all play the same matches and give the same results. Simming stops halfway, after three straight defeats, when one of your players is injured, when an unavailable player becomes available, when your XI is not lawful, and at the end of the league stage.
- **Playoffs.** Qualifier 1 (1 v 2), Eliminator (3 v 4), Qualifier 2 (loser of Q1 v winner of the Eliminator), Final.
- **Offseason.** Everyone ages once. Some retire, expired deals end, new players arrive. You retain (mega) or release (mini), and see the exact purse before you lock.

### Expansion draft

| | Teams join | League |
| --- | --- | --- |
| 2028 | Guwahati Monsoon (youth rebuild), Indore Arrows (star chasing) | 12 |
| 2031 | Ranchi Cascades (value hunting), Vizag Mariners (win now) | 14 |

1. Every existing team locks its retentions. Everyone else is let go.
2. The new teams take turns picking from those players, in snake order: up to six each, at most two from any one team, at most four overseas. Picks cost ₹15, 11, 7, 5, 3 and 2 Cr. After three picks a team may pass to save money.
3. Anyone not picked goes into the mega auction, where the new teams bid with the rest of their purse.

Step through it with **Next pick** or use **Finish the draft**. To protect a player, retain him. Expansion can be switched off on the New dynasty screen. A dynasty saved before expansion existed gets its first new teams at its next mega auction.

### Managing the club

**Club** tracks fan support, the playoff objective, profit and the academy. The club starts with ₹10 Cr. Scouting, facilities and transfer fees use club funds. Salaries use the auction purse. At season end, wins and fan support contribute to revenue. Making the playoffs earns ₹3 Cr and a profit earns another ₹2 Cr.

**Transfer window** opens before mini-auctions. Negotiate with agents for expired deals or players made available by other teams. Agents can counter an offer. An accepted salary counts towards your cap and transfers incur a fee.

**Stats** shows the Orange and Purple Cap races. Season awards give one point per run and 22 per wicket. **History** ranks the top ten across completed seasons, adding 200 points for each cap or player of the season award.

### Your XI

Eleven different players from your squad, at least one wicketkeeper, at least five bowling options (all-rounders, pace, spin) and at most four overseas. The order is your batting order. Auto pick weighs the opposing attack, pitch, fitness and opportunities for prospects. During the match the captain can promote a batter for the matchup or required rate. Saving your own order keeps it fixed, subject to Impact Player substitutions.

**Impact Player.** Each side also names up to five substitutes, picked automatically from the best bench bowlers and batters unless you name your own (the **Sub** button on the bench). At the innings break each side may make one swap: the side that batted first brings on a bowler for a specialist batter who has done his job, and the chasing side brings on a batter for the bowler who bats worst, slotting him into the order below the top three. A swap is only made if it helps, and never puts more than four overseas players on the field. The player who comes on gets the match in his stats; the one who went off keeps his.

**Injuries.** Anyone who plays can be hurt: about 1 in 110 per match, more for pace bowlers and players 33 or older. Three in four are short (1 to 3 matches) and the rest long (4 to 10). An injured player cannot be picked until his team has played that many matches; every injury heals over the offseason. If one of your own picks is hurt, the game swaps in the best bench player who keeps the XI lawful, drops him from your substitutes, and stops the sim to tell you. AI teams simply leave injured players out. If injuries ever leave a squad with no lawful XI, injured players can be picked rather than the match being forfeited.

### Team overalls

Every franchise has an overall: the average rating of its best lawful XI on current ratings (11 players, four overseas at most, a keeper, five bowling options), found exactly. Batting is the average batting skill of the XI's top seven, bowling the bowling skill of its top five bowlers, and depth the average of the best five players outside the XI. A squad that cannot field a lawful XI yet, early in a mega auction say, has its gaps filled with replacement players rated 55 and is marked incomplete. Form and injuries are left out: it measures the squad, not this week's side. The code is in `shared/strength.ts`.

- **Auction.** The Teams tab ranks every franchise, with each team's change from its latest buy. Your squad tab and the set breaks show your overall and rank. After every sale the stage says what the buy did, for example "Pathirana takes DC from 78.6 to 79.0 (+0.4), 8th to 7th."
- **Season.** The table has an overall column, the Table tab has the full breakdown, and each team opens a team page with its overall, rank, best XI and squad. The recap shows each team's overall during the season and after the rating changes, next to where it finished.

## Match engine

Each innings runs through a powerplay (overs 1 to 6), middle (7 to 15) and death (16 to 20). Each phase sets base odds for dots, runs, boundaries, wickets and wides. For every delivery those odds shift with:

- batter skill against bowler skill, each with a little form
- how settled the batter is
- the ground and the day's pitch, including help for pace or spin, and a small home edge
- wickets in hand, and in a chase the rate required

An innings stops at 20 overs, 10 wickets, or when the target is passed. Bowlers bowl at most four overs and never two in a row. Ties go to a seeded super over. It does not count towards stats or run rate.

Set your toss preference on the Season page or let the captain read the pitch. Dew helps the chasing side and makes it harder for spinners to grip the ball. The bowling plan reacts to the striker, the score and specialist death skills. Playoff pressure affects confidence and form less for big-match performers.

**Net run rate** is runs per over scored minus runs per over conceded, from whole runs and balls. A side bowled out is charged its full 20 overs. **Level teams** are split by points, wins, net run rate, results against each other, then team code.

**Repeatable.** Results come from the seed, the season and match ids, and the two XIs. The same seed and decisions give the same dynasty, with or without reloads. Nothing uses the clock or `Math.random`.

### More Indian players

`data/real-indian-additions.v1.json` adds 63 real Indian cricketers who are in neither the 2027 file nor the December 2025 list. Twenty come from the IPL 2025 mega auction list (ages as given there, November 2024). The rest are capped or domestic regulars from public record, with approximate birth years. Eight join each season from 2028 to 2035, on top of the 19 from the 2025 list, oldest first. Ratings come from reserve price and a seeded roll, as for other newcomers. `npm run data:validate` checks both newcomer files: nobody twice, nobody already in the game, believable ages and prices, and a source for every addition.

## Players over time

Each player has hidden batting and bowling talent. Open a profile to see powerplay hitting, batting against spin and pace, and death bowling. Balls faced or bowled in each situation build the corresponding specialty. Scout reports estimate how closely a player's rating reflects talent.

Long injuries immediately cost two points and leave a three-appearance return dip. Short injuries affect one appearance on return. Player profiles retain the injury history.

At season close, ratings partly follow performance. The code is in `shared/dynasty/progression.ts`.

- **Performance against expectation.** Batting is measured per ball faced: runs above the league's rate, less seven runs for each dismissal above the league's rate, so it does not depend on where he bats. Bowling is measured per ball bowled: runs saved against the league's rate, plus seven runs for each wicket above it. Each season the league's own numbers fix what a rating is worth (a straight-line fit of performance on rating, weighted by balls), so a player rises if he did better than others of his rating that year and falls if he did worse. The result is trusted more the more he played. All-rounders are judged on both, and a player's second skill moves half as much.
- **The best move slowly; the rest are volatile.** Performance moves a player rated 80 or more 45% as much as one under 70, and 70 to 79 by 75%. The most a rating can move in a season is 2.5 points at 80 or more, 4 at 70 to 79 and 6 below 70. No rating rises above 95.
- **Season-long form.** Each player also carries a seeded lift or dip through a whole season's matches: about ±0.8 skill points for 80 or more, ±2 for 70 to 79 and ±3.5 below 70, leaning upward for players 27 or younger with room to grow. The best play close to their rating most weeks; a lesser player can have a breakout season, and his rating then follows what he did.
- **Age.** On top of performance, the age curve applies: rising to the mid-20s, a little growth to 29, flat to 32, then falling. Young players need matches and headroom to grow; benched players improve slowly. Regulars decline a little more slowly.
- **Reasons.** Every change is recorded with a reason, such as "+3 after 480 runs at SR 158, avg 40 (beat what his rating promised)", and shown on the player page and in the season recap, which lists your whole squad and the league's biggest risers and fallers.
- **Checked.** `npm run data:progression` plays whole dynasties and reports results by rating band, how next season's rating follows performance, move sizes and caps, and low-rated players who rose.
- Form runs from -10 to 10, drifts back towards zero every match, and keeps only a quarter of its value over the winter.
- Retirement is possible from 34 and gets likelier with age and lack of use. Unsigned players stay available, because the supply of real players is finite.

## Default house rules

All in `data/dynasty-rules.v1.json`. The main ones can be changed on the New dynasty screen. Each save keeps its own copy, so later edits to the file never change a running dynasty.

| Rule | Default |
| --- | --- |
| Squad | 18 to 25 players, at most 8 overseas |
| Minimum squad | A bid must leave ₹0.30 Cr for each place still needed to reach 18. Any shortfall after the auction is filled at base price. If a full squad can't field a lawful XI, one surplus player is swapped out. |
| Mega auctions | 2028, then every three seasons (2031, 2034) |
| Mega retention | Up to 6, costing ₹18, 14, 11, 9, 6 and 4 Cr. Costs go to your kept players in rating order. Everyone else active goes into the pool. |
| Right to Match | Each unused retention gives one card. Before a mega auction, set limits in lakhs on released players still in the pool. The first eligible winning bids within your limits are matched automatically, including during skips. |
| Purse | ₹135 Cr in 2028, rising ₹5 Cr a season, less retention costs or kept salaries. Unspent money does not carry over. |
| Deals | Mega buys: 3 seasons, or 2 under ₹1 Cr. Mini buys: 2 seasons, or 1 under ₹1 Cr. All end by the next mega auction. |
| Mini years | You keep your squad except for releases, retirements and expired deals |
| New players | 19 a year from 2028 to 2035, oldest first, which uses the whole list |
| Expansion | Two teams in 2028, two in 2031 |

## AI owners

Each team has a lasting style: win now, youth rebuild, value hunting or star chasing. It sets how much age, potential, form and price matter to them.

### What they will pay

- **One price curve.** Each auction has a single curve from rating to price. It is nearly flat for squad players, climbs fast, then levels off for the very best. It is set at the start so that buying the best available players would use up the room's money, so the same stars are dear every time.
- **Each owner's number.** The going rate is then adjusted for role gap, whether the player would start, age and form (a little), purse per open place, and overseas places left.
- **Scarcity.** The last good player in a role carries a premium of up to 30%. A player with several equals still to come goes for slightly less.
- **Temperament.** A seeded roll makes each team up to 8% bolder or meaner in each auction, and each owner's view of a player differs by up to 7%. Above ₹19 Cr enthusiasm turns into money more slowly.
- **Ceiling.** Nobody pays more than ₹21.5 Cr for one player, except in a bidding war.
- **Bidding wars.** In about one auction in six, two owners who can afford it fall for the best-rated player in the pool (rated 80 or more) and he goes for ₹24 to 27 Cr. Purse and squad rules still apply.
- **Depth.** A player in a role a team has covered is still worth a place if he beats its weakest bench player in that role by 5 points. Owners only hold places back for better fits still to come: a player among an owner's best remaining fits for the places it has is bought now.
- **Same price early or late.** How bold the room is, and how rich each owner is compared with the rest, are set when the auction opens and held, so a star costs much the same whether he is the first lot or the last.
- **Planning for stars.** Four owners plan for each star still to come: they keep back most of his price, and the overseas place, and may spend up to 90% of their purse when he comes up. They only keep money for stars they could still fit after the current buy. While bidding on one star, they keep 60% of what they set aside for the next.
- **No cheap stars.** Any owner with a place, the money and a use for a star bids up to 70% of his going rate, even if he was not its first choice. The exception is when only one team has an overseas place and the money left.
- **Overseas places.** In 2027 there are 28 left in the league and 25 overseas players rated 77 or more. Owners count both, and do not spend a scarce place on a lesser player.
- **Nobody good goes unsold by mistake.** If no rival would open the bidding on a player rated 77 or more, the three owners he would help most look again and offer a bargain price.
- **Accelerated round.** Unsold players rated 70 or more come back at the end, best first: at most 40, and never more than there are places, or overseas players than overseas places, left. Any team with a use for one (a role short of its ideal size, someone he would replace, or fewer than 23 players), a place and the money bids for players rated 70 or more, up to half as much again as base price. In 2027 every good player who still goes unsold is overseas: the real squads leave only 28 overseas places in the whole league.

The numbers are under `pricing` in `data/dynasty-rules.v1.json`. `npm run data:prices 40` shows their effect. All of it is worked out again after every sale, and bids go through the same checks as yours, so owners cannot break money or squad rules.

In the real 2027 pool the best players are rated 80 to 82, because everyone rated 85 or more was retained. In later seasons the same rating costs more: teams have bigger purses and there are fewer good players free.

### Who they bid on, and when

- **Shortlist.** Each owner ranks the players still to come by how much they would help that squad: empty roles, upgrades on a current starter, overseas places left, and how good the freely available replacements are. The list is a little longer than the places left and widens late on. Owners pass on everyone else, including players in a role they have already covered.
- **Reserve.** A team that starts with four or more open places holds about two of them and roughly 30% of its purse for later sets. Teams with fewer openings hold one, or none if they have a single place to fill.
- **Pace.** The reserve is released by sets called and good players already gone, not by lot count. Timing and size differ by style and by a seeded roll per team.
- **Breaking it.** An owner spends reserved places and money on an unusually good fit, or on the last usable player for a role it is short in.
- **No filler.** Squads can finish under 25. Only a team below the 18-player minimum buys to make up numbers.

The numbers are under `pacing` in `data/dynasty-rules.v1.json`. `npm run data:pacing 40` shows their effect.

When no rival wants a player, the clock drops to a few seconds. If you bid, it returns to normal. Players you starred always get the full clock.

Every auction, 2027 included, calls the best players first: tiers of 80 and over, 77 to 79, 74 to 76, 70 to 73, 65 to 69, 60 to 64 and under 60, highest rating first within each tier, with role only as a tiebreak. The real 2027 list's own set order is not used. `shared/order.ts` holds the tiers.

Owners measure how far through an auction they are by sets called or by how much of the help they could get has gone, whichever is further. With the best players first, the second moves fast, so owners stop holding places once nothing better is coming. How bold the room is, how rich each owner is, and which stars each owner plans for are all worked out from the auction as it opened, so a reload part-way through changes nothing.

You see the reasons after each sale, in the auction summary, and for retentions and releases on the next auction's entry screen.

## Saves

- Saves have a schema version (`SCHEMA` in `shared/dynasty/league.ts`). To change the format, raise it and add a step to `MIGRATIONS` in `shared/dynasty/save.ts`. Older saves are upgraded step by step. Version 2 added AI pacing; version 3 added pricing, the accelerated round, expansion and real newcomers; version 4 changed the market; version 5 added the Impact Player rule and injuries; version 6 moves ratings on performance at the close of each season. Version 7 adds player profiles, club finances, tactics, match cards and negotiations. Older saves get the default numbers for each. A save that already contains invented players from an earlier version keeps them, still tagged, because removing them would break its squads and records.
- A save from a newer version, or one that fails a check, is never reset or deleted. You get the reason and can export the raw data.
- Every save is checked when opened or imported: squad and purse limits, no duplicate or overlapping players, scorecards that add up, ages that match the season.
- The league and its live auction are written together in one transaction. A finished auction is applied once, in the same write that clears it.
- If the same dynasty is open in two tabs, the one that is behind stops and asks you to reload.
