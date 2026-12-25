/* AFA Franchise Builder service worker — versioned caches */
const SW_VERSION = "v059";
const SHELL_CACHE = `afa-shell-${SW_VERSION}`;
const DATA_CACHE = `afa-data-${SW_VERSION}`;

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
  "./css/style.css?v=059",
  "./css/mobile.css?v=059",
  "./css/hub-menu.css?v=059",
  "./css/broadcast.css?v=059",
  "./stadiums/stadium.css?v=059",
  "./dynasty/dynasty.css?v=059",
  "./gameday/gameday.css?v=059",
  "./careers/careers.css?v=059",
  "./careers/players-tab.css?v=059",
  "./js/mobile.js?v=059",
  "./js/players-nfl.js?v=059",
  "./js/prospects-college.js?v=059",
  "./js/data.js?v=059",
  "./js/sleeper-2026.js?v=059",
  "./js/sleeper-leagues.js?v=059",
  "./js/madden-nfl27-lists.js?v=059",
  "./js/madden-nfl27-ea.js?v=059",
  "./js/rating-sources.js?v=059",
  "./js/scout.js?v=059",
  "./js/grading.js?v=059",
  "./js/stats-2025.js?v=059",
  "./js/systems-data-bundle.js?v=059",
  "./js/systems-market.js?v=059",
  "./js/systems-rookie-scale.js?v=059",
  "./js/systems-injuries.js?v=059",
  "./stadiums/stadium-data.js?v=059",
  "./stadiums/stadiums.js?v=059",
  "./stadiums/stadium-ui.js?v=059",
  "./dynasty/coaches.js?v=059",
  "./dynasty/dynasty.js?v=059",
  "./gameday/engine.js?v=059",
  "./gameday/replay.js?v=059",
  "./gameday/gameday-ui.js?v=059",
  "./careers/careers-data.js?v=059",
  "./careers/careers-ui.js?v=059",
  "./careers/players-tab.js?v=059",
  "./js/bridge-v024.js?v=059",
  "./js/bridge-v025.js?v=059",
  "./js/draft-engine.js?v=059",
  "./js/refresh-clock.js?v=059",
  "./js/news-feed.js?v=059",
  "./js/real-status.js?v=059",
  "./js/league-scout.js?v=059",
  "./js/team-logos.js?v=059",
  "./js/news-ticker.js?v=059",
  "./js/workspace-data.js?v=059",
  "./js/workspace-ui.js?v=059",
  "./js/franchise-mode.js?v=059",
  "./js/sideline.js?v=059",
  "./js/team-cultures.js?v=059",
  "./js/brand.js?v=059",
  "./js/team-theme.js?v=059",
  "./js/sortable-tables.js?v=059",
  "./js/player-attrs.js?v=059",
  "./js/trade-desk.js?v=059",
  "./js/hub-menu.js?v=059",
  "./js/app.js?v=059"
];

const ON_DEMAND_HINTS = [
  "profiles-data.js",
  "sleeper-nfl-players.json",
  "espn-active-roster.json",
  "afa-nfl-free-agents.json",
  "afa-college-prospects.json",
  "league-settings.json",
  "news-cache.json",
  "nfl-availability.json",
  "refresh-status.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      // Precache shell; skip failures so install still succeeds
      await Promise.all(
        SHELL_URLS.map((url) =>
          cache.add(url).catch(() => cache.add(url.split("?")[0]).catch(() => null))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith("afa-") && k !== SHELL_CACHE && k !== DATA_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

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

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;
  if (!isSameOrigin(url)) return; // let Google Fonts etc. go to network

  if (isOnDemand(url)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        } catch (err) {
          return hit || Response.error();
        }
      })
    );
    return;
  }

  // App shell: stale-while-revalidate-ish — cache first, refresh in background
  event.respondWith(
    caches.match(req).then(async (cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
