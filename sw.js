/* AFA Franchise Builder service worker — versioned caches */
const SW_VERSION = "v060";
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
  "./css/style.css?v=060",
  "./css/mobile.css?v=060",
  "./css/hub-menu.css?v=060",
  "./css/broadcast.css?v=060",
  "./stadiums/stadium.css?v=060",
  "./dynasty/dynasty.css?v=060",
  "./gameday/gameday.css?v=060",
  "./careers/careers.css?v=060",
  "./careers/players-tab.css?v=060",
  "./js/mobile.js?v=060",
  "./js/players-nfl.js?v=060",
  "./js/prospects-college.js?v=060",
  "./js/data.js?v=060",
  "./js/sleeper-2026.js?v=060",
  "./js/sleeper-leagues.js?v=060",
  "./js/madden-nfl27-lists.js?v=060",
  "./js/madden-nfl27-ea.js?v=060",
  "./js/rating-sources.js?v=060",
  "./js/scout.js?v=060",
  "./js/grading.js?v=060",
  "./js/stats-2025.js?v=060",
  "./js/systems-data-bundle.js?v=060",
  "./js/systems-market.js?v=060",
  "./js/systems-rookie-scale.js?v=060",
  "./js/systems-injuries.js?v=060",
  "./stadiums/stadium-data.js?v=060",
  "./stadiums/stadiums.js?v=060",
  "./stadiums/stadium-ui.js?v=060",
  "./dynasty/coaches.js?v=060",
  "./dynasty/dynasty.js?v=060",
  "./gameday/engine.js?v=060",
  "./gameday/replay.js?v=060",
  "./gameday/gameday-ui.js?v=060",
  "./careers/careers-data.js?v=060",
  "./careers/careers-ui.js?v=060",
  "./careers/players-tab.js?v=060",
  "./js/bridge-v024.js?v=060",
  "./js/bridge-v025.js?v=060",
  "./js/draft-engine.js?v=060",
  "./js/refresh-clock.js?v=060",
  "./js/news-feed.js?v=060",
  "./js/real-status.js?v=060",
  "./js/league-scout.js?v=060",
  "./js/team-logos.js?v=060",
  "./js/news-ticker.js?v=060",
  "./js/workspace-data.js?v=060",
  "./js/workspace-ui.js?v=060",
  "./js/franchise-mode.js?v=060",
  "./js/sideline.js?v=060",
  "./js/team-cultures.js?v=060",
  "./js/brand.js?v=060",
  "./js/team-theme.js?v=060",
  "./js/sortable-tables.js?v=060",
  "./js/player-attrs.js?v=060",
  "./js/trade-desk.js?v=060",
  "./js/hub-menu.js?v=060",
  "./js/app.js?v=060"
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
