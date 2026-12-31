import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const read = (path) => fs.readFileSync(root + path, "utf8");
const app = read("js/app.js");
const menu = read("js/hub-menu.js");
const html = read("index.html");
const sw = read("sw.js");
const brand = read("js/brand.js");
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

check(app.includes('teamBranding: {}'), "new franchise state has no team branding map");
check(app.includes('if (!state.teamBranding || typeof state.teamBranding !== "object") state.teamBranding = {};'), "older saves are not migrated to team branding");
check(app.includes('state.teamBranding[team.id] = Object.assign({}, teamBrand(team.id)'), "brand updates are not keyed per team");
check(app.includes('delete state.teamBranding[team.id]'), "reset does not remove only the selected team's brand");
check(app.includes('type="color"') && app.includes('brand-color-primary') && app.includes('brand-color-secondary'), "both color pickers are not rendered");
check(app.includes('accept="image/png,image/jpeg,image/webp"'), "logo upload is missing supported image formats");
check((menu.match(/\["branding",\s*"Branding"\]/g) || []).length === 2, "Branding is not reachable from both Team navigation surfaces");
check(html.includes('data-tab="branding"') && html.includes('css/team-branding.css?v=076'), "branding destination or stylesheet is not loaded");
check(sw.includes('const SW_VERSION = "v079"') && sw.includes('"./css/team-branding.css?v=076"'), "service worker does not precache the new stylesheet in the current release");
check(brand.includes('VERSION: "0.1.62"'), "app version did not advance for branding release");

const styleProps = Object.create(null);
const attrs = Object.create(null);
const classes = new Set();
const logo = { hidden: true, src: "", alt: "", setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } };
const fakeDoc = {
  documentElement: { style: { setProperty(k, v) { styleProps[k] = v; }, removeProperty(k) { delete styleProps[k]; } }, setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } },
  body: { classList: { add(k) { classes.add(k); }, remove(k) { classes.delete(k); } } },
  getElementById(id) { return id === "team-corner-logo" ? logo : null; }
};
const sandbox = { document: fakeDoc };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(read("js/team-theme.js"), sandbox, { filename: "js/team-theme.js" });
const customLogo = "data:image/png;base64,iVBORw0KGgo=";
const themeResult = sandbox.AFATheme.apply({ id: "hart", city: "Hartford", nick: "Whalers", primary: "#046A38", secondary: "#1C8AD4", logo: "hartford-whalers.jpg", logoData: customLogo });
check(themeResult.themed && logo.src === customLogo && logo.hidden === false, "custom logo data URL was not applied to team theme");
check(styleProps["--team-primary"] === "#046A38" && styleProps["--team-secondary"] === "#1C8AD4", "team palette was not applied to theme variables");
const oversized = "data:image/png;base64," + "A".repeat(180001);
sandbox.AFATheme.apply({ id: "hart", city: "Hartford", nick: "Whalers", primary: "#046A38", secondary: "#1C8AD4", logo: "hartford-whalers.jpg", logoData: oversized });
check(logo.src === "logos/hartford-whalers.jpg", "oversized custom logo did not fall back to the official logo");

const hashes = JSON.parse(read("asset-hashes.json"));
const hash = crypto.createHash("sha256").update(fs.readFileSync(root + "css/team-branding.css")).digest("hex").slice(0, 16);
check(hashes["css/team-branding.css"] === hash, "branding stylesheet hash is missing or stale");

if (failures.length) {
  console.error("FAILED " + failures.length);
  failures.forEach((message) => console.error(" - " + message));
  process.exit(1);
}
console.log("team branding regression ok");
