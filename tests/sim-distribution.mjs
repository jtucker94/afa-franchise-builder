/* Headless league distribution against researched NFL benchmarks, plus a
 * weak-roster season guard that reproduces the 0-17 complaint.
 * node tests/sim-distribution.mjs
 */
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const sandbox = { window: {}, console, Math, Date };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const file of ["js/players-nfl.js", "js/data.js", "js/draft-engine.js", "dynasty/coaches.js", "gameday/engine.js"]) {
  vm.runInContext(fs.readFileSync(root + file, "utf8"), sandbox, { filename: file });
}
const { AFA, AFADraft, AFACoaches, AFAGameDay: G } = sandbox;
const TEAMS = AFA.TEAMS;
const PLAYERS = AFA.PLAYERS;
const byId = Object.fromEntries(PLAYERS.map((p) => [p.id, p]));

const draft = AFADraft.runSnakeDraft({
  teamIds: TEAMS.map((t) => t.id),
  players: PLAYERS,
  rounds: 53,
  seed: 2027,
  order: TEAMS.map((t) => t.id)
});
const rosters = {};
for (const t of TEAMS) rosters[t.id] = (draft.draft.rosters[t.id] || []).map((id) => byId[id]).filter(Boolean);
const coaches = {};
TEAMS.forEach((t, i) => { coaches[t.id] = AFACoaches.createCoach(AFA.COACHES[i], { seed: 2027 + i * 97 }); });

function side(t, ovrScale) {
  const roster = rosters[t.id].map((p) => ovrScale === 1 ? p : Object.assign({}, p, {
    ovr: Math.max(40, Math.min(99, Math.round((p.ovr || 70) * ovrScale)))
  }));
  return {
    id: t.id, name: t.city + " " + t.nick, abbr: t.abbr, primary: t.primary, secondary: t.secondary,
    roster, coach: coaches[t.id],
    philosophy: G.defaultPhilosophy(), chemistry: G.defaultChemistry(), gamePlan: G.defaultGamePlan()
  };
}
const sides = Object.fromEntries(TEAMS.map((t) => [t.id, side(t, 1)]));

