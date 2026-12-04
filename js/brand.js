/* Display name in one place. The name is provisional: change NAME here (and the matching
 * static fallbacks in index.html <title>/meta and manifest.json, which browsers read
 * before any script runs). Never tied to the save key afa-gm-franchise-builder-v029. */
(function (W) {
  // VERSION is the one version source: the splash shows it and saves are stamped with it.
  var BRAND = { NAME: "Gridlock AFA", LEAGUE: "Alliance Football Association", VERSION: "0.1.45" };
  W.AFA_BRAND = BRAND;
  function apply() {
    document.querySelectorAll("[data-brand]").forEach(function (el) { el.textContent = BRAND.NAME; });
    document.querySelectorAll("[data-brand-alt]").forEach(function (el) { el.setAttribute("alt", BRAND.NAME); });
    document.querySelectorAll("[data-app-version]").forEach(function (el) { el.textContent = "v" + BRAND.VERSION; });
    document.title = BRAND.NAME + " — " + BRAND.LEAGUE;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
})(window);
