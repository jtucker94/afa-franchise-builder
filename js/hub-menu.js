/* v0.1.45 single menu bar. One row of top-level tabs; tabs with sub-buttons open a
 * see-through panel that is attached to <body> (so the bar never clips it), opens on
 * hover with a mouse and on tap with touch, closes on outside tap, Escape, or a pick,
 * and never covers the page with a backdrop, so the game underneath keeps scrolling.
 * To add a sub-tab, add a [tab, label] pair to MENUS below and a hidden data-tab
 * button in index.html if the tab is new.
 */
(function (W) {
  "use strict";
  var MENUS = {
    team: [["culture", "Team Overview"], ["stadium", "Stadium"], ["dynasty", "Dynasty"]],
    schedule: [["slate", "Schedule"], ["gameday", "Game Day"]],
    league: [["standings", "Standings"], ["players", "Players"], ["signings", "Free Agency"], ["college", "College Scouting"]],
    roster: [["roster", "Roster"], ["lineup", "Depth Chart"], ["trades", "Trade"]]
  };
  var panel = null, openKey = null, anchor = null, closeTimer = null, openTimer = null, lastPointer = "mouse";

  function nav() { return document.getElementById("hub-nav"); }
  function tabButton(tab) { var n = nav(); return n && n.querySelector('[data-tab="' + tab + '"]'); }
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement("div");
    panel.className = "hm-panel";
    panel.setAttribute("role", "menu");
    panel.hidden = true;
    document.body.appendChild(panel);
    panel.addEventListener("pointerenter", function () { clearTimeout(closeTimer); });
    panel.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") scheduleClose(); });
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("[data-go]");
      if (!b) return;
      var tab = b.getAttribute("data-go");
      close();
      var t = tabButton(tab);
      if (t) t.click();
    });
    return panel;
  }
  function place() {
    if (!panel || !anchor || panel.hidden) return;
    var r = anchor.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || (!r.width && !r.height)) { close(); return; }
    var n = nav();
    var vertical = n && getComputedStyle(n).flexDirection === "column";
    var pw = panel.offsetWidth || 200, ph = panel.offsetHeight || 100;
    var left = vertical ? r.right + 6 : r.left;
    var top = vertical ? r.top : r.bottom + 6;
    left = Math.max(6, Math.min(left, innerWidth - pw - 6));
    top = Math.max(6, Math.min(top, innerHeight - ph - 6));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }
  function open(key, btn) {
    clearTimeout(closeTimer);
    var items = MENUS[key];
    if (!items) return;
    ensurePanel();
    if (openKey === key && !panel.hidden) { place(); return; }
    var cur = W.FB && W.FB.getUi ? W.FB.getUi().hubTab : null;
    panel.innerHTML = items.filter(function (it) { return tabButton(it[0]); }).map(function (it) {
      return '<button type="button" role="menuitem" class="hm-sub' + (cur === it[0] ? " on" : "") + '" data-go="' + it[0] + '">' + it[1] + "</button>";
    }).join("");
    document.querySelectorAll("#hub-nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", b === btn ? "true" : "false"); });
    openKey = key; anchor = btn;
    panel.hidden = false;
    place();
  }
  function close() {
    clearTimeout(closeTimer);
    clearTimeout(openTimer);
    if (panel) panel.hidden = true;
    document.querySelectorAll("#hub-nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    openKey = null; anchor = null;
  }
  function scheduleClose() { clearTimeout(openTimer); clearTimeout(closeTimer); closeTimer = setTimeout(close, 450); }

  function sync(tab) {
    document.querySelectorAll("#hub-nav [data-menu]").forEach(function (b) {
      var key = b.getAttribute("data-menu");
      var inMenu = (MENUS[key] || []).some(function (it) { return it[0] === tab; });
      b.classList.toggle("on", inMenu || b.getAttribute("data-tab") === tab);
    });
    if (panel && !panel.hidden) {
      panel.querySelectorAll("[data-go]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-go") === tab); });
    }
  }

  function bind() {
    var n = nav();
    if (!n || n.__hmBound) return;
    n.__hmBound = true;
    n.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType || "mouse"; }, true);
    n.addEventListener("pointerover", function (e) {
      if (e.pointerType !== "mouse") return;
      var b = e.target.closest("[data-menu]");
      if (!b) return;
      clearTimeout(openTimer);
      if (openKey) { open(b.getAttribute("data-menu"), b); return; }
      openTimer = setTimeout(function () { open(b.getAttribute("data-menu"), b); }, 160);
    });
    n.addEventListener("pointerout", function (e) {
      if (e.pointerType !== "mouse") return;
      var b = e.target.closest("[data-menu]");
      if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) scheduleClose();
    });
    // Touch / pen: the first tap on a tab with sub-buttons opens its panel (the panel
    // lists the tab itself first); a second tap on the same tab goes straight there.
    n.addEventListener("click", function (e) {
      var b = e.target.closest("[data-menu]");
      if (!b) { close(); return; }
      if (lastPointer === "mouse") { close(); return; }
      var key = b.getAttribute("data-menu");
      if (openKey === key) { close(); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      open(key, b);
    }, true);
    n.addEventListener("keydown", function (e) {
      var b = e.target.closest("[data-menu]");
      if (b && (e.key === "ArrowDown")) { e.preventDefault(); open(b.getAttribute("data-menu"), b); var f = panel && panel.querySelector("button"); if (f) f.focus(); }
    });
    n.addEventListener("scroll", place, { passive: true });
    document.addEventListener("pointerdown", function (e) {
      if (!panel || panel.hidden) return;
      if (panel.contains(e.target) || (anchor && anchor.contains(e.target))) return;
      close();
    }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel && !panel.hidden) { close(); if (anchor) anchor.focus(); } });
    W.addEventListener("scroll", place, { passive: true, capture: true });
    W.addEventListener("resize", place);
  }

  W.AFAHubMenu = { MENUS: MENUS, open: open, close: close, sync: sync, bind: bind, isOpen: function () { return !!(panel && !panel.hidden); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})(window);