function shuffleIds(seed) {
  const ids = TEAMS.map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor((((seed * 7919 + i * 15485863) >>> 0) % 4294967296) / 4294967296 * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

const SEASONS = 3;
let games = 0, homePts = 0, awayPts = 0, homeWins = 0, passYds = 0, rushYds = 0, plays = 0, passPlays = 0, rushPlays = 0;
let cmp = 0, att = 0, sacks = 0, ints = 0, fum = 0, fgAtt = 0, fgMade = 0, punts = 0, fourthAtt = 0, fourthConv = 0;
let tdPass = 0, tdRush = 0;
const margins = [];
for (let s = 0; s < SEASONS; s++) {
  for (let w = 0; w < 17; w++) {
    const ids = shuffleIds(s * 17 + w + 1);
    for (let i = 0; i < 32; i += 2) {
      let a = ids[i], b = ids[i + 1];
      if ((((s * 7919 + w * 104729 + i * 15485863) >>> 0) % 2) === 0) { const tmp = a; a = b; b = tmp; }
      const res = G.simulateGame(sides[a], sides[b], { seed: `${s}:${w}:${a}:${b}`, injuries: false, timeline: false });
      games++;
      const hs = res.score.home, as = res.score.away;
      homePts += hs; awayPts += as;
      if (hs > as) homeWins++;
      margins.push(Math.abs(hs - as));
      for (const k of ["home", "away"]) {
        const box = res.boxScore[k];
        passYds += box.passYds; rushYds += box.rushYds; cmp += box.cmp; att += box.att; sacks += box.sacks;
      }
      for (const p of res.plays) {
        if (p.kind === "run" || p.kind === "pass") {
          plays++;
          if (p.kind === "run") rushPlays++; else passPlays++;
        }
        if (p.kind === "fg") { fgAtt++; if (p.fg) fgMade++; }
        if (p.kind === "punt") punts++;
        if (p.down === 4 && (p.kind === "run" || p.kind === "pass")) {
          fourthAtt++;
          if (p.firstDown || p.touchdown) fourthConv++;
        }
        if (p.kind === "pass" && p.interception) ints++;
        if (p.fumble) fum++;
        if (p.touchdown) { if (p.kind === "run") tdRush++; else tdPass++; }
      }
    }
  }
}
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const pct = (fn) => margins.filter(fn).length / margins.length;
const metrics = {
  games,
  ppg: (homePts + awayPts) / (games * 2),
  homePtsPerGame: homePts / games,
  awayPtsPerGame: awayPts / games,
  homePointDiff: (homePts - awayPts) / games,
  homeWinPct: homeWins / games,
  playsPerTeam: plays / (games * 2),
  passPlaysPerTeam: passPlays / (games * 2),
  rushPlaysPerTeam: rushPlays / (games * 2),
  ypp: (passYds + rushYds) / plays,
  passYdsPerTeam: passYds / (games * 2),
  rushYdsPerTeam: rushYds / (games * 2),
  cmpPct: cmp / att,
  sacksPerTeam: sacks / (games * 2),
  turnoversPerTeam: (ints + fum) / (games * 2),
  fgAttPerTeam: fgAtt / (games * 2),
  fgMadePct: fgMade / fgAtt,
  puntsPerTeam: punts / (games * 2),
  fourthAttPerTeam: fourthAtt / (games * 2),
  fourthConvPct: fourthConv / fourthAtt,
  tdPassPerTeam: tdPass / (games * 2),
  tdRushPerTeam: tdRush / (games * 2),
  avgMargin: avg(margins),
  oneScorePct: pct((m) => m <= 8),
  blowout25Pct: pct((m) => m >= 25)
};

const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function between(v, lo, hi, label) {
  check(Number.isFinite(v) && v >= lo && v <= hi, `${label} ${Number(v).toFixed(3)} outside ${lo}-${hi}`);
}

// Researched NFL targets: 22-23 PPG, ~63 plays, ~5.3 YPP, ~65% completion,
// ~2.3 sacks, ~1.3 turnovers, ~85% FGs, ~54% fourth-down conversions, and a
// 53-54% home win rate with a modern ~1.5-2 point home edge.
between(metrics.ppg, 20.5, 24.5, "points per team per game");
between(metrics.playsPerTeam, 59, 67, "plays per team");
between(metrics.ypp, 5.0, 5.8, "yards per play");
between(metrics.cmpPct, 0.61, 0.68, "completion percentage");
between(metrics.sacksPerTeam, 1.8, 3.0, "sacks per team");
between(metrics.turnoversPerTeam, 1.0, 1.65, "turnovers per team");
between(metrics.fgMadePct, 0.80, 0.90, "field goal percentage");
between(metrics.fourthAttPerTeam, 0.9, 2.0, "fourth-down attempts per team");
between(metrics.fourthConvPct, 0.48, 0.62, "fourth-down conversion percentage");
between(metrics.homeWinPct, 0.51, 0.56, "home win percentage");
between(metrics.homePointDiff, 0.5, 2.6, "home point differential");
between(metrics.oneScorePct, 0.38, 0.55, "one-score game share");
between(metrics.blowout25Pct, 0.05, 0.20, "25+ point blowout share");
between(metrics.avgMargin, 10, 14, "average margin");

// 0-17 guard: take the weakest drafted roster, cut every OVR by 10%, and play
// 12 full 17-game seasons with the same late-season resilience the app passes.
// Before soft caps and resilience this produced repeated 0-17 seasons.
const powerOf = (roster, coach) => {
  const list = roster.filter((p) => p && !p.onIR && !p.inactive);
  const top = list.slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 22);
  const avgOvr = top.reduce((s, p) => s + (p.ovr || 70), 0) / Math.max(1, top.length);
  const star = top[0] ? (top[0].ovr || 70) : 60;
  return avgOvr * 0.86 + star * 0.08 + (AFACoaches.teamPowerBonus(coach, roster) || 0);
};
const weakest = TEAMS.map((t) => ({ id: t.id, power: powerOf(rosters[t.id], coaches[t.id]) })).sort((a, b) => a.power - b.power)[0];
const weakSide = side(TEAMS.find((t) => t.id === weakest.id), 0.90);
const opponents = TEAMS.filter((t) => t.id !== weakest.id).map((t) => sides[t.id]);
const resilienceFor = (w, l, t) => {
  const gp = w + l + t;
  if (gp < 5) return 0;
  if (w === 0) return Math.min(0.075, (gp - 4) * 0.012);
  if (w === 1 && gp >= 9) return Math.min(0.035, (gp - 8) * 0.006);
  return 0;
};
const weakSeasons = 12;
const weakWins = [];
for (let s = 0; s < weakSeasons; s++) {
  let w = 0, l = 0, t = 0;
  const order = opponents.map((_, i) => i).sort((a, b) => ((a * 7919 + s * 104729) % 101) - ((b * 7919 + s * 104729) % 101));
  for (let g = 0; g < 17; g++) {
    const opp = opponents[order[g % order.length]];
    const atHome = g % 2 === 0;
    const res = G.simulateGame(atHome ? weakSide : opp, atHome ? opp : weakSide, {
      seed: `weak:${s}:${g}`, injuries: false, timeline: false,
      homeResilience: atHome ? resilienceFor(w, l, t) : 0,
      awayResilience: atHome ? 0 : resilienceFor(w, l, t)
    });
    const hs = res.score.home, as = res.score.away;
    const won = atHome ? hs > as : as > hs;
    const lost = atHome ? hs < as : as < hs;
    if (won) w++; else if (lost) l++; else t++;
  }
  weakWins.push(w);
}
const weakAvgWins = avg(weakWins);
const weakZeroWin = weakWins.filter((w) => w === 0).length;
const weakOneWin = weakWins.filter((w) => w === 1).length;
check(weakZeroWin === 0, `weakest roster went 0-17 in ${weakZeroWin}/${weakSeasons} seasons`);
check(weakAvgWins >= 2.5, `weakest roster averaged only ${weakAvgWins.toFixed(2)} wins`);
check(weakOneWin <= 4, `weakest roster had too many 1-win seasons (${weakOneWin}/${weakSeasons})`);

// Non-finite resilience must be treated as zero, never as NaN that poisons
// completion probabilities and turns every pass into an incompletion.
const nanRes = G.simulateGame(sides[TEAMS[0].id], sides[TEAMS[1].id], { seed: "nan-guard", injuries: false, timeline: false, homeResilience: NaN, awayResilience: NaN });
const zeroRes = G.simulateGame(sides[TEAMS[0].id], sides[TEAMS[1].id], { seed: "nan-guard", injuries: false, timeline: false, homeResilience: 0, awayResilience: 0 });
check(nanRes.score.home === zeroRes.score.home && nanRes.score.away === zeroRes.score.away, "non-finite resilience corrupted a simulated game");

const report = {
  generatedAt: new Date().toISOString(),
  seasons: SEASONS,
  metrics,
  targets: G.TARGETS,
  weakRosterGuard: {
    teamId: weakest.id,
    ovrScale: 0.90,
    seasons: weakSeasons,
    wins: weakWins,
    averageWins: weakAvgWins,
    zeroWinSeasons: weakZeroWin,
    oneWinSeasons: weakOneWin
  },
  failures
};
fs.writeFileSync(root + "docs/sim-distribution-baseline.json", JSON.stringify(report, null, 2));

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((msg) => console.error(" - " + msg));
  console.error(JSON.stringify(metrics, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ metrics, weakRosterGuard: report.weakRosterGuard }, null, 2));
console.log("PASS simulation distribution and 0-17 guard");
