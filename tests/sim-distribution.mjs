/* Headless game distribution. Does not retune scoring.
 * node tests/sim-distribution.mjs
 */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console, Math, Date };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(root + "gameday/engine.js", "utf8"), sandbox);
const G = sandbox.AFAGameDay;

function roster(seed) {
  const pos = ["QB", "QB", "RB", "RB", "RB", "WR", "WR", "WR", "WR", "TE", "TE", "OT", "OT", "OG", "OG", "C", "DE", "DE", "DT", "DT", "LB", "LB", "LB", "CB", "CB", "CB", "S", "S", "K", "P"];
  return pos.map((p, i) => ({
    id: seed + "-" + p + i,
    name: p + i,
    pos: p,
    ovr: 68 + ((seed + i * 3) % 22),
    weight: p === "RB" && i === 3 ? 236 : 210,
    age: 26
  }));
}

function side(id, seed, power) {
  return { id, name: id, abbr: id.slice(0, 3).toUpperCase(), roster: roster(seed), power, primary: "#123", secondary: "#abc" };
}

const games = [];
for (let seed = 1; seed <= 2720; seed++) {
  const result = G.simulateGame(side("home", seed, 78), side("away", seed + 50, 74), { seed, injuries: false });
  games.push(result);
}

function avg(xs) { return xs.reduce((a, b) => a + b, 0) / xs.length; }
const ppg = avg(games.flatMap((g) => [g.score.home, g.score.away]));
const margins = games.map((g) => Math.abs(g.score.home - g.score.away));
const homeWins = games.filter((g) => g.score.home > g.score.away).length / games.length;
const low = games.flatMap((g) => [g.score.home, g.score.away]).filter((n) => n <= 3).length / (games.length * 2);
const blow = margins.filter((n) => n >= 25).length / margins.length;
const lines = games.flatMap((g) => [].concat(g.playerStatLines.home, g.playerStatLines.away));
const withYards = lines.filter((r) => (r.passing_yards || 0) + (r.rushing_yards || 0) + (r.receiving_yards || 0) > 0).length;

const report = {
  games: games.length,
  ppg,
  margin: avg(margins),
  homeWinPct: homeWins,
  scoreAtMost3: low,
  marginAtLeast25: blow,
  statLinesWithYards: withYards,
  targets: G.TARGETS
};
fs.writeFileSync(root + "docs/sim-distribution-baseline.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (withYards < 100) {
  console.error("box score lines stayed empty");
  process.exit(1);
}
if (ppg < 14 || ppg > 36) {
  console.error("ppg outside a wide sanity band");
  process.exit(1);
}
