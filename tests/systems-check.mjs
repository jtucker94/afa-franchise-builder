/* Headless systems check. Serves nothing itself.
 * Expects http://127.0.0.1:8765 and google-chrome.
 * node tests/systems-check.mjs
 */
import { spawn } from "child_process";
import { setTimeout as wait } from "timers/promises";
import fs from "fs";

const PORT = 9334;
const BASE = "http://127.0.0.1:8765/?syscheck=1";
const OUT = process.env.SYSTEMS_CHECK_OUT || "/tmp/systems-check-status.json";
const SHOTS = process.env.SYSTEMS_CHECK_SHOTS || "/tmp";
const chrome = spawn("google-chrome", [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=/tmp/chrome-afa-syscheck",
  "--window-size=1280,900",
  "about:blank"
], { stdio: ["ignore", "ignore", "pipe"] });
let chromeErr = "";
chrome.stderr.on("data", (buf) => {
  chromeErr += buf.toString();
  if (chromeErr.length > 600) chromeErr = chromeErr.slice(-600);
});
chrome.on("error", (err) => { status.steps.chromeSpawn = String(err && err.message || err); });
chrome.on("exit", (code) => { status.steps.chromeExit = code; });

const status = {
  ranAt: new Date().toISOString(),
  ok: false,
  steps: {},
  consoleErrors: [],
  screenshots: []
};

function finish(code) {
  try { fs.writeFileSync(OUT, JSON.stringify(status, null, 2)); } catch (e) { console.error(e); }
  chrome.kill("SIGKILL");
  process.exit(code);
}

async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + " " + res.status);
  return res.json();
}

let version = null;
for (let i = 0; i < 80; i++) {
  try { version = await json("http://127.0.0.1:" + PORT + "/json/version"); break; }
  catch (e) { await wait(250); }
}
if (!version) {
  status.steps.chrome = "devtools did not open";
  if (chromeErr) status.steps.chromeLog = chromeErr;
  finish(1);
}

const browser = new WebSocket(version.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
browser.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === "Runtime.exceptionThrown") {
    const text = msg.params && msg.params.exceptionDetails && msg.params.exceptionDetails.text;
    if (text) status.consoleErrors.push(String(text));
  }
  if (msg.method === "Runtime.consoleAPICalled" && msg.params && msg.params.type === "error") {
    const args = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
    if (args && !/favicon/i.test(args)) status.consoleErrors.push(args);
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
function send(method, params, sessionId) {
  const msgId = ++id;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(msgId);
      reject(new Error("CDP timeout: " + method));
    }, 12000);
    pending.set(msgId, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (err) => { clearTimeout(timer); reject(err); }
    });
    browser.send(JSON.stringify({ id: msgId, method, params, sessionId }));
  });
}
await new Promise((resolve, reject) => {
  browser.addEventListener("open", resolve);
  browser.addEventListener("error", () => reject(new Error("browser websocket failed")));
});

const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Console.enable", {}, sessionId);

async function evalJson(expression) {
  const ev = await send("Runtime.evaluate", { expression, returnByValue: true }, sessionId);
  const raw = ev.result && ev.result.value;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return { raw }; }
}
async function shot(name) {
  const image = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  const path = SHOTS + "/" + name + ".png";
  fs.writeFileSync(path, Buffer.from(image.data, "base64"));
  status.screenshots.push(path);
}
async function metrics(width, height) {
  await send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 2, mobile: width < 500
  }, sessionId);
}

