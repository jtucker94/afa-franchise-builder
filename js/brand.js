/* Display name in one place. The name is provisional: change NAME here (and the matching
 * static fallbacks in index.html <title>/meta and manifest.json, which browsers read
 * before any script runs). Never tied to the save key afa-gm-franchise-builder-v029. */
(function (W) {
  var BRAND = { NAME: "Gridlock AFA", LEAGUE: "Alliance Football Association" };
  W.AFA_BRAND = BRAND;
  function apply() {
    document.querySelectorAll("[data-brand]").forEach(function (el) { el.textContent = BRAND.NAME; });
    document.querySelectorAll("[data-brand-alt]").forEach(function (el) { el.setAttribute("alt", BRAND.NAME); });
    document.title = BRAND.NAME + " — " + BRAND.LEAGUE;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
})(window);
