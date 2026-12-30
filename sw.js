/* AFA Franchise Builder service worker.
 * Versioned files are cache-first with no background revalidation.
 * Unchanged files stay cached across releases when their content hash matches.
 * Repo size is not phone download size. Precache is the first-install cost.
 */
// Bump this on each shell release so browsers detect the worker change and recheck asset hashes.
const SW_VERSION = "v076";
const SHELL_CACHE = "afa-shell";
const DATA_CACHE = "afa-data";
const META_CACHE = "afa-meta";
const HASH_URL = "./asset-hashes.json";

const SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png",
  "./assets/gridlock-afa-mark.svg",
  "./assets/gridlock-afa-logo.svg",
  "./assets/usa-map.svg?v=076",
  "./css/style.css?v=076",
  "./css/mobile.css?v=076",
  "./css/hub-menu.css?v=076",
  "./css/broadcast.css?v=076",
  "./stadiums/stadium.css?v=076",
  "./dynasty/dynasty.css?v=076",
  "./gameday/gameday.css?v=076",
  "./css/live-game.css?v=076",
  "./css/premium-ui.css?v=076",
  "./css/team-branding.css?v=076",
  "./js/mobile.js?v=076",
  "./js/players-nfl.js?v=076",
  "./js/prospects-college.js?v=076",
  "./js/data.js?v=076",
  "./js/sleeper-2026.js?v=076",
  "./js/sleeper-leagues.js?v=076",
  "./js/madden-nfl27-lists.js?v=076",
  "./js/madden-nfl27-ea.js?v=076",
  "./js/rating-sources.js?v=076",
  "./js/scout.js?v=076",
  "./js/grading.js?v=076",
  "./js/systems-data-bundle.js?v=076",
  "./js/systems-market.js?v=076",
  "./js/systems-rookie-scale.js?v=076",
  "./js/systems-injuries.js?v=076",
  "./stadiums/stadium-data.js?v=076",
  "./stadiums/stadiums.js?v=076",
  "./stadiums/stadium-ui.js?v=076",
  "./dynasty/coaches.js?v=076",
  "./dynasty/dynasty.js?v=076",
  "./gameday/engine.js?v=076",
  "./gameday/playbook.js?v=076",
  "./gameday/replay.js?v=076",
  "./gameday/gameday-ui.js?v=076",
  "./js/live-game.js?v=076",
  "./js/bridge-v024.js?v=076",
  "./js/bridge-v025.js?v=076",
  "./js/draft-engine.js?v=076",
  "./js/refresh-clock.js?v=076",
  "./js/news-feed.js?v=076",
  "./js/real-status.js?v=076",
  "./js/team-logos.js?v=076",
  "./js/news-ticker.js?v=076",
  "./js/franchise-mode.js?v=076",
  "./js/sideline.js?v=076",
  "./js/team-cultures.js?v=076",
  "./js/brand.js?v=076",
  "./js/offseason-stages.js?v=076",
  "./js/team-cities.js?v=076",
  "./js/feedback.js?v=076",
  "./js/team-theme.js?v=076",
  "./js/sortable-tables.js?v=076",
  "./js/player-attrs.js?v=076",
  "./js/trade-desk.js?v=076",
  "./js/hub-menu.js?v=076",
  "./js/lazy-load.js?v=076",
  "./js/season-integrity.js?v=076",
  "./js/league-settings.js?v=076",
  "./js/phase5-depth.js?v=076",
  "./js/app.js?v=076"
];

const ON_DEMAND_HINTS = [
  "profiles-data.js",
  "careers-data.js",
  "careers-ui.js",
  "players-tab.js",
  "stats-2025.js",
  "workspace-data.js",
  "workspace-ui.js",
  "league-scout.js",
  "sleeper-nfl-players.json",
  "espn-active-roster.json",
  "afa-nfl-free-agents.json",
  "afa-college-prospects.json",
  "league-settings.json",
  "news-cache.json",
  "nfl-availability.json",
  "refresh-status.json"
];

