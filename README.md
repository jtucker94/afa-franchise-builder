# Gridlock AFA — AFA prototype (formerly GM Franchise Builder)

Display name **Gridlock AFA** (provisional; set in `js/brand.js`, plus the static `<title>`/meta in `index.html` and `manifest.json`). Earlier working title: GM Franchise Builder. The retail name stays Franchise Builder. This folder is a playable, static Alliance Football Association (AFA) prototype.

## How to open

Open `index.html` in a current desktop browser (Chrome, Edge, Firefox, or Safari).

- Double-click the file, or
- From this folder: `python3 -m http.server 8765` and visit `http://localhost:8765/`

No backend is required. Progress is stored in the browser's `localStorage`. Slot 1 uses `afa-gm-franchise-builder-v029`. Slots 2 and 3 sit beside it. Refresh keeps coach hires, the draft, rosters, and the season.

Repo size is not phone download size. The service worker caches the playable shell; optional files such as careers and player profiles load when you open those screens.

## How to play

1. **Boot** — The logo mark fades in and out over ~5 seconds before the main menu. Click to skip.
2. **Play Story** — Choose **Commissioner's Desk** (all 32 clubs) or **Take a Club** (one franchise; the other 31 desks auto-fill).
3. **Cold open** — The NFL has folded; the AFA rises. You are Jordan, charged with opening the league.
4. **Coach assignment** — All 32 NFL head coaches from the 2025 season are free agents. Hire one for every AFA club. Use **Assist** (best remaining coach onto the selected or next vacant desk) or **Auto-assign remaining** to fill the board, then lock hires.
5. **Founding snake draft** — The NFL pool is real players only, about 2,500 names. Teams draft 1→32, then reverse, for 53 rounds. Leftover players become free agents. Each desk can be **Manual**, **Assisted**, or **Auto**.
6. **Season hub** — Division standings, a weekly slate, roster and depth, trades, free agency, contracts, and simulated games.

## Data in this build

- 32 AFA teams across Eastern and Western conferences (8 divisions)
- Real NFL head coaches with game ratings
- Real NFL players only. Ratings are approximate and game-only, not official Madden numbers
- 2027 and 2028 college classes are real compiled prospects. 2029 has no class. 2030 and later are fictional and labeled
- Approved team logos are resized JPEGs in `logos/`

## Controls that matter

- **Continue** on the menu resumes a saved league.
- **Reset save** clears `localStorage` and returns to the menu.
- In single-franchise mode you draft, cut, and sign for your club; you must be on one side of a trade. Commissioner mode can force any trade.

## v0.1 notes

Rosters are 53-man after the founding draft. Simulated results, cap growth, generated prospects, playoff odds, and challenge cards are labeled in the game. Share codes recreate the founding seed, preset, and club. Civic Horizon is not part of this project.
