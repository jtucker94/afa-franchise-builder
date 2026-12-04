#!/usr/bin/env node
// Weekly (Thursday) read-only snapshot of Jordan's two Sleeper rosters.
// Usage: node scripts/sleeper-snapshot.mjs
// Writes data/sleeper-snapshots/<league>-<season>-wk<NN>.json. GET requests only; nothing is written to Sleeper.
import fs from "fs"; import path from "path";
const LEAGUES = [
  { key: "dd", name: "Dynasty Domination", leagueId: "1355552579894923264", rosterId: 7, team: "Taylor Park Boys" },
  { key: "ogffl", name: "OGFFL", leagueId: "1312302487876677632", rosterId: 1, team: "Daniel Jonestown Massacre" }
];
const out = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "data", "sleeper-snapshots");
const get = async (u) => { const r = await fetch("https://api.sleeper.app/v1" + u, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
const state = await get("/state/nfl");
fs.mkdirSync(out, { recursive: true });
for (const L of LEAGUES) {
  const rosters = await get(`/league/${L.leagueId}/rosters`);
  const mine = rosters.find((r) => r.roster_id === L.rosterId);
  if (!mine) { console.error("roster not found", L.key); process.exitCode = 1; continue; }
  const snap = { league: L.name, leagueId: L.leagueId, rosterId: L.rosterId, team: L.team, owner: "jtuck94",
    season: state.season, week: state.week, fetchedAt: new Date().toISOString(),
    players: mine.players || [], starters: mine.starters || [], reserve: mine.reserve || [], taxi: mine.taxi || [] };
  const f = path.join(out, `${L.key}-${state.season}-wk${String(state.week).padStart(2, "0")}.json`);
  fs.writeFileSync(f, JSON.stringify(snap, null, 1));
  console.log(f, snap.players.length, "players");
}
