/* AFA map geography. node tests/usa-map.test.mjs */
import crypto from "crypto";
import fs from "fs";
import vm from "vm";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => fs.readFileSync(root + p, "utf8");
const failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(read("js/data.js"), sandbox);
vm.runInContext(read("js/team-cities.js"), sandbox);

const teams = sandbox.AFA.TEAMS;
const cities = sandbox.AFA_TEAM_CITIES;
const project = sandbox.AFAMapProject;
const view = sandbox.AFA_MAP_VIEW;
check(teams.length === 32, "AFA team count changed");
check(view && view.width === 900 && view.height === 530, "map viewBox changed");
check(Object.keys(cities).length === 32, "city count changed");
teams.forEach((team) => {
  const place = cities[team.id];
  check(place && place.city && place.state, team.id + " is missing a city");
  if (!place) return;
  check(Number.isFinite(place.lat) && place.lat > 24 && place.lat < 72, team.id + " latitude out of range");
  check(Number.isFinite(place.lon) && place.lon > -180 && place.lon < -65, team.id + " longitude out of range");
  const pt = project(place.lat, place.lon);
  check(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y), team.id + " has no projected point");
  if (pt) check(pt.x > 20 && pt.x < 880 && pt.y > 0 && pt.y < 510, team.id + " pin is outside the map");
});

function near(actual, expected, label) {
  const dx = Math.abs(actual.x - expected.x);
  const dy = Math.abs(actual.y - expected.y);
  check(dx < 0.2 && dy < 0.2, label + " is not on the Albers USA coordinate (off by " + dx.toFixed(2) + "," + dy.toFixed(2) + ")");
}
near(project(41.824, -71.4128), { x: 824.55, y: 147.48 }, "Providence");
near(project(47.6588, -117.426), { x: 219.56, y: 51.59 }, "Spokane");
near(project(36.7378, -119.7871), { x: 139.73, y: 243.14 }, "Fresno");
near(project(61.2181, -149.9003), { x: 171.16, y: 446.94 }, "Anchorage");
check(project(61.2181, -149.9003).alaska === true, "Anchorage is not in the Alaska inset");
check(project(41.824, -71.4128).alaska === false, "Providence is marked as Alaska");
near(project(21.3069, -157.8583), { x: 298.48, y: 450.99 }, "Honolulu");
check(project(21.3069, -157.8583).hawaii === true, "Honolulu is not in the Hawaii inset");

const map = read("assets/usa-map.svg");
check(map.includes('viewBox="0 0 900 530"'), "map SVG viewBox does not match the pin projection");
check((map.match(/<path /g) || []).length === 51, "map SVG should contain the 50 states and DC");
check(map.includes("ALASKA") && map.includes("HAWAII"), "map insets are not labeled");
check(map.includes("usa-border") && map.includes("usa-states"), "map state outlines are missing");
check(!map.includes("Puerto Rico") && !map.includes("Guam"), "map should show the 50 states and DC, not territories");

const app = read("js/app.js");
const css = read("css/style.css");
check(app.includes('assets/usa-map.svg?v=074'), "map page does not use the real U.S. map asset");
check(app.includes("pin.lx") && app.includes("pin.ly") && app.includes('class="map-tag'), "map labels do not fan out from the exact city dots");
check(app.includes('class="map-pin') && app.includes('class="map-dot"'), "map city dots are missing");
check(app.includes("pin.x / 9") && app.includes("pin.y / 5.3"), "map pins are not positioned from the projection");
check(!app.includes("M78 168 L118 92"), "old decorative polygon map is still rendered");
check(!app.includes("((lon + 125) / 59)"), "old bounding-box projection is still used");
check(!css.includes(".usa-land") && !css.includes(".usa-alaska"), "old fake-map styles remain");
check(css.includes("aspect-ratio: 900 / 530"), "map container aspect ratio does not match the SVG");
check(css.includes(".map-tag") && css.includes(".map-dot"), "map marker styles are missing");

const sw = read("sw.js");
const hashes = JSON.parse(read("asset-hashes.json"));
const hash = crypto.createHash("sha256").update(fs.readFileSync(root + "assets/usa-map.svg")).digest("hex").slice(0, 16);
check(sw.includes("./assets/usa-map.svg?v=074"), "map asset is not precached by the service worker");
check(hashes["assets/usa-map.svg"] === hash, "map asset hash is stale");

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((msg) => console.error(" - " + msg));
  process.exit(1);
}
console.log("PASS USA map geography and asset");
