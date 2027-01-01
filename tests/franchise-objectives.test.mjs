import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => fs.readFileSync(root + p, "utf8");
const app = read("js/app.js");
const hashes = JSON.parse(read("asset-hashes.json"));
const hash = (p) => crypto.createHash("sha256").update(fs.readFileSync(root + p)).digest("hex").slice(0, 16);

assert.match(app, /Week \$\{state\.week \|\| 1\} objectives/);
assert.match(app, /state\.weeklyPrep\[weekKey\]/, "weekly objectives are keyed to the team, season, and week");
assert.match(app, /id="btn-weekly-review"/, "weekly scouting report objective action is rendered");
assert.match(app, /state\.weeklyPrep\[key\]\.reportReviewed = !state\.weeklyPrep\[key\]\.reportReviewed/, "opponent report review persists and can be toggled");
assert.match(app, /const focusSet = !!\(plan\.week === state\.week/, "weekly gameplan focus objective reflects saved current-week state");
assert.match(app, /state\.prospectBoards\[boardKey\]/, "prospect board is separated by class and team");
assert.match(app, /data-scout-watch/, "draft board renders prospect shortlist controls");
assert.match(app, /Put three team-need prospects on your board/, "scouting goals include filling positional needs");
assert.match(app, /Spend scouting points on three prospects/, "scouting goals include detailed prospect evaluation");
assert.equal(hashes["js/app.js"], hash("js/app.js"), "app asset hash is stale");
console.log("franchise-objectives.test.mjs: ok");
