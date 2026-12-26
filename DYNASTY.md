# Cricket GM dynasty guide

Run a ten-team franchise from the 2027 mini-auction to the last real player intake in 2039. Expansion is enabled by default. Turn it off under House rules when creating a dynasty to keep ten teams.

## Start or resume

1. [Play Cricket GM](https://aarivg.github.io/cricketgm/) or run the game locally with `npm install && npm run dev`.
2. **New league** picks your team, name, seed and house rules. **Resume** opens a saved one at the exact step you left.
3. It saves by itself after every decision, bid and match. You can close the tab at any point, including mid-auction.

Up to eight dynasties are kept in this browser (IndexedDB). **Menu, Export to a file** makes a backup. In the single-file build, where downloads may be blocked, use **Copy export** instead. **Import league** always creates a new slot and never overwrites one.

## Around the league

The sidebar groups pages under **League**, **Team**, **Players**, **Stats**, **Tools** and **Help**. Select a heading to collapse or reopen it. Your browser remembers the layout. On a phone, tap the menu icon to open the sidebar. On desktop, the same icon collapses the sidebar to leave more space for tables. Press **/** or **Ctrl/⌘ K** to search players, teams and pages. Arrow keys move through results and Enter opens one.

- **Play** follows the calendar. It lets you start an auction, simulate from any league page, watch matches live and move into the offseason. Save XI edits before simulating. Offseason decisions still need confirmation.
- **Dashboard** shows the next match, form, points, team leaders and accounts. The score strip follows your franchise. Click a completed match for its scorecard.
- **Roster** opens on your team’s projected XI, substitutes and bench alongside salaries, expiry dates, form and current-season totals. Choose **Edit XI** to change the lineup. During the trade window, **Offer** and **Acquire** open a proposal with that player selected.
- **Trade** has separate tabs for building a deal, answering offers in the inbox and reviewing trade history. Select one or two players from your side and leave the other side empty to compare cash bids. A bid loads a proposal for review. Only **Confirm trade** completes it.
- **Trade finder** checks every rival for legal offers on one or two players. Filter by role and prioritize fit, youth, salary savings or a cash sale. Review the club's direction, salary commitments and cash adjustment before opening a proposal in Trade.
- **Trade analysis** follows the players each club acquired, counting only production for the new team during its first stint. It separates transfer cash from wages and estimates value above replacement. The grading assumptions are on the page. Older saves retain regular-season trades. Offseason swaps and transfers are grouped from this update onward.
- **Team strategies** shows which rivals are contending, rebuilding or developing young players, along with squad needs. Their plan influences bids, retentions, offers and selection. Clubs reassess their position once half the schedule is complete.
- **Season predictions** records 1,000 simulated campaigns after the auction. Compare the original forecast with live title odds, final standings and the breakout watch list. Older saves show live odds until the next auction.
- **Trading block** shows cash bids for up to two players during the season. Before a mini-auction, it opens the transfer window. **Trade proposals** takes you to your inbox. Reopen deals under **Saved trades** to check the current terms before you commit.
- **Daily schedule** shows the selected day and the next six match days, including grounds and pitch forecasts. **Schedule** filters by team, round and match status. Open a result for the scorecard.
- **Finances** breaks payroll down by player and tracks revenue, expenses and annual board results.
- **Team stats** compares batting and bowling by phase, with separate regular-season and playoff filters. Select a heading to sort.
- **Player ratings** starts with the full league. Choose columns to sort, star players to shortlist them and check two or three rows for a comparison. During auction preparation, filter the pool by your career shortlist. Star a target in that pool to make auction skips stop for him.
- **Player stats** includes batting and bowling. Choose Career for all years. Team filters count just the matches each player played for that club, including partial seasons after trades.
- **Player graphs** and **Team graphs** let you compare seasons. Select a bar to open the corresponding player or franchise. **Award races** ranks up to ten players for each cap, player of the season and emerging player. Select an earlier year for the final standings.
- **History** separates season results, franchise records, individual records, moves and house rules. The Hall of Fame is on the Seasons tab after the first final.
- **League finances** compares payroll, purse, depth and needs. **Transactions** filters league moves by season, destination team, type and player name.

- **Notes** and saved trade drafts travel with your league. Under **Tools**, use **Export league** for a JSON backup or **Export stats** for a CSV of player performances. To restore a backup, select **Switch league** and then **Import league**.
- **Display settings** controls the score strip. **Manage data** lets you clear saved trades or notes without deleting a career.

## What is real and what is simulated

| | Source |
| --- | --- |
| 2027 teams, 181 retained players and salaries, opening purses, 296-player pool, base prices, roles, May availability dates | **Supplied 2027 data:** `data/ipl-2027-auction-data.json` |
| Ratings, ages, bowling styles, potential, form | **Game only.** 321 known players have an estimate written for this game in `data/dynasty-estimates-2027.v1.json`. The other 156 get a role-based start from their base price plus a fixed per-player roll. None of these are official ratings. |
| Every bid, squad, fixture, score, stat, retirement and transfer | **Simulated.** Alternate history, not a forecast. |
| World additions in the IPL format | New 2027 auctions have 391 players. The original 296 are joined by 63 from the existing international and domestic cohorts and 32 from World Scouting. The seed varies registration years and selection. |
| Other new players from 2028 on | 152 names from the December 2025 auction list, 63 more Indian cricketers and 162 additional U19 squad members. The game simulates entry years, ratings, cap status where missing, roles for youth players and approximate ages. |
| Expansion franchises | **Fictional.** Guwahati Monsoon, Indore Arrows, Ranchi Cascades and Vizag Mariners are made up for this game. |
| Rules after 2027 | **House rules.** Not official IPL regulations. |

The real winning bids are not in the game. The file's `historicalOutcome` totals are not used.

Player pages keep the two apart: "From the 2027 file" on one side, "In this game" on the other.

## The loop

**Auction, season, playoffs, recap, offseason, auction.** With expansion enabled, 2028 and 2031 add a draft before the mega auction. The 2039 recap closes the career.

- **Auction.** The same engine as the single auction. Star players as targets, then use **Next target**, **Next set** or **To the end** to skip. Skipped lots are played by the AI teams under normal rules, instantly. At the end you can have the AI bid for you or sit out.
- **Season.** Each team plays 14 matches in a ten-team league, 16 with 12 teams and 18 with 14 teams. That gives 70, 96 and 126 regular-season fixtures respectively. Half are at home. Each team faces every opponent once and five opponents twice. Existing seasons keep their saved fixtures. **Sim next match**, **Sim week** and **Sim to playoffs** all play the same matches and give the same results. Simming stops halfway, after three straight defeats, when one of your players is injured, when an unavailable player becomes available, when your XI is not lawful, and at the end of the league stage.
- **Watch live.** Choose **Watch live** on the dashboard for your next league match or the next playoff. If other teams play first, the **Play** menu also lets you watch the next league fixture instead. The simulation handles every delivery. Use Pause and Play, select 0.5× to 16×, step a ball at a time, jump to a wicket or the end of an over or innings, or skip to the result. Highlights filters the commentary to boundaries and wickets. Back lets you return to the same ball in this tab while your lineup and career stay unchanged. The last ball saves the match and any intervening fixtures. Super Overs show team totals because the tiebreak uses combined batting and bowling skills.
- **Playoffs.** Ten teams use Qualifier 1 (1 v 2), Eliminator (3 v 4), Qualifier 2 (loser of Q1 v winner of the Eliminator), Final. With 12 or 14 teams the top six advance. Seeds 3 and 4 host 6 and 5. Seed 1 hosts the lower-ranked winner and seed 2 hosts the other. A predetermined venue hosts a neutral final. Existing saves already in Qualifier 1 finish the old bracket.
- **Offseason.** Everyone ages once. Some retire, expired deals end, new players arrive. You retain (mega) or release (mini), and see the exact purse before you lock.

### Expansion draft

| | Teams join | League |
| --- | --- | --- |
| 2028 | Guwahati Monsoon (youth rebuild), Indore Arrows (star chasing) | 12 |
| 2031 | Ranchi Cascades (value hunting), Vizag Mariners (win now) | 14 |

1. Every existing team locks its retentions. Everyone else is let go.
2. The new teams take turns picking from those players, in snake order: up to six each, at most two from any one team, at most four overseas. Picks cost ₹15, 11, 7, 5, 3 and 2 Cr. After three picks a team may pass to save money.
3. Anyone not picked goes into the mega auction, where the new teams bid with the rest of their purse.

Step through it with **Next pick** or use **Finish the draft**. To protect a player, retain him. Expansion is on by default. Turn it off on the New league screen or use **Tools → Expansion draft** to cancel a future draft or schedule a pair of clubs for an eligible mega auction. Existing teams and fixtures stay in place. The playoff field grows from four to six when the league reaches 12 teams and stays at six with 14.

### Managing the club

**GM history** records your team each season. After the final you can review offers and accept a job before beginning the next offseason. Playoff finishes, profit and fan support affect board trust. After three seasons in charge, missing the playoffs twice in a row with trust below 27 ends your contract. Choose an offer to continue that league. The budget and academy stay with the club.

**Mood** measures playing time, role, pay and results. Inspect the breakdown on a player's overview. Sustained frustration after six games available for selection can lead to a trade request. A bigger role may resolve it. Happiness also affects what an agent asks to stay.

News links simulated headlines to scorecards and player pages, distinguishes rumours from transactions and tracks weekly power rankings. Fan comments are invented for the game.

Team pages track rivalries. Finals, close scores, balanced records and regulars facing a previous club add heat. Older results fade. At 24 and 60 rivalry points, home league matches add ₹25 lakh and ₹50 lakh respectively. Rivalry matches also amplify fan reactions.

**Finances** tracks fan support, the playoff objective, profit and the academy. The club starts with ₹10 Cr. Scouting, facilities and transfer fees use club funds. Salaries use the auction purse. At season end, wins and fan support contribute to revenue. Making the playoffs earns ₹3 Cr and a profit earns another ₹2 Cr.

**Free agents** can sign until your last regular-season match. Open **Players → Free agents** to see prices, purse room and available slots. Cost reflects the remaining fraction of the season, rounded up to ₹5 lakh increments. Your signing can play in the playoffs and cannot be traded this season.

**In-season trades** are a dynasty house rule. Open **Trade** between matches to buy, sell or exchange up to two fit players per side, with optional cash. **Find a deal** previews a workable offer from any club. Choose a partner to build your own. Rivals weigh age, form, remaining contract length, ability and positional depth. Players rated 80 or higher or earning at least ₹12 Cr carry a minimum return of at least ₹10 Cr, rising with rating and salary. Players coming back count toward that minimum, so a smaller cash adjustment can complete a fair swap. They start each season with ₹10 Cr in trade funds. Both clubs need a regular-season match remaining, a legal XI, squad space and salary room. A player can move once per regular season. The contract travels with the player. The receiving club takes the full cap charge, while payroll is split by the fraction of league games the former club has played. Fees count toward club profit. Personal season totals and cap races span both clubs.

**Rival clubs** also negotiate during the season. They look for injury cover, underused players, affordable upgrades and younger players under contract. Teams chasing the playoffs favour immediate help. Teams falling behind can listen to bids for older regulars on expiring contracts. Rivals check the next opponent, pitch and likely Impact Player choices before signing short-term cover. In the final three rounds they want a starter for an expiring deal. Rivals stop initiating deals after two trades in a season. Both clubs must agree on the value of the exchange. See completed deals in **News** and **Trades → League trades**.

**Incoming offers** pause fast simulation. Open **View offer** to see the players, fee, deadline and impact on your finances. **Accept offer** opens a final confirmation. **Counter** loads the package into the trade editor, where you can change players and cash. Offers expire when you play your second match after receiving them. Injury, a conflicting deal or a change in your available funds can also close an offer. No offer moves your players without confirmation.

**Offseason transfers** open before mini-auctions and close when you confirm releases. Clubs protect their top eight. Other players with limited appearances can consent to a move. Offer an annual salary, cash to the selling club and up to two players in return. Squad and salary limits apply to both sides. The seller can counter, as can the agent. The trade finder remembers your block until the next offseason. Filter by position or build a three-club deal by selecting a single outgoing player and a third club. Each club must have room under its squad and purse limits. Grades compare incoming value with annual salary, fees and outgoing players. Rivals can swap players to fill each other’s gaps. Before mega auctions, select a retained player to negotiate wages. The purse charge is the higher of the agreed salary and the applicable slab.

**League leaders** shows the Orange and Purple Cap races, awards, head-to-head results, partnerships and points per crore. Player pages break performance down by batting position, bowling type, innings, phase, venue and playoffs. The table estimates qualification and title chances from 500 separate simulations, using current XI strength, remaining fixtures and an approximate tiebreak. Select a team in the playoff race to see its remaining opponents. Clinches and eliminations are conservative, independent of sampled odds. In the final 11 games, every win/loss combination is checked, allowing for tied records. Pick projected winners in the bracket to preview reseeding without changing results. The NRR calculator assumes two full innings. **History** includes a Hall of Fame, a balanced all-time XI chosen by runs and wickets, and retirement tributes.

### Your XI

Eleven different players from your squad, at least one wicketkeeper, at least five bowling options (all-rounders, pace, spin) and at most four overseas in 2027 or five in 2028 and six from 2029. The order is your batting order. Auto pick weighs the opposing attack, pitch, fitness and opportunities for prospects. During the match the captain can promote a batter for the matchup or required rate. Saving your own order keeps it fixed, subject to Impact Player substitutions.

**Impact Player.** Each side also names up to five substitutes, picked automatically from the best bench bowlers and batters unless you name your own (the **Sub** button on the bench). At the innings break each side may make one swap: the side that batted first brings on a bowler for a specialist batter who has done his job, and the chasing side brings on a batter for the bowler who bats worst, slotting him into the order below the top three. A swap is only made if it helps, and never puts more than the season’s overseas limit on the field. The player who comes on gets the match in his stats; the one who went off keeps his.

**Injuries.** Anyone who plays can be hurt: about 1 in 110 per match, more for pace bowlers and players 33 or older. Three in four are short (1 to 3 matches) and the rest long (4 to 10). An injured player cannot be picked until his team has played that many matches; every injury heals over the offseason. If one of your own picks is hurt, the game swaps in the best bench player who keeps the XI lawful, drops him from your substitutes, and stops the sim to tell you. AI teams simply leave injured players out. If injuries ever leave a squad with no lawful XI, injured players can be picked rather than the match being forfeited.

### Team overalls

Every franchise has an overall: the average rating of its best lawful XI on current ratings (11 players, the season’s overseas limit, a keeper, five bowling options), found exactly. Batting is the average batting skill of the XI's top seven, bowling the bowling skill of its top five bowlers, and depth the average of the best five players outside the XI. A squad that cannot field a lawful XI yet, early in a mega auction say, has its gaps filled with replacement players rated 55 and is marked incomplete. Form and injuries are left out: it measures the squad, not this week's side. The code is in `shared/strength.ts`.

- **Auction.** The Teams tab ranks every franchise, with each team's change from its latest buy. Your squad tab and the set breaks show your overall and rank. After every sale the stage says what the buy did, for example "Pathirana takes DC from 78.6 to 79.0 (+0.4), 8th to 7th."
- **Season.** The table has an overall column, the Standings page has the full breakdown, and each team opens a team page with its overall, rank, best XI and squad. The recap shows each team's overall during the season and after the rating changes, next to where it finished.

## Match engine

Each innings runs through a powerplay (overs 1 to 6), middle (7 to 15) and death (16 to 20). Each phase sets base odds for dots, runs, boundaries, wickets and wides. For every delivery those odds shift with:

- batter skill against bowler skill, each with a little form
- how settled the batter is
- the ground and the day's pitch, including help for pace or spin, and a small home edge
- wickets in hand, and in a chase the rate required

An innings stops at 20 overs, 10 wickets, or when the target is passed. Bowlers bowl at most four overs and never two in a row. Ties go to a seeded super over. It does not count towards stats or run rate.

The match preview lists the ground, average first innings and successful chases this season. Ground profiles, seasonal pitch changes, Ahmedabad’s two soil types, crowd strength and dew chances are simulated. The same strip drives the preview, team selection and match.

Set your toss preference on the Season page or let the captain read the pitch. Dew helps the chasing side and makes it harder for spinners to grip the ball. The bowling plan reacts to the striker, the score and specialist death skills. Playoff pressure affects confidence and form less for big-match performers.

**Net run rate** is runs per over scored minus runs per over conceded, from whole runs and balls. A side bowled out is charged its full 20 overs. **Level teams** are split by points, wins, net run rate, results against each other, then team code.

**Repeatable.** Results come from the seed, the season and match ids, and the two XIs. The same seed and decisions give the same dynasty, with or without reloads. Nothing uses the clock or `Math.random`.

### Franchise legacy

In History, select any franchise to see its title squads, legends, balanced all-time XI, head-to-head ledger and greatest matches. Your team also has a manager record. Shirt numbers are simulated. A player with 30 appearances for a club has their number reserved and it retires when they leave the game. Earlier saves retain their season records, but full match highlights start with the first season finished in this version.

## International careers

The season recap and History show national selections. This simulation covers only players in the save. A selection earns capped status. National records include captaincy, debuts, centuries, wickets, World Cup contributions and retirement. Event years follow a game calendar. Historical stats are not backfilled. Country labels for retained players supplement the opening file using [ICC squads](https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/final-squads-for-icc-men-s-t20-world-cup-2026-confirmed) and [Cricket Australia](https://www.cricket.com.au/players/CA%3A1692). [Pooran](https://www.icc-cricket.com/news/leading-west-indies-batter-retires-from-international-cricket), [Narine](https://www.icc-cricket.com/news/west-indies-t20-world-cup-winner-announces-international-retirement) and [Klaasen](https://www.icc-cricket.com/news/klaasen-announces-shock-exit-from-international-cricket) are excluded from selection.

## Domestic scouting

Circuit tracks unsigned real players. Simulated appearances in the Ranji Trophy, Vijay Hazare Trophy, Syed Mushtaq Ali Trophy, state T20, U19 and overseas competitions accumulate with completed rounds. Filter by age and discipline. Final form informs scout reports, progression and auction valuations. The circuit models player performances rather than full state squads.

## More Indian players

The IPL preset introduces 30 additional domestic players per season from 2028 through 2037. These 300 identities and scorecard aggregates come from [Cricsheet](https://cricsheet.org/downloads/) and its [register](https://cricsheet.org/register/). The adapted data in `data/domestic-results.json` is attributed to Cricsheet under [Open Data Commons Attribution License](https://cricsheet.org/licensing/). Ages, roles, registrations and ratings are estimated.

`data/real-indian-additions.v1.json` adds 63 real Indian cricketers who are in neither the 2027 file nor the December 2025 list. Twenty come from the IPL 2025 mega auction list (ages as given there, November 2024). The rest are capped or domestic regulars from public record, with approximate birth years. Up to eight join each season from 2028 to 2035, on top of the 19 from the 2025 list, oldest first. Ratings come from reserve price and a seeded roll, as for other newcomers. `npm run data:validate` checks all three newcomer files: nobody twice, nobody already in the game, believable ages and prices, and a source for every addition.

## Players over time

The [BCCI Challenger Trophy](https://www.bcci.tv/news/article/squads-for-men-s-u19-one-day-challenger-trophy-announced), [Asia Cup](https://www.bcci.tv/news/article/india-u19-squad-for-acc-mens-u19-asia-cup-announced), [Australia tour](https://www.bcci.tv/news/article/india-u19-squad-for-australia-u19-mens-tour-of-india-announced) and [ICC U19 World Cup](https://www.icc-cricket.com/news/all-the-squads-for-the-icc-u19-men-s-cricket-world-cup-2026) squad announcements supply the extra identities in `data/real-youth.v1.json`. Each entry links to a source. These are youth cohorts at the time of publication. Later entrants may have spent years in domestic cricket by the time they enter your auction. No generated replacements enter the game.

The domestic scouting board ranks simulated tournament aggregates. Indian players can appear in the Syed Mushtaq Ali Trophy, Vijay Hazare Trophy, Ranji Trophy and state T20 cricket. Overseas players have T20 and first-class results. Age-eligible players also have U19 results. Outside performance feeds development and recruiting. These statistics are generated for the game.

**POT** estimates the 75th percentile of peak overall across 256 career paths over the next six seasons or through the final season, whichever comes first. The Development tab also shows the median and middle 80% of outcomes. Workload, aging, injury history and scouting affect these estimates. The projection does not set a hard ceiling.

Each player has hidden batting and bowling talent. The ratings you see are estimates. The season review in `shared/dynasty/progression.ts` updates those estimates after the final.

- **Playing time.** Batting and bowling develop separately. A young all-rounder who faces 200 balls and bowls one over gets much more batting practice. Academy investment helps young players, especially those who get regular opportunities.
- **Career path.** Age, resilience and bowling style shape the timing of a player's peak. Pace bowlers tend to peak earlier than spinners. Long injuries immediately cost two points and leave a three-appearance return dip. Short injuries affect one appearance on return.
- **Match context.** Rates for scoring, dismissals, economy and wickets reflect the mix of powerplay, middle and death overs. A death bowler can concede more than a middle-overs specialist and still beat expectations. Actual use and results also shape powerplay hitting, batting against pace and spin, and death bowling.
- **Evidence.** A handful of balls carries little weight. The review compares the latest season with up to two earlier seasons. A single great year can improve the estimate without making that performance the player's new baseline. Unsigned players receive separate domestic batting and bowling assessments.
- **Reading the results.** Sort by **Δ Ovr** on the roster or player ratings page. Open a player's **Development** tab and select a season to see how age and training, the academy and reassessment contributed to each grade. Older saves keep the overall changes already recorded. Detailed reviews begin at the next season close.
- **Checked.** `npm run data:progression` plays whole dynasties and reports results by rating band, how next season's rating follows performance, move sizes and caps, and low-rated players who rose.
- Form runs from -10 to 10, drifts back towards zero every match, and keeps only a quarter of its value over the winter.
- Retirement is possible from 34 and gets likelier with age and lack of use. Unsigned players stay available, because the supply of real players is finite.

## Default house rules

The New league screen starts with ten teams and the IPL auction format. Turn off that format for custom slabs and rating-tier auctions. The saved rules include your choice. The five-starter rule is a game setting requested for this career.

| Rule | Default |
| --- | --- |
| Squad | 18 to 25 players, 8 overseas through 2028, then 10 |
| Minimum squad | A bid must leave ₹0.30 Cr for each place still needed to reach 18. Any shortfall after the auction is filled at base price. If a full squad can't field a lawful XI, one surplus player is swapped out. |
| Mega auctions | 2028, then every three seasons (2031, 2034, 2037) |
| Mega retention | From 2029, eight slots for any player plus two extra slots for uncapped players, shared across retentions and matches. Capped prices repeat ₹18/14/11 Cr in rating order and uncapped players cost ₹4 Cr. Through 2028, six combined retentions and matches. Up to five capped retentions at ₹18, 14, 11, 18 and 14 Cr in rating order. Up to two uncapped retentions at ₹4 Cr each. An accepted salary replaces that player’s default amount for both payroll and the auction purse. |
| Right to Match | Each unused retention gives one card. In live play the old club can request a final bid, then match or walk away. Skips use the pre-auction limits in lakhs. Category quotas still apply. |
| Purse | ₹135 Cr in 2028, rising ₹5 Cr a season, less retention costs or kept salaries. Unspent money does not carry over. |
| Deals | Mega buys: 3 seasons, or 2 under ₹1 Cr. Mini buys: 2 seasons, or 1 under ₹1 Cr. All end by the next mega auction. |
| Mini years | You keep your squad except for releases, retirements and expired deals |
| New players | Up to 19 auction-list players and eight more Indian players a year through 2035. An additional 13 or 14 youth roster members debut each year through 2039. |
| Expansion | Off by default. Optional two teams in 2028 and two in 2031. |

## AI owners

In the IPL format, each club weighs its identity, past performances, strengths of former players, current gaps and competing demand. Owners set aside money for a primary target and a later alternative. Two consecutive bottom-half finishes can trigger a coaching change. Available coaches are real players who have retired in your save. Future franchise strategies and appointments are simulated.

Each team has a lasting style: win now, youth rebuild, value hunting or star chasing. It sets how much age, potential, form and price matter to them.

### What they will pay

- **Market prices.** In the IPL preset, clubs estimate how much quality can actually fit into open squads. A thin mini-auction can attract higher offers than a deep mega auction. They aim to use most of the purse where the talent warrants it. No minimum spend is enforced.
- **Scouting.** Owners weigh the last season’s batting and bowling with smaller adjustments for short samples. Projected upside, age, player availability, team strategy and competition for scarce roles affect bids.
- **Competition.** Interested clubs challenge discounts from 70 OVR and compete more strongly from 75. Teams can walk away at different prices. In the IPL preset, the ordinary ₹21.5 Cr bidding limit rises for players rated 80 and above, reaching ₹31 Cr at 87. Clubs that miss early targets can spend more on remaining needs while reserving enough money for a legal squad.
- **Depth.** A player in a role a team has covered is still worth a place if he beats its weakest bench player in that role by 5 points. Owners only hold places back for better fits still to come: a player among an owner's best remaining fits for the places it has is bought now.
- **Plans.** Clubs release reserves as the shortlist thins or a target no longer fits. They still need cash for a legal minimum squad.
- **Overseas places.** The opening squads leave 28 overseas slots. With more strong imports than places, clubs can pass on a good player to pursue a stronger one later.
- **Accelerated round.** Up to 40 eligible unsold players can return if room remains. IPL clubs reprice them against unfilled roles and cash left. Classic auctions retain their original base-price uplift.

### Reviewing the results

Open **Auction hub** to revisit reports from auctions completed with this update. Grades reflect role needs, depth upgrades and estimated savings against comparable sales. The bargains table ranks the ten largest positive differences. The unsold list shows the constraints at each player's last call, before automatic squad completion. Search by name or role and filter by reason.

Run `node --import tsx scripts/ipl-auctions.ts 12` for 12 simulated IPL careers across 2027–29. The report counts players rated 75+ who sold for ₹1 Cr or less, unsigned players by rating and average purse usage. Each season inherits the previous season’s results.

In the real 2027 pool the best players are rated 80 to 82, because everyone rated 85 or more was retained. In later seasons the same rating costs more: teams have bigger purses and there are fewer good players free.

### Who they bid on, and when

- **Shortlist.** Each owner ranks the players still to come by how much they would help that squad: empty roles, upgrades on a current starter, overseas places left, and how good the freely available replacements are. The list is a little longer than the places left and widens late on. Owners pass on everyone else, including players in a role they have already covered.
- **Reserve.** A team that starts with four or more open places holds about two of them and roughly 30% of its purse for later sets. Teams with fewer openings hold one, or none if they have a single place to fill.
- **Pace.** The reserve is released by sets called and good players already gone, not by lot count. Timing and size differ by style and by a seeded roll per team.
- **Breaking it.** An owner spends reserved places and money on an unusually good fit, or on the last usable player for a role it is short in.
- **No filler.** Squads can finish under 25. Only a team below the 18-player minimum buys to make up numbers.

The numbers are under `pacing` in `data/dynasty-rules.v1.json`. `npm run data:pacing 40` shows their effect.

When no rival wants a player, the clock drops to a few seconds. If you bid, it returns to normal. Players you starred always get the full clock.

The IPL preset keeps the original lot order and interleaves extra sets by role. Use **World additions** and **Country** in auction preparation to find the extra players. Player pages link to the squad announcements. Existing careers keep any auction already in progress. Missed entrants can join at the next offseason through age 37. Classic auctions keep the original pool. Later auctions begin with marquee names, then capped and uncapped role sets. Some returning overseas players withdraw or arrive late. The final round brings back the ten highest-rated unsold players who have at least one eligible bidder. Nominations break rating ties. Each player gets one more chance at the original base price. The custom format keeps the rating tiers in `shared/order.ts`.

Owners measure how far through an auction they are by sets called or by how much of the help they could get has gone, whichever is further. With the best players first, the second moves fast, so owners stop holding places once nothing better is coming. How bold the room is, how rich each owner is, and which stars each owner plans for are all worked out from the auction as it opened, so a reload part-way through changes nothing.

You see the reasons after each sale, in the auction summary, and for retentions and releases on the next auction's entry screen.

## Saves

- Saves have a schema version (`SCHEMA` in `shared/dynasty/league.ts`). To change the format, raise it and add a step to `MIGRATIONS` in `shared/dynasty/save.ts`. Older saves are upgraded step by step. Version 2 added AI pacing; version 3 added pricing, the accelerated round, expansion and real newcomers; version 4 changed the market; version 5 added the Impact Player rule and injuries; version 6 moves ratings on performance at the close of each season. Version 7 adds player profiles, club finances, tactics, match cards and negotiations. Older saves get the default numbers for each. A save that already contains invented players from an earlier version keeps them, still tagged, because removing them would break its squads and records. Version 8 extends standard saves to the last real intake and applies the overseas limit by season. Existing saves retain custom auction rules. Splits, salaries and match archives start when tracked.
- A save from a newer version, or one that fails a check, is never reset or deleted. You get the reason and can export the raw data.
- Every save is checked when opened or imported: squad and purse limits, no duplicate or overlapping players, scorecards that add up, ages that match the season.
- The league and its live auction are written together in one transaction. A finished auction is applied once, in the same write that clears it.
- If the same dynasty is open in two tabs, the one that is behind stops and asks you to reload.

### Historical data

Historical appearances, names and domestic aggregates are adapted from [Cricsheet scorecards and register](https://cricsheet.org/) under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Contract prices, names and biographical details were matched by identifier to the [IPL auction dataset](https://github.com/iplt20players/ipl-auction-dataset) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Roles and ratings are modeled from career production. Missing ages and prices are estimates. Historical replay is a season simulator with a separate save and alternate auction outcomes.

## Playing the expanded dynasty

**Choose a format on My leagues.** New league opens the full 2027 career. Under Historical replay & custom leagues, select **Start historical dynasty** or **Start custom dynasty** to use the normal match engine, autosaves, export, scouting, transfers and auctions. The quick replay buttons still use a separate browser save and simulate a season at a time.

- **Historical dynasties** begin with actual opening-season participants and their clubs. Ratings, contract lengths, roster cuts, minimum-salary signings and adjustments to fit the cap are simulated. Future player classes come from real season appearances. The opening franchises stay in place through 2026. Impact substitutions begin in 2023.
- **Custom dynasties** begin with an open 2027 auction and run to the normal career limit. Set names, budget, one to four rounds, four, six or eight playoff places, retention slots, optional divisions and optional 2029 expansion. Only top-division teams can qualify. One club moves each way at season end.

### Quick replays

- **Historical replay** starts in 2008, 2011, 2014, 2018, 2022 or 2025. Only players who appeared in the season enter the pool. Your clubs stay in the competition through 2026. Enter a maximum bid in lakh for a debutant or returning player. A winning bid clears at the reserve or one increment over the runner-up, subject to your ceiling. Active players keep their contracts. Emergency loans cover short squads.
- **Quick custom replays** start in 2027 and end in 2036. The first club is yours. Choose 8–20 teams, one to four rounds, four to eight playoff places, the budget, domestic retention count and optional divisions. With divisions, the second-tier winner replaces the last top-tier team. Optional expansion adds two clubs in 2029. A snake draft fills each XI before depth bidding.
- Both modes simulate results from XI strength, role balance and home advantage. The full career has the ball-by-ball engine, detailed player histories and franchise controls.

### Full career

**Team** includes department budgets, the staff market and future payroll. Staff roles and personalities are fictionalized game attributes attached to real people. Department spending lasts one season. Negotiate staff pay for one to three years. The entire contract is paid up front. AI clubs recruit when the first game starts. The salary cap and your operating budget are separate. Check extension eligibility before the next mega auction.

**Players** includes youth scouting, the auction board, class reviews and three-team trades. Overseas competitions generate simulated player performances for unsigned players. One overseas club can be linked to your IPL franchise through World leagues. Auction board values are forecasts. Regular trades can leave up to 50% of remaining wages with the seller. The full contract counts against the receiving cap. Bonus payments of up to ₹300 lakh are reserved immediately and refunded at season close unless the team reaches the playoffs, wins the title or gets five appearances from the first incoming player, depending on the selected condition. Three-team transfers rotate one player per club and settle fees together. The optional ₹50 lakh playoff payment is reserved now and credited back at season close if you miss the playoffs. Untouchables under Trade exclude players from new proposals and automatic suggestions.

**Stats** includes a record book with up to 100 entries per measure, GOAT weights under Frivolities and estimated wins above replacement. First innings WPA estimates chances against a projected par score. The match log keeps over-by-over estimates for new matches. Record book switches between seasons and careers and separates a traded player’s club stints when filtering by team. Chase WPA tracks the change in a modeled win probability on second-innings deliveries. Clutch shows the subset in overs 16–20 when the prior probability was 20–80%. Super overs are excluded. Earlier saves start accumulating these figures from the next match.

**God mode** under Tools is available in the regular season. Export a backup before editing. Club switches require a season with no matches or trades yet. Forced swaps must leave both clubs with legal squads.

### Overseas seasons

The eight league datasets in `data/circuits.json` adapt [Cricsheet men's scorecards and player register](https://cricsheet.org/downloads/) under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). Each uses a completed 2025/26, 2026 or 2026/27 season. The game restores missing fixture slots, simulates scoring and postseason brackets, and models transfers between clubs in each competition. Select a competition in World leagues or Domestic circuit to inspect the season. IPL scouting uses matching player names. The source rosters form a fixed pool for these simulations.

### Affiliate ownership

In a 2027 or later career, open **League → World leagues**, select one of eight competitions and choose a club. Confirming links it to your IPL franchise for the career. The affiliate AI runs its fixtures and transfers. The affiliate office tracks yearly finishes, titles, player moves and development stats. An existing save can opt in.

- During the regular season, promote one eligible player per year. The player signs through season end at the remaining-season free-agent price. You need a squad place, room in the purse and an overseas place for an import. Leave room during the auction if you plan to promote someone. The game protects reserved player classes and existing contracts.
- Loan up to two players aged 23 or younger at once. They still count against IPL squad and salary limits. Keep a legal XI at home. A player can go out once per season, return on request or come back automatically at season close. Each appearance contributes 60% of a full IPL appearance toward the development workload cap. Growth still depends on talent and age.
- After each season, up to two eligible new players from each competition enter the auction based on runs and wickets for AI clubs. Records use Cricsheet identities. Some names appear as initials. Ages and roles are modeled where the source lacks them. Overseas competitions run alongside IPL rounds in game time.


## World scouting and rule changes

Open **Affiliate → World Leagues → World Scouting** to search the register. In the offseason, invite up to three eligible players before locking retentions or releases. Invitations add players to your shortlist and the public auction. All teams can bid. Standard IPL careers automatically draw up to 40 more players per season from 2028. Two international competitions each winter can send up to four regular entrants instead of two. Affiliate promotions stay separate.

The register in `data/world-register.json` adapts [Cricsheet match data](https://cricsheet.org/downloads/) and the [people register](https://cricsheet.org/register/) under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). The 2,329 players each appeared in at least two men's T20 scorecards in the 2023–26 sample, including an appearance in 2025 or 2026. Data runs through December 21, 2026. The build script `scripts/world-register.py` matches IDs and compares name variants with the existing rosters. Some scorecards use initials. The game leaves country blank where it cannot establish a representative team or Indian domestic registration. Age, role, skill and auction eligibility are simulation estimates.

From 2029, standard IPL careers have a 40% chance per offseason of a single rule change. The powerplay can switch between five and six overs, the Impact Player bench between four and five, squads can expand up to 27 and teams can get a permanent ₹2.5 Cr purse increase. Each change appears before squad decisions and in the news. **Tools → Settings → League rules** shows the history and lets you disable future changes. Reloading a save preserves the decisions.
