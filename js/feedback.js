/* Mute toggle and reduced-motion helpers. Settings stay off the save key. */
(function (W) {
  var KEY = "afa-gm-franchise-builder-settings";
  var ctx = null;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function write(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {}
  }
  function muted() { return !!read().muted; }
  function reduced() {
    return !!(W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function apply() {
    if (!W.document || !W.document.body) return;
    W.document.body.classList.toggle("afa-muted", muted());
    W.document.body.classList.toggle("afa-reduce-motion", reduced());
    W.document.querySelectorAll("[data-mute-toggle]").forEach(function (btn) {
      btn.textContent = muted() ? "Unmute" : "Mute";
      btn.setAttribute("aria-pressed", muted() ? "true" : "false");
    });
  }
  function setMuted(on) {
    var next = read();
    next.muted = !!on;
    write(next);
    apply();
  }
  function tone(freq, dur) {
    if (muted() || reduced()) return;
    try {
      var AC = W.AudioContext || W.webkitAudioContext;
      if (!AC) return;
      if (!ctx) ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.frequency.value = freq || 520;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (dur || 0.08));
    } catch (e) {}
  }
  function bind() {
    apply();
    W.document.querySelectorAll("[data-mute-toggle]").forEach(function (btn) {
      if (btn.__muteBound) return;
      btn.__muteBound = true;
      btn.addEventListener("click", function () { setMuted(!muted()); tone(440, 0.06); });
    });
    if (W.matchMedia) {
      try { W.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", apply); } catch (e) {}
    }
  }

  W.AFAFeedback = { muted: muted, reduced: reduced, setMuted: setMuted, tone: tone, apply: apply, bind: bind };
  if (W.document) {
    if (W.document.readyState === "loading") W.document.addEventListener("DOMContentLoaded", bind);
    else bind();
  }
})(typeof window !== "undefined" ? window : globalThis);
