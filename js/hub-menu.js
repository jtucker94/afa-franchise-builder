/* v0.1.47 single menu bar. Every top-level tab opens a see-through panel attached
 * to <body> (so the bar never clips it), opens on hover with a mouse and on tap
 * with touch, closes on outside tap, Escape, or a pick, and never covers the page
 * with a backdrop, so the game underneath keeps scrolling.
 * To add a sub-tab, add a [tab, label] pair to MENUS below and a hidden data-tab
 * button in index.html if the tab is new. Action rows use act:save / act:sim / act:reset.
 */
(function (W) {
  "use strict";
  var MENUS = {
    home: [["home", "Home"], ["act:sim", "Simulate"], ["act:save", "Save"], ["act:reset", "Reset save"]],
    team: [["culture", "Overview"], ["club", "Team page"], ["branding", "Branding"], ["develop", "Development"], ["morale", "Locker room"], ["contracts", "Contracts"], ["injuries", "Injuries"], ["roles", "Roles"], ["stadium", "Stadium"], ["dynasty", "Dynasty"]],
    schedule: [["slate", "Schedule"], ["gameday", "Game Day"]],
    league: [["standings", "Standings"], ["leaders", "Leaders"], ["history", "History"], ["playoffs", "Playoffs"], ["draftboard", "Draft board"], ["offseason", "Offseason"], ["players", "Players"], ["signings", "Free Agency"], ["college", "College Scouting"], ["guide", "Guide"]],
    roster: [["roster", "Roster"], ["lineup", "Depth Chart"], ["trades", "Trade"]]
  };
  // Pages reached from a top tab's page through its section buttons.
  var SECTIONS = {
    team: { top: "culture", items: [["culture", "Overview"], ["club", "Team page"], ["branding", "Branding"], ["develop", "Development"], ["morale", "Locker room"], ["contracts", "Contracts"], ["injuries", "Injuries"], ["roles", "Roles"], ["stadium", "Stadium"], ["dynasty", "Dynasty"]] },
    schedule: { top: "slate", items: [["slate", "Schedule"], ["gameday", "Game Day"]] },
    league: { top: "standings", items: [["standings", "Standings"], ["leaders", "Leaders"], ["history", "History"], ["playoffs", "Playoffs"], ["draftboard", "Draft board"], ["offseason", "Offseason"], ["players", "Players"], ["signings", "Free Agency"], ["college", "College Scouting"], ["guide", "Guide"]] }
  };
  var TAB_ALIAS = { sim: "gameday", gameplan: "gameday" };
  function primaryOf(tab) { return TAB_ALIAS[tab] || tab; }
  function sectionOf(tab) {
    for (var k in SECTIONS) if (SECTIONS[k].items.some(function (it) { return it[0] === tab; })) return k;
    return null;
  }
  function menuOf(tab) {
    for (var k in MENUS) if ((MENUS[k] || []).some(function (it) { return it[0] === tab; })) return k;
    return null;
  }
  function sectionBar(tab) {
    var key = sectionOf(tab);
    if (!key) return "";
    return '<nav class="sec-links" aria-label="Section" data-section="' + key + '">' + SECTIONS[key].items.map(function (it) {
      return '<button type="button" class="hm-sub' + (it[0] === tab ? " on" : "") + '" data-go="' + it[0] + '">' + it[1] + "</button>";
    }).join("") + "</nav>";
  }
  var panel = null, openKey = null, anchor = null, closeTimer = null, openTimer = null, lastPointer = "mouse";

  function nav() { return document.getElementById("hub-nav"); }
  function tabButton(tab) { var n = nav(); return n && n.querySelector('[data-tab="' + tab + '"]'); }
  function runAction(act) {
    var id = act === "save" ? "btn-save-hub" : act === "sim" ? "btn-sim-now" : act === "reset" ? "btn-hub-reset" : null;
    var b = id && document.getElementById(id);
    if (b) b.click();
  }
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement("div");
    panel.className = "hm-panel";
    panel.setAttribute("role", "menu");
    panel.hidden = true;
    document.body.appendChild(panel);
    panel.addEventListener("pointerenter", function () { clearTimeout(closeTimer); });
    panel.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") scheduleClose(); });
    panel.addEventListener("wheel", function (e) {
      var sc = document.getElementById("hub-body");
      if (sc) { sc.scrollBy(0, e.deltaY); e.preventDefault(); }
    }, { passive: false });
    panel.addEventListener("click", function (e) {
      var actBtn = e.target.closest("[data-act]");
      if (actBtn) {
        var act = actBtn.getAttribute("data-act");
        close();
        runAction(act);
        return;
      }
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
    if (!vertical && top + ph > innerHeight - 6 && r.top - ph - 6 > 6) top = r.top - ph - 6;
    left = Math.max(6, Math.min(left, innerWidth - pw - 6));
    top = Math.max(6, Math.min(top, innerHeight - ph - 6));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }
  function itemVisible(it) {
    if (String(it[0]).indexOf("act:") === 0) return true;
    return !!tabButton(it[0]);
  }
  function open(key, btn) {
    clearTimeout(closeTimer);
    var items = MENUS[key];
    if (!items) return;
    ensurePanel();
    if (openKey === key && !panel.hidden) { place(); return; }
    var cur = W.FB && W.FB.getUi ? W.FB.getUi().hubTab : null;
    panel.innerHTML = items.filter(itemVisible).map(function (it) {
      var id = it[0];
      if (String(id).indexOf("act:") === 0) {
        return '<button type="button" role="menuitem" class="hm-sub" data-act="' + id.slice(4) + '">' + it[1] + "</button>";
      }
      return '<button type="button" role="menuitem" class="hm-sub' + (cur === id ? " on" : "") + '" data-go="' + id + '">' + it[1] + "</button>";
    }).join("");
    document.querySelectorAll("#hub-nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", b === btn ? "true" : "false"); });
    openKey = key; anchor = btn;
    panel.hidden = false;
    place();
  }
  function close(restoreFocus) {
    var returnFocusTo = anchor;
    clearTimeout(closeTimer);
    clearTimeout(openTimer);
    if (panel) panel.hidden = true;
    document.querySelectorAll("#hub-nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    openKey = null; anchor = null;
    if (restoreFocus && returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
  }
  function scheduleClose() { clearTimeout(openTimer); clearTimeout(closeTimer); closeTimer = setTimeout(close, 450); }

  function sync(tab) {
    tab = primaryOf(tab); /* legacy sim/gameplan tabs highlight Game Day only */
    var sec = sectionOf(tab);
    var menu = menuOf(tab);
    document.querySelectorAll("#hub-nav .hm-top").forEach(function (b) {
      var key = b.getAttribute("data-menu");
      var inMenu = key && (MENUS[key] || []).some(function (it) { return it[0] === tab; });
      var inSec = sec && b.getAttribute("data-section") === sec;
      var homeish = key === "home" && tab === "home";
      b.classList.toggle("on", !!(inMenu || inSec || homeish || b.getAttribute("data-tab") === tab || (menu && key === menu)));
    });
    ensureSections(tab);
  }
  function ensureSections(tab) {
    tab = primaryOf(tab);
    var body = document.getElementById("hub-body");
    if (body) {
      var section = sectionOf(tab);
      var existing = body.querySelector(":scope > .sec-links");
      if (!section) {
        if (existing) existing.remove();
      } else if (!existing || existing.getAttribute("data-section") !== section) {
        if (existing) existing.remove();
        var html = sectionBar(tab);
        if (html) body.insertAdjacentHTML("afterbegin", html);
      } else {
        existing.querySelectorAll("[data-go]").forEach(function (b) {
          b.classList.toggle("on", b.getAttribute("data-go") === tab);
        });
      }
    }
    if (panel && !panel.hidden) {
      panel.querySelectorAll("[data-go]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-go") === tab); });
    }
  }

  function bind() {
    var n = nav();
    if (!n || n.__hmBound) return;
    n.__hmBound = true;
    var hb = document.getElementById("hub-body");
    if (hb) hb.addEventListener("click", function (e) {
      var b = e.target.closest(".sec-links [data-go]");
      if (!b) return;
      var t = tabButton(b.getAttribute("data-go"));
      if (t) t.click();
    });
    if (hb && W.MutationObserver) {
      new MutationObserver(function () {
        var tab = W.FB && W.FB.getUi ? W.FB.getUi().hubTab : null;
        if (tab) ensureSections(tab);
      }).observe(hb, { childList: true });
    }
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
    var downAt = null;
    document.addEventListener("pointerdown", function (e) {
      downAt = null;
      if (!panel || panel.hidden) return;
      if (panel.contains(e.target) || (anchor && anchor.contains(e.target))) return;
      if (e.pointerType === "mouse") { close(); return; }
      downAt = { x: e.clientX, y: e.clientY };
    }, true);
    document.addEventListener("pointerup", function (e) {
      if (!downAt || !panel || panel.hidden) { downAt = null; return; }
      var moved = Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y);
      downAt = null;
      if (moved < 12) close();
    }, true);
    document.addEventListener("pointercancel", function () { downAt = null; }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel && !panel.hidden) { e.preventDefault(); close(true); } });
    W.addEventListener("scroll", place, { passive: true, capture: true });
    W.addEventListener("resize", place);
  }

  W.AFAHubMenu = { MENUS: MENUS, SECTIONS: SECTIONS, open: open, close: close, sync: sync, bind: bind, isOpen: function () { return !!(panel && !panel.hidden); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})(window);