try {
  await metrics(1280, 900);
  await send("Page.navigate", { url: BASE }, sessionId);
  let pool = null;
  for (let i = 0; i < 40; i++) {
    await wait(400);
    pool = await evalJson("JSON.stringify({headers:document.querySelectorAll('.pool-sort-btn').length,rows:document.querySelectorAll('#player-body tr').length,sort:!!document.getElementById('board-sort'),name:(document.querySelector('#player-body tr td.name-col')||{}).innerText||''})");
    if (pool && pool.rows > 0 && pool.headers > 8) break;
  }
  status.steps.draftPool = pool;
  if (!pool || pool.rows < 1) throw new Error("draft pool did not render");

  await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-sort=age]'); if(b) b.click(); return true;})())");
  await wait(300);
  const ages = await evalJson("JSON.stringify((function(){var rows=[].slice.call(document.querySelectorAll('#player-body tr')); var ages=rows.slice(0,8).map(function(r){var cells=r.querySelectorAll('td'); return Number(cells[3]&&cells[3].textContent);}); var arrow=(document.querySelector('[data-sort=age]')||{}).textContent||''; return {ages:ages, arrow:arrow};})())");
  status.steps.ageSort = ages;
  const sorted = ages && ages.ages && ages.ages.every((n, i, arr) => i === 0 || !(arr[i - 1] > n));
  if (!sorted || !/↑/.test(ages.arrow || "")) throw new Error("age sort did not go youngest to oldest");
  await evalJson("JSON.stringify((function(){var el=document.getElementById('pool-head'); if(el) el.scrollIntoView({block:'center'}); return true;})())");
  await wait(200);
  await shot("pool-sorted-desktop");

  await metrics(390, 844);
  await evalJson("JSON.stringify((function(){var el=document.getElementById('pool-head'); if(el) el.scrollIntoView({block:'center'}); return true;})())");
  await wait(300);
  const phonePool = await evalJson("JSON.stringify({scroll:!!document.querySelector('.pool-scroll'), sort:!!document.getElementById('board-sort'), sticky:!!document.querySelector('.name-col'), headers:[].map.call(document.querySelectorAll('.pool-sort-btn'), function(b){return b.textContent;}).slice(0,12)})");
  status.steps.phonePool = phonePool;
  await shot("pool-sorted-iphone");
  await metrics(360, 740);
  await evalJson("JSON.stringify((function(){var el=document.getElementById('pool-head'); if(el) el.scrollIntoView({block:'center'}); return true;})())");
  await wait(200);
  await shot("pool-sorted-360");

  async function expectSort(screenLabel) {
    const found = await evalJson("JSON.stringify({headers:document.querySelectorAll('[data-afasort]').length, select:document.querySelectorAll('[data-afasort-select], #board-sort, #dir-sort').length, arrow:(document.querySelector('[data-afasort].on, [data-sort].on')||{}).textContent||''})");
    if (!found || found.headers < 2) throw new Error(screenLabel + " has no sortable headers");
    return found;
  }
  await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-draft-tab=drafted]'); if(b) b.click(); return !!b;})())");
  await wait(300);
  status.steps.drafted = await expectSort("drafted");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('#draft-tab-view [data-afasort=age]'); if(b) b.click(); return !!b;})())");
  await metrics(390, 844);
  await shot("drafted-sorted-iphone");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-draft-tab=depth]'); if(b) b.click(); return !!b;})())");
  await wait(250);
  status.steps.depth = await expectSort("depth");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-draft-tab=lineup]'); if(b) b.click(); return !!b;})())");
  await wait(250);
  status.steps.lineup = await expectSort("lineup");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-draft-tab=board]'); if(b) b.click(); return !!b;})())");
  await wait(250);
  const still = await evalJson("JSON.stringify({arrow:(document.querySelector('[data-sort=age]')||{}).textContent||''})");
  status.steps.sortPersisted = still;
  if (!still || !/↑|↓/.test(still.arrow || "")) throw new Error("draft age sort did not persist");

  await metrics(390, 844);
  await evalJson("JSON.stringify((function(){var b=document.getElementById('btn-sys-trades'); if(b) b.click(); return !!b;})())");
  let trade = null;
  for (let i = 0; i < 20; i++) {
    await wait(300);
    trade = await evalJson("JSON.stringify({propose:!!document.getElementById('btn-propose-trade'), label:(document.getElementById('btn-propose-trade')||{}).textContent||'', deadline:(document.querySelector('.trade-deadline')||{}).innerText||'', inbox:document.querySelectorAll('[data-inbox]').length})");
    if (trade && trade.propose) break;
  }
  status.steps.tradeScreen = trade;
  if (!trade || !trade.propose) throw new Error("Propose Trade was not visible");
  await shot("trade-iphone");
  await metrics(1280, 900);
  await shot("trade-desktop");
  await metrics(360, 740);
  await shot("trade-360");

  await metrics(390, 844);
  const proposed = await evalJson("JSON.stringify((function(){var o=document.querySelector('tr[data-offer]'); if(o) o.click(); return {offer:(document.getElementById('offer-sel')||{}).innerText||''};})())");
  await wait(200);
  const asked = await evalJson("JSON.stringify((function(){var a=document.querySelector('tr[data-ask]'); if(a) a.click(); return {ask:(document.getElementById('ask-sel')||{}).innerText||''};})())");
  await wait(200);
  const reply = await evalJson("JSON.stringify((function(){var b=document.getElementById('btn-propose-trade'); var before=b?b.disabled:true; if(b && !b.disabled) b.click(); var p=b?b.getBoundingClientRect():null; var acc=document.querySelector('[data-inbox=accept]'); var ar=acc?acc.getBoundingClientRect():null; var overlap=false; if(p&&ar){overlap=!(p.bottom<ar.top||p.top>ar.bottom||p.right<ar.left||p.left>ar.right);} return {disabledBefore:before, reply:(document.querySelector('.ta-status')||{}).textContent||'', reason:(document.querySelector('.ta-detail')||{}).textContent||'', overlap:overlap};})())");
  status.steps.cpuReply = { proposed, asked, reply };
  const words = ((reply && reply.reply) || "") + " " + ((reply && reply.reason) || "");
  if (!proposed || /No players or picks/.test(proposed.offer || "")) throw new Error("tapping your player did not add him to the offer");
  if (!asked || /No players or picks/.test(asked.ask || "")) throw new Error("tapping their player did not add him to the offer");
  if (!reply || reply.disabledBefore) throw new Error("Propose Trade stayed disabled after both sides were filled");
  if (!/Accept|Decline|Counter/.test(words)) throw new Error("CPU did not answer the offer");
  if (reply.overlap) throw new Error("Propose Trade covered an inbox button");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=roster]'); if(b) b.click(); return !!b;})())");
  await wait(300);
  status.steps.roster = await expectSort("roster");
  await shot("roster-sorted-iphone");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=signings]'); if(b) b.click(); return !!b;})())");
  await wait(300);
  status.steps.freeAgents = await expectSort("free agents");
  await shot("free-agents-sorted-iphone");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=trades]'); if(b) b.click(); return !!b;})())");
  await wait(200);
  await shot("trade-iphone-offered");

  const inbox = await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-inbox=accept]'); if(b) b.click(); return {clicked:!!b, text:(document.querySelector('.trade-inbox')||{}).innerText||''};})())");
  await wait(300);
  const after = await evalJson("JSON.stringify({text:(document.querySelector('.trade-inbox')||{}).innerText||''})");
  status.steps.inbox = { inbox, after };
  if (!after || !/accepted/i.test(after.text || "")) throw new Error("inbound offer was not accepted");

  const saved = await evalJson("JSON.stringify({key:localStorage.getItem('afa-gm-franchise-builder-v029') ? 'present' : 'missing'})");
  status.steps.saveKey = saved;
  if (!saved || saved.key !== "present") throw new Error("save key was not written");

  await send("Page.navigate", { url: "http://127.0.0.1:8765/" }, sessionId);
  let resumed = null;
  for (let i = 0; i < 20; i++) {
    await wait(400);
    resumed = await evalJson("JSON.stringify((function(){var boot=document.getElementById('screen-boot'); if(boot && boot.className.indexOf('active')>=0){boot.click();} var cont=document.getElementById('btn-continue'); if(cont && cont.offsetParent){cont.click();} var tab=document.querySelector('#hub-nav [data-tab=trades]'); if(tab) tab.click(); return {inbox:(document.querySelector('.trade-inbox')||{}).innerText||''};})())");
    if (resumed && /accepted/i.test(resumed.inbox || "")) break;
  }
  status.steps.reload = resumed;
  if (!resumed || !/accepted/i.test(resumed.inbox || "")) throw new Error("reload did not restore the accepted trade");

  const saveProbe = "quota-recovery-" + Date.now();
  const forcedSave = await evalJson("JSON.stringify((function(){var st=FB.getState();st.saveRecoveryFixture={marker:'" + saveProbe + "',week:17,teams:Object.keys(st.rosters||{}).length};Object.defineProperty(localStorage,'setItem',{configurable:true,value:function(key,value){if(String(key).indexOf('afa-gm-franchise-builder-v029')===0)throw new DOMException('Quota exceeded','QuotaExceededError');return Storage.prototype.setItem.call(localStorage,key,value);}});var b=document.getElementById('btn-save-anywhere');if(b)b.click();return{clicked:!!b,fixture:st.saveRecoveryFixture};})())");
  status.steps.quotaSaveAttempt = forcedSave;
  if (!forcedSave || !forcedSave.clicked) throw new Error("could not trigger manual save under forced localStorage quota failure");
  await wait(1000);
  const backupProbe = await evalJson("JSON.stringify((function(){window.__saveRecoveryDbProbe=null;var req=indexedDB.open('afa-gm-franchise-builder-idb',1);req.onsuccess=function(){var tx=req.result.transaction('saves','readonly');var g=tx.objectStore('saves').get('afa-gm-franchise-builder-v029');g.onsuccess=function(){window.__saveRecoveryDbProbe=!!(g.result&&String(g.result).indexOf('" + saveProbe + "')>=0);};g.onerror=function(){window.__saveRecoveryDbProbe=false;};};req.onerror=function(){window.__saveRecoveryDbProbe=false;};return{started:true};})())");
  for (let i = 0; i < 20; i++) {
    await wait(100);
    const checked = await evalJson("JSON.stringify(window.__saveRecoveryDbProbe)");
    if (checked !== null) break;
  }
  const backedUp = await evalJson("JSON.stringify(window.__saveRecoveryDbProbe)");
  status.steps.quotaBackup = { setup: backupProbe, stored: backedUp };
  if (backedUp !== true) throw new Error("quota-failed save was not written to IndexedDB");
  await send("Page.navigate", { url: "http://127.0.0.1:8765/" }, sessionId);
  let recovered = null;
  for (let i = 0; i < 30; i++) {
    await wait(300);
    recovered = await evalJson("JSON.stringify((function(){var st=window.FB&&FB.getState();return st&&st.saveRecoveryFixture?{marker:st.saveRecoveryFixture.marker,week:st.saveRecoveryFixture.week,teams:st.saveRecoveryFixture.teams}:null;})())");
    if (recovered) break;
  }
  status.steps.quotaRecovery = recovered;
  if (!recovered || recovered.marker !== saveProbe || recovered.week !== 17) throw new Error("reload did not recover the newest IndexedDB franchise save");

  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=home]'); if(b) b.click(); return true;})())");
  await wait(400);
  const home = await evalJson("JSON.stringify((function(){var st=window.FB.getState(); var week=Number(st.week)||1; var title=st.seasonDone?'season final':('week '+week+' upcoming'); var box=document.getElementById('home-matchup'); var news=document.getElementById('afa-news'); var text=((box&&box.innerText)||'').toLowerCase(); var feed=((news&&news.innerText)||'').toLowerCase(); return {title:text.indexOf(title)>=0, simulated:/simulated afa/.test(text), feed:/simulated afa|no simulated headlines/.test(feed), approval:!!document.getElementById('owner-approval'), recap:!!document.getElementById('btn-recap'), week:week};})())");
  status.steps.home = home;
  if (!home || !home.title || !home.simulated || !home.feed) throw new Error("home is missing the week matchup or AFA news");
  if (home.approval || home.recap) throw new Error("owner approval is still on home");
  await metrics(390, 844);
  const menuFit = await evalJson("JSON.stringify((function(){var bad=[]; document.querySelectorAll('#hub-nav button, .menu-tile, #btn-sim-now, #mobile-menu-btn').forEach(function(b){ if(b.hidden) return; var label=b.querySelector('.hub-nav-text, .menu-tile-text'); var text=(label?label.textContent:b.textContent).replace(/\\s+/g,' ').trim(); if(/^(FA|Sched|Stand|Stad|Dyn|GDay|Sim|Board|Prev|Comm|Depth)$/.test(text)) bad.push(text); if(b.scrollWidth>b.clientWidth+2) bad.push('clip:'+text); }); return {bad:bad, free:(function(){var b=document.querySelector('#hub-nav [data-tab=signings]'); return b?(b.querySelector('.hub-nav-text')||b).textContent.replace(/\\s+/g,' ').trim():'';})()}; })())");
  status.steps.menuFit = menuFit;
  if (!menuFit || menuFit.free !== "Free Agency" || (menuFit.bad && menuFit.bad.length)) throw new Error("menu labels clipped or abbreviated: " + JSON.stringify(menuFit && menuFit.bad));
  await shot("league-menu-iphone");
  await evalJson("JSON.stringify((function(){if (window.AFA && AFA.nav) AFA.nav.go('culture'); return true;})())");
  await wait(400);
  const culture = await evalJson("JSON.stringify({tag:/Hold the line/.test(document.body.innerText), logo:document.querySelectorAll('.culture-hero img').length, approval:!!document.getElementById('owner-approval'), locker:/Locker room/i.test((document.getElementById('hub-body')||{}).innerText||''), recap:!!document.getElementById('btn-recap'), export:!!document.getElementById('btn-export-league'), seat:!!document.getElementById('btn-hot-seat')})");
  status.steps.culture = culture;
  if (!culture || !culture.tag) throw new Error("culture page did not open");
  if (!culture.approval || !culture.recap || !culture.export || !culture.seat) throw new Error("owner approval did not move to the team tab");
  if (!culture.locker) throw new Error("locker room is missing from the team tab");

  await evalJson("JSON.stringify((function(){window.__careersResolve=null; window.__careersOriginal=AFALazy.careers; AFALazy.careers=function(){return new Promise(function(resolve){window.__careersResolve=resolve;});}; var b=document.querySelector('#hub-nav [data-tab=players]'); if(b) b.click(); return !!(b&&document.getElementById('players-tab')&&window.__careersResolve);})())");
  const rosterBeforeLateLoad = await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=roster]'); if(b) b.click(); return {tab:FB.getUi().hubTab, text:(document.getElementById('hub-body')||{}).innerText||''};})())");
  await evalJson("JSON.stringify((function(){if(window.__careersResolve) window.__careersResolve(false); AFALazy.careers=window.__careersOriginal; return true;})())");
  await wait(100);
  const rosterAfterLateLoad = await evalJson("JSON.stringify({tab:FB.getUi().hubTab, text:(document.getElementById('hub-body')||{}).innerText||''})");
  status.steps.playersLateLoad = { before: rosterBeforeLateLoad && rosterBeforeLateLoad.tab, after: rosterAfterLateLoad && rosterAfterLateLoad.tab, errorMessage: !!(rosterAfterLateLoad && /Player careers stayed unloaded/.test(rosterAfterLateLoad.text || '')) };
  if (!rosterBeforeLateLoad || rosterBeforeLateLoad.tab !== "roster" || !rosterAfterLateLoad || rosterAfterLateLoad.tab !== "roster" || status.steps.playersLateLoad.errorMessage) throw new Error("late Players-tab load replaced the active hub tab");

  await evalJson("JSON.stringify((function(){var s=document.querySelector('#hub-nav [data-tab=slate]'); if(s) s.click(); return true;})())");
  await wait(100);
  const scheduleSections = await evalJson("JSON.stringify((document.querySelector('#hub-body > .nav-pills')||{}).getAttribute&&document.querySelector('#hub-body > .nav-pills').getAttribute('data-section'))");
  await evalJson("JSON.stringify((function(){var l=document.querySelector('#hub-nav .hm-hidden [data-tab=standings]'); if(window.AFA && AFA.nav) AFA.nav.go('standings'); return true;})())");
  await wait(100);
  const leagueSections = await evalJson("JSON.stringify((document.querySelector('#hub-body > .nav-pills')||{}).getAttribute&&document.querySelector('#hub-body > .nav-pills').getAttribute('data-section'))");
  status.steps.sectionNavigation = { schedule: scheduleSections, league: leagueSections };
  if (scheduleSections !== "season" || leagueSections !== "season") throw new Error("section links did not update when switching hub sections");

  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=culture]'); if(b) b.click(); return true;})())");
  await wait(300);
  await shot("culture-providence-iphone");
  const saveClear = await evalJson("JSON.stringify((function(){var scroller=document.getElementById('hub-body'); if(scroller) scroller.scrollTop=scroller.scrollHeight; function box(el){if(!el) return null; var r=el.getBoundingClientRect(); var cs=getComputedStyle(el); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height,disp:cs.display};} function hit(a,b){if(!a||!b||a.disp==='none'||a.h<2||b.h<2) return false; return !(a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom);} var fab=box(document.getElementById('btn-save-anywhere')); var last=box(document.getElementById('btn-culture-home')); var ticker=box(document.getElementById('real-news-ticker')); var pause=box(document.querySelector('.rnt-btn')); return {fab:fab&&fab.disp, overlapLast:hit(fab,last), overlapTicker:hit(fab,ticker), overlapPause:hit(fab,pause)}; })())");
  status.steps.saveClear390 = saveClear;
  if (!saveClear || saveClear.overlapLast || saveClear.overlapTicker || saveClear.overlapPause) throw new Error("save button covers the culture page at 390");
  if (saveClear.fab === "none") throw new Error("save button is missing on the phone hub");
  await metrics(360, 740);
  const menuFit360 = await evalJson("JSON.stringify((function(){var bad=[]; document.querySelectorAll('#hub-nav button').forEach(function(b){ if(b.hidden) return; var text=(b.querySelector('.hub-nav-text')||b).textContent.replace(/\\s+/g,' ').trim(); if(b.scrollWidth>b.clientWidth+2) bad.push(text); }); return {bad:bad}; })())");
  status.steps.menuFit360 = menuFit360;
  if (menuFit360 && menuFit360.bad && menuFit360.bad.length) throw new Error("360 menu clipped: " + menuFit360.bad.join(", "));
  await shot("culture-providence-360");
  await metrics(1280, 900);
  await shot("culture-providence-desktop");
  const keyboardMenu = await evalJson("JSON.stringify((function(){var b=document.getElementById('nav-gear'); if(!b) return null; b.focus(); b.click(); var p=document.getElementById('nav-gear-menu'); if(!p||p.hidden) return null; document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); return {hidden:p.hidden,focusRestored:document.activeElement===b};})())");
  status.steps.keyboardMenu = keyboardMenu;
  if (!keyboardMenu || !keyboardMenu.hidden || !keyboardMenu.focusRestored) throw new Error("Escape did not close the menu and restore focus");
  await metrics(390, 400);
  const shortMenu = await evalJson("JSON.stringify((function(){var p=document.querySelector('#hub-body > .nav-pills'); if(!p) return null; return {height:p.clientHeight,scrollHeight:p.scrollHeight,maxHeight:getComputedStyle(p).maxHeight,scrollable:p.scrollWidth>=p.clientWidth,items:p.querySelectorAll('button').length,bottomTabs:document.querySelectorAll('#nav-bottombar .nav-tab').length};})())");
  status.steps.shortViewportMenu = shortMenu;
  if (!shortMenu || !shortMenu.scrollable || shortMenu.items < 5 || shortMenu.bottomTabs !== 5) throw new Error("long League menu is not scrollable in a short viewport");
  await evalJson("JSON.stringify((function(){return true;})())");
  await metrics(1280, 900);
  const saveClearDesk = await evalJson("JSON.stringify((function(){var scroller=document.getElementById('hub-body'); if(scroller) scroller.scrollTop=scroller.scrollHeight; function box(el){if(!el) return null; var r=el.getBoundingClientRect(); var cs=getComputedStyle(el); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height,disp:cs.display};} function hit(a,b){if(!a||!b||a.disp==='none'||a.h<2||b.h<2) return false; return !(a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom);} var fab=box(document.getElementById('btn-save-anywhere')); var last=box(document.getElementById('btn-culture-home')); var ticker=box(document.getElementById('real-news-ticker')); return {overlapLast:hit(fab,last), overlapTicker:hit(fab,ticker)}; })())");
  status.steps.saveClearDesktop = saveClearDesk;
  if (!saveClearDesk || saveClearDesk.overlapLast || saveClearDesk.overlapTicker) throw new Error("save button covers the culture page on desktop");
  await evalJson("JSON.stringify((function(){var s=document.getElementById('hub-team-select'); if(s){s.value='sfe'; s.dispatchEvent(new Event('change'));} var b=document.getElementById('btn-open-culture'); if(b) b.click(); return true;})())");
  await wait(400);
  await shot("culture-santa-fe-desktop");
  await evalJson("JSON.stringify((function(){var b=document.querySelector('#hub-nav [data-tab=gameday]'); if(b) b.click(); return true;})())");
  await wait(300);
  let drive = await evalJson("JSON.stringify({main:!!document.getElementById('gd-main-btn'), matchup:!!document.getElementById('gd-matchup'), emptySlate:/No game on the slate/.test(document.body.innerText), title:/Game Day/i.test(document.body.innerText), modes:document.querySelectorAll('[data-gd-mode]').length, textDrive:document.querySelectorAll('[data-playcall]').length})");
  // Wait for the Game Day render instead of relying only on the fixed 300 ms wait.
  for (let i = 0; i < 20 && !(drive && drive.title && ((drive.main && drive.matchup) || drive.emptySlate)); i++) {
    await wait(250);
    drive = await evalJson("JSON.stringify({main:!!document.getElementById('gd-main-btn'), matchup:!!document.getElementById('gd-matchup'), emptySlate:/No game on the slate/.test(document.body.innerText), title:/Game Day/i.test(document.body.innerText), modes:document.querySelectorAll('[data-gd-mode]').length, textDrive:document.querySelectorAll('[data-playcall]').length})");
  }
  status.steps.gameDayScreen = drive;
  if (!drive || !drive.title || !((drive.main && drive.matchup) || drive.emptySlate)) throw new Error("game day screen controls missing");
  if (drive.textDrive) throw new Error("old text drive still on game day");
  await shot("game-day-iphone");
  await metrics(1280, 900);
  await shot("game-day-desktop");

  const livePlaybook = await evalJson("JSON.stringify((function(){var home={id:'smoke-home',abbr:'HOM',name:'Smoke Home',nickname:'Home',primary:'#0a2a4a',secondary:'#ffffff',roster:AFAGameDay.makeDemoRoster(824,80)};var away={id:'smoke-away',abbr:'AWY',name:'Smoke Away',nickname:'Away',primary:'#8a1c1c',secondary:'#ffffff',roster:AFAGameDay.makeDemoRoster(825,80)};var live=AFAGameDay.createLiveGame(home,away,{seed:824,coachSide:'home',manualPlayCalling:true});var mount=document.getElementById('gameplay-smoke-mount');if(!mount){mount=document.createElement('div');mount.id='gameplay-smoke-mount';document.body.appendChild(mount);}var ctx={game:{id:'smoke-game',home:home.id,away:away.id},home:home,away:away,plays:live.plays,pendingCall:live.pending,coachSide:'home',records:{},weekGames:[],teamById:function(){return null;}};mount.innerHTML=AFALiveGame.render(ctx);window.__systemsLiveFixture={home:home,away:away,live:live,ctx:ctx};return{field:!!mount.querySelector('.lg-snap-field'),options:mount.querySelectorAll('[data-live-call]').length,players:mount.querySelectorAll('.lg-player').length};})())");
  status.steps.livePlaybookDesktop = livePlaybook;
  if (!livePlaybook || !livePlaybook.field || livePlaybook.options < 6 || livePlaybook.players !== 22) throw new Error("live-game fixture did not render both teams and multi-play options");
  await metrics(390, 844);
  const livePhone = await evalJson("JSON.stringify((function(){var grid=document.querySelector('#gameplay-smoke-mount .lg-play-options'); var buttons=[].slice.call(document.querySelectorAll('#gameplay-smoke-mount [data-live-call]')); return {options:buttons.length, gridFit:!!(grid&&grid.scrollWidth<=grid.clientWidth+1), touchTargets:buttons.every(function(b){return b.getBoundingClientRect().height>=44;})};})())");
  status.steps.livePlaybookPhone = livePhone;
  if (!livePhone || livePhone.options < 6 || !livePhone.gridFit || !livePhone.touchTargets) throw new Error("live-game playbook does not fit or provide touch-sized options on phone");
  await shot("live-game-playbook-iphone");
  const snapResult = await evalJson("JSON.stringify((function(){var f=window.__systemsLiveFixture;var mount=document.getElementById('gameplay-smoke-mount');var selected=mount.querySelector('[data-live-call]');var before=f.live.plays.length;var offense=f.live.pending&&f.live.pending.situation&&f.live.pending.situation.possession===f.live.pending.coachSide;var choice={};if(selected)choice[offense?'off':'def']=selected.getAttribute('data-live-call');var playbook=mount.querySelector('[data-live-playbook-id]');if(offense&&playbook)choice.playbookId=playbook.getAttribute('data-live-playbook-id');if(selected)f.live.decide(choice);f.ctx.plays=f.live.plays;f.ctx.pendingCall=f.live.pending;mount.innerHTML=AFALiveGame.render(f.ctx);return{field:!!mount.querySelector('.lg-snap-field'),snapCards:mount.querySelectorAll('.lg-card').length,headline:(mount.querySelector('.lg-snap-result')||{}).textContent||'',snapDelta:f.live.plays.length-before};})())");
  status.steps.liveSnapResult = snapResult;
  if (!snapResult || !snapResult.field || snapResult.snapCards < 2 || !snapResult.headline || snapResult.snapDelta !== 1) throw new Error("calling a live play did not append and render exactly one resolved snap");
  await metrics(1280, 900);
  await shot("live-game-playbook-desktop");

  async function checkTheme(id, primary, tab, shotName) {
    await evalJson("JSON.stringify((function(){var s=document.getElementById('hub-team-select'); if(!s) return false; s.value='" + id + "'; s.dispatchEvent(new Event('change')); var tab=document.querySelector('#hub-nav [data-tab=" + tab + "]'); if(tab) tab.click(); return true;})())");
    await wait(400);
    const theme = await evalJson("JSON.stringify((function(){var cs=getComputedStyle(document.documentElement); var logo=document.getElementById('team-corner-logo'); var save=document.getElementById('btn-save-hub'); var hide=document.querySelector('.rnt-btn'); function box(el){if(!el||el.hidden) return null; var r=el.getBoundingClientRect(); return {top:r.top,left:r.left,right:r.right,bottom:r.bottom,w:r.width,h:r.height};} function hit(a,b){if(!a||!b||a.w<2||b.w<2) return false; return !(a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom);} var lb=box(logo), sb=box(save), hb=box(hide); return {primary:(cs.getPropertyValue('--team-primary')||'').trim().toLowerCase(), themed:document.body.classList.contains('team-themed'), src:logo&&!logo.hidden?logo.getAttribute('src'):'', overlapSave:hit(lb,sb), overlapHide:hit(lb,hb)};})())");
    status.steps["theme-" + id] = theme;
    if (!theme || theme.primary !== primary) throw new Error(id + " theme was " + (theme && theme.primary));
    if (!theme.themed || !theme.src || theme.src.indexOf("logos/") !== 0) throw new Error(id + " logo missing");
    if (theme.overlapSave || theme.overlapHide) throw new Error(id + " logo overlaps a control");
    await shot(shotName);
  }
  await metrics(1280, 900);
  await checkTheme("prov", "#0a2a4a", "roster", "theme-providence-roster-desktop");
  await checkTheme("hart", "#046a38", "lineup", "theme-hartford-lineup-desktop");
  await metrics(390, 844);
  await checkTheme("fre", "#c4a017", "home", "theme-fresno-home-iphone");
  await metrics(360, 740);
  await checkTheme("tuc", "#2d5a27", "roster", "theme-tucson-roster-360");
  const cleared = await evalJson("JSON.stringify(window.AFATheme.apply(null))");
  status.steps.themeNeutral = cleared;
  if (!cleared || cleared.themed !== false) throw new Error("clearing the team did not restore the neutral theme");
  await evalJson("JSON.stringify(window.AFATheme.apply({id:'hart',city:'Hartford',nick:'Whalers',primary:'#046a38',secondary:'#1c8ad4',logo:'hartford-whalers.jpg'}))");

  await send("Page.navigate", { url: "http://127.0.0.1:8765/?screen=players" }, sessionId);
  let directory = null;
  for (let i = 0; i < 20; i++) {
    await wait(400);
    directory = await evalJson("JSON.stringify({sort:!!document.getElementById('dir-sort'), headers:document.querySelectorAll('#dir-list [data-afasort]').length, rows:document.querySelectorAll('#dir-list [data-dir]').length, asOf:(document.getElementById('data-as-of')||{}).textContent||'', stale:(document.getElementById('data-stale')||{}).textContent||'', status:(document.querySelector('#dir-list tr td:last-child')||{}).textContent||''})");
    if (directory && directory.rows > 0 && directory.headers > 3 && /Data as of/.test(directory.asOf || "")) break;
  }
  status.steps.directory = directory;
  if (!directory || directory.headers < 3) throw new Error("players workspace has no sortable columns");
  if (!/Data as of/.test(directory.asOf || "")) throw new Error("players workspace has no data-as-of label");
  const refresh = JSON.parse(fs.readFileSync(new URL("../data/refresh-status.json", import.meta.url), "utf8"));
  const snapStale = Date.now() - new Date(refresh.fetchedAt).getTime() > 36 * 60 * 60 * 1000;
  const warned = /out of date/i.test(directory.stale || "");
  if (snapStale && !warned) throw new Error("stale snapshot did not warn");
  if (!snapStale && warned) throw new Error("fresh snapshot warned that it was old");
  if (snapStale && String(directory.status || "").toLowerCase() === "healthy") throw new Error("stale status was shown as healthy");
  await evalJson("JSON.stringify((function(){var s=document.getElementById('dir-sort'); if(s){s.value='age:asc'; s.dispatchEvent(new Event('change'));} return true;})())");
  await wait(300);
  await metrics(390, 844);
  await shot("directory-sorted-iphone");
  await metrics(360, 740);
  await shot("directory-sorted-360");
  await metrics(1280, 900);
  const directoryDesktop = await evalJson("JSON.stringify({asOf:(document.getElementById('data-as-of')||{}).textContent||'', stale:(document.getElementById('data-stale')||{}).textContent||'', healthy:Array.from(document.querySelectorAll('#dir-list td')).some(function(td){return /^healthy$/i.test(td.textContent.trim());})})");
  status.steps.directoryDesktop = directoryDesktop;
  const deskWarned = /out of date/i.test((directoryDesktop && directoryDesktop.stale) || "");
  if (!directoryDesktop || !/Data as of/.test(directoryDesktop.asOf || "") || deskWarned !== snapStale) throw new Error("desktop players view lost the freshness label");
  if (snapStale && directoryDesktop.healthy) throw new Error("desktop stale status was shown as healthy");
  await shot("directory-sorted-desktop");

  await send("Page.navigate", { url: "http://127.0.0.1:8765/?screen=scouting" }, sessionId);
  let scouting = null;
  for (let i = 0; i < 20; i++) {
    await wait(400);
    scouting = await evalJson("JSON.stringify((function(){var b=document.querySelector('[data-lg=\"ogffl\"]'); if(b) b.click(); return {asOf:(document.getElementById('data-as-of')||{}).textContent||'', stale:(document.getElementById('data-stale')||{}).textContent||'', unknown:Array.from(document.querySelectorAll('#scout-panel td')).some(function(td){return /^unknown$/i.test(td.textContent.trim());}), healthy:Array.from(document.querySelectorAll('#scout-panel td')).some(function(td){return /^healthy$/i.test(td.textContent.trim());})};})())");
    if (scouting && /Data as of/.test(scouting.asOf || "") && scouting.unknown) break;
  }
  status.steps.scouting = scouting;
  const scoutWarned = /out of date/i.test((scouting && scouting.stale) || "");
  if (!scouting || !/Data as of/.test(scouting.asOf || "")) throw new Error("scouting has no data-as-of label");
  if (snapStale && !scoutWarned) throw new Error("scouting stale snapshot did not warn");
  if (!snapStale && scoutWarned) throw new Error("scouting fresh snapshot warned that it was old");
  if (snapStale && (!scouting.unknown || scouting.healthy)) throw new Error("league roster status was not unknown");
  await shot("scouting-roster-desktop");
  await metrics(390, 844);
  await shot("scouting-roster-iphone");

  let live = { ok: false };
  try {
    const res = await fetch("https://jtucker94.github.io/afa-franchise-builder/");
    const text = await res.text();
    live = { ok: res.ok, version: (text.match(/0\.1\.\d+/) || [])[0] || null };
  } catch (e) {
    live = { ok: false, error: String(e.message || e) };
  }
  status.steps.liveSite = live;
  status.ok = status.consoleErrors.length === 0;
  if (!status.ok) throw new Error("console errors: " + status.consoleErrors.join(" | "));
  console.log("PASS systems check");
  finish(0);
} catch (err) {
  status.ok = false;
  status.error = String(err && err.message || err);
  console.error("FAIL " + status.error);
  try { await shot("systems-check-failure"); } catch (e) {}
  finish(1);
}
