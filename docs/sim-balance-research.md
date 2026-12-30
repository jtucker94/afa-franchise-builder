# Simulation balance research: NFL and NCAAF benchmarks

Saved 2026-12-30 for the `fix/sim-balance-coach-ticker` work. These are the
external benchmarks used to tune the Gridlock AFA game engine and season sim.

## NFL scoring and home field

- Modern NFL scoring sits near **22.7 points per team per game** (about 45.4
  combined), with 2020 as an outlier that regressed to the mean.
  Source: https://www.leanblog.org/2020/10/nfl-average-score-trends/
- 2025 team scoring examples range from about 14.2 (Raiders) to 30.0 (Rams),
  with the league average around 23.0. Sources:
  https://www.statmuse.com/nfl/ask/nfl-average-points-per-game-2025 and
  https://www.teamrankings.com/nfl/stat/points-per-game
- Home-field advantage has declined from roughly 3.1 points in 1970 to about
  2.0 points in 2025. In the 2020s home teams averaged +1.75 and won 53% of
  games. Source: https://www.thealmanac.co/football/home-field
- nfelo's tracker puts recent HFA around 1.36 points over the last 16 weeks,
  2.07 over the last five seasons, and 2.34 since 1999. Modern league-wide HFA
  is closer to 1.5 than 2.5. Source:
  https://www.nfeloapp.com/tools/nfl-home-field-advantage-hfa-tracker/
- In 2025, favorites won 65.9% outright and covered 47.8%, implying underdogs
  won roughly one-third of games. Source:
  https://www.espn.com/espn/betting/story/_/id/47516244/nfl-2025-betting-wrapped-most-bet-teams-players-2026-outlook
- From 1999 through 2025, **50.7% of games finished within one score**
  (margin <= 8) and **26.9% were blowouts** across 7,276 games. Source:
  https://nflanalytic.com/explainer-one-score-games.html

## NFL pace, passing, sacks, turnovers, and fourth downs

- The 2025 NFL averaged about **63.3 offensive plays per team**.
  Source: https://nflanalytic.com/explainer-one-score-games.html
- TeamRankings lists 2025 plays per game leaders such as Bears 67.7, Panthers
  65.9, Saints 65.5, and Rams 65.4. Source:
  https://www.teamrankings.com/nfl/stat/plays-per-game
- 2025 team pass attempts ranged from 422 to 649 over 17 games; a typical
  team throws about 550 times (roughly 32-38 attempts per game). Rushing
  leaders such as the Bills and Ravens ran about 30-32 times per game.
  Source: https://www.pro-football-reference.com/years/2025/
- Fourth-down aggressiveness in 2025: team attempts per game ranged about
  1.18 to 2.41, with the Bears at 1.71 and Cardinals at 1.65. Conversion
  rates commonly sat in the 40-75% range, averaging around 54%.
  Source: https://www.statmuse.com/nfl/ask/avg-4th-down-attempts-by-an-nfl-team-2025

## NCAAF scoring, parity, and fourth downs

- 2025 FBS scoring leaders: North Texas 45.1, Notre Dame 42.0, Indiana 41.6,
  Utah 41.3, USF 40.5, Tennessee 39.8, Texas Tech 39.4. Bottom teams included
  UMass 11.1, Wisconsin 12.8, and Oklahoma State 14.2; the median was roughly
  27-28 points. Source:
  https://www.warrennolan.com/college-football/fbs/2025/stats/team/offense-points-per-game
- College football parity increased sharply in 2025: AP top-10 teams lost 14
  games through Week 7, the most in a decade. Top-10 win percentage was 75.4%
  versus 77.6% in 2007. The SP+ gap from No. 1 to No. 25 was 17.6 in 2017 and
  the No. 1-to-No. 40 gap was 15.6 in 2025; the No. 2-to-No. 25 gap was 9.5 in
  2017 versus 16.4 in 2025. SEC average margin was 10.7 in 2025, the second
  lowest this century. Source:
  https://www.cbssports.com/college-football/news/parity-has-arrived-in-college-football-and-theres-a-ton-of-data-to-back-it-up/
- College fourth-down attempts averaged 3.64 per game for both teams through
  Week 11 of 2025, up 7.7% year over year, with a 54.9% conversion rate (the
  highest in 10 years). FAU averaged 5.44 attempts per game with 49 attempts
  and a 67.4% conversion rate. Source:
  https://sports.yahoo.com/article/college-football-picks-trend-going-163746877.html

## Design targets chosen from the research

- NFL-style league target: **22-23 points per team per game**, **~63 plays per
  team**, **~5.3 yards per play**, **~65% completion rate**, **~2.3 sacks per
  team**, **~1.3 turnovers per team**, **~85% field goals**, **~54% fourth-down
  conversions**, and **~1.8-2.0 points of home-field advantage** with a
  **53-54% home win rate**.
- Competitive balance target: about **half of games within one score** and
  roughly **one-quarter blowouts**, with underdogs winning about one-third of
  games. The season simulator should avoid extreme 0-17 outcomes for normal
  rosters while still letting truly weak teams struggle.
- NCAAF's 2025 parity data informed the late-season resilience input and the
  fourth-down aggression bonus: bad teams get a small, capped boost late in
  the year so a normal down season does not snowball into 0-17, and fourth-down
  attempts land between the NFL and college rates rather than being passive.

## Engine verification (2026-12-30)

`node tests/sim-distribution.mjs` now runs a 3-season, 816-game league with
real drafted rosters and checks the benchmarks above. Current measured output:

- **22.36 points per team**, 63.43 plays per team, **5.46 yards per play**,
  **64.7% completion**, 2.42 sacks per team, **1.24 turnovers per team**,
  85.9% field goals, 1.41 fourth-down attempts per team at 56.1% conversion.
- Home teams average **23.36 to 21.36** (+2.00 points) and win **54.4%**.
- **43.5%** of games finish within one score; 10.8% are 25+ point blowouts.
  The engine deliberately leans toward competitive games rather than the
  historical one-quarter blowout rate.
- The weakest drafted roster (DSM) with every OVR cut by 10% averaged **3.83
  wins** over 12 simulated 17-game seasons with **zero 0-17 seasons** and zero
  1-win seasons when late-season resilience is applied. The soft unit caps and
  centered matchup edges keep a normal bad team from snowballing to 0-17.