const DATA_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DATA_MAX_ENTRIES = 24;

function pathKey(url) {
  const u = new URL(url, self.location.href);
  return u.origin + u.pathname;
}

function isOnDemand(url) {
  return ON_DEMAND_HINTS.some((h) => url.includes(h));
}

function isSameOrigin(url) {
  try {
    return new URL(url).origin === self.location.origin;
  } catch (_) {
    return false;
  }
}

function isDocument(req) {
  return req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
}

async function readMeta() {
  const cache = await caches.open(META_CACHE);
  const hit = await cache.match("hashes");
  if (!hit) return {};
  try { return await hit.json(); } catch (e) { return {}; }
}

async function writeMeta(map) {
  const cache = await caches.open(META_CACHE);
  await cache.put("hashes", new Response(JSON.stringify(map), { headers: { "content-type": "application/json" } }));
}

async function trimDataCache() {
  const cache = await caches.open(DATA_CACHE);
  const keys = await cache.keys();
  const now = Date.now();
  const kept = [];
  for (const req of keys) {
    const res = await cache.match(req);
    const stamped = res && Number(res.headers.get("x-afa-cached-at") || 0);
    if (stamped && now - stamped > DATA_TTL_MS) await cache.delete(req);
    else kept.push(req);
  }
  if (kept.length > DATA_MAX_ENTRIES) {
    const extra = kept.slice(0, kept.length - DATA_MAX_ENTRIES);
    for (const req of extra) await cache.delete(req);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    let hashes = {};
    try {
      const res = await fetch(HASH_URL, { cache: "no-cache" });
      if (res && res.ok) hashes = await res.json();
    } catch (e) { hashes = {}; }
    const prev = await readMeta();
    await Promise.all(SHELL_URLS.map(async (url) => {
      const key = pathKey(url);
      const nextHash = hashes[url.replace(/^\.\//, "").split("?")[0]] || hashes[url] || "";
      const cached = await cache.match(key);
      if (cached && nextHash && prev[key] === nextHash) return;
      try {
        const res = await fetch(url);
        if (res && res.ok) {
          await cache.put(key, res.clone());
          if (nextHash) prev[key] = nextHash;
        }
      } catch (e) {
        if (!cached) {
          try {
            const bare = await fetch(url.split("?")[0]);
            if (bare && bare.ok) await cache.put(key, bare.clone());
          } catch (e2) {}
        }
      }
    }));
    await writeMeta(prev);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("afa-") && k !== SHELL_CACHE && k !== DATA_CACHE && k !== META_CACHE).map((k) => caches.delete(k)));
    await trimDataCache();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;
  if (!isSameOrigin(url)) return;

  if (isOnDemand(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      const key = pathKey(url);
      const hit = await cache.match(key);
      if (hit) {
        const stamped = Number(hit.headers.get("x-afa-cached-at") || 0);
        if (!stamped || Date.now() - stamped < DATA_TTL_MS) return hit;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const headers = new Headers(res.headers);
          headers.set("x-afa-cached-at", String(Date.now()));
          const stored = new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers });
          await cache.put(key, stored);
          await trimDataCache();
        }
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    })());
    return;
  }

  if (isDocument(req) || url.includes("manifest.json") || url.includes("asset-hashes.json")) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put(pathKey(url), res.clone());
        }
        return res;
      } catch (e) {
        const cached = await caches.match(pathKey(url));
        return cached || Response.error();
      }
    })());
    return;
  }

  // Immutable versioned assets: cache first, no background revalidation.
  event.respondWith((async () => {
    const key = pathKey(url);
    const cached = await caches.open(SHELL_CACHE).then((c) => c.match(key));
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const cache = await caches.open(SHELL_CACHE);
        await cache.put(key, res.clone());
      }
      return res;
    } catch (e) {
      return cached || Response.error();
    }
  })());
});
