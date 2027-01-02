/* v0.1.64 ONE nav config + ONE router. NAV below is the only source of tabs/pages.
 * AFA.nav.go(pageId) is the one way to change pages: every button, card, alert and
 * the legacy sim/gameplan aliases go through it. go() closes panels, routes (app
 * renders via window.AFANavigate), scrolls to top and pushes browser history so
 * the phone back swipe and browser back work. Kept for old saves: MENUS/SECTIONS
 * are derived views of NAV, TAB_ALIAS keeps sim/gameplan routing to Game Day, and
 * the save key afa-gm-franchise-builder-v029 is untouched. */
(function (W) {
  "use strict";

  /* ===== THE nav config ===== */
  var NAV = [
    { id: "home", label: "Home", icon: "\u{1F3E0}", pages: [["home", "Home"]] },
    { id: "roster", label: "Roster", icon: "\u{1F465}", pages: [["roster", "Roster"], ["lineup", "Depth Chart"], ["injuries", "Injuries"], ["contracts", "Contracts"], ["trades", "Trade"]] },
    { id: "season", label: "Season", icon: "\u{1F4C5}", pages: [["slate", "Schedule"], ["gameday", "Game Day"], ["standings", "Standings"], ["playoffs", "Playoffs"], ["leaders", "Leaders"]] },
    { id: "frontoffice", label: "Front Office", icon: "\u{1F4BC}", pages: [["signings", "Free Agency"], ["draftboard", "Draft board"], ["college", "College Scouting"], ["offseason", "Offseason"], ["players", "Players"]] },
    { id: "team", label: "Team", icon: "\u{1F3DF}", pages: [["club", "Team page"], ["culture", "Overview"], ["develop", "Development"], ["morale", "Locker room"], ["roles", "Roles"], ["stadium", "Stadium"], ["branding", "Branding"], ["dynasty", "Dynasty"], ["history", "History"]] }
  ];
  var SETTINGS_PAGES = [["guide", "Guide"]];

  /* Legacy aliases: old ids route to the same screen; sim/gameplan -> Game Day. */
  var TAB_ALIAS = { sim: "gameday", gameplan: "gameday" };

  /* Derived legacy views (backwards compatible; MENUS keeps literal pairs). */
  var MENUS = {
    home: [["home", "Home"], ["act:sim", "Simulate"], ["act:save", "Save"], ["act:reset", "Reset save"]],
    roster: [["roster", "Roster"], ["lineup", "Depth Chart"], ["injuries", "Injuries"], ["contracts", "Contracts"], ["trades", "Trade"]],
    season: [["slate", "Schedule"], ["gameday", "Game Day"], ["standings", "Standings"], ["playoffs", "Playoffs"], ["leaders", "Leaders"]],
    frontoffice: [["signings", "Free Agency"], ["draftboard", "Draft board"], ["college", "College Scouting"], ["offseason", "Offseason"], ["players", "Players"]],
    team: [["club", "Team page"], ["culture", "Overview"], ["develop", "Development"], ["morale", "Locker room"], ["roles", "Roles"], ["stadium", "Stadium"], ["branding", "Branding"], ["dynasty", "Dynasty"], ["history", "History"]]
  };
  var SECTIONS = {};
  NAV.forEach(function (g) { SECTIONS[g.id] = { top: g.pages[0][0], items: g.pages.map(function (p) { return [p[0], p[1]]; }) }; });

  function primaryOf(tab) { return TAB_ALIAS[tab] || tab; }
  function allPages() {
    var out = [];
    NAV.forEach(function (g) { g.pages.forEach(function (p) { out.push(p); }); });
    return out.concat(SETTINGS_PAGES);
  }
  function groupOf(page) {
    page = primaryOf(page);
    for (var i = 0; i < NAV.length; i++) {
      for (var j = 0; j < NAV[i].pages.length; j++) if (NAV[i].pages[j][0] === page) return NAV[i];
    }
    return null;
  }
  function labelOf(page) {
    page = primaryOf(page);
    var all = allPages();
    for (var i = 0; i < all.length; i++) if (all[i][0] === page) return all[i][1];
    return page;
  }
  function sectionBar(tab) {
    var grp = groupOf(tab);
    var key = grp ? grp.id : "settings";
    var items = grp ? grp.pages : SETTINGS_PAGES;
    return '<nav class="nav-pills sec-links" id="nav-pills" aria-label="Section" data-section="' + key + '">' + items.map(function (it) {
      return '<button type="button" class="nav-pill' + (it[0] === tab ? " on" : "") + '" data-go="' + it[0] + '">' + it[1] + "</button>";
    }).join("") + "</nav>";
  }

  /* ===== Router state ===== */
  var current = null, stack = [], lastPage = {};

  function routeInApp(page) { if (typeof W.AFANavigate === "function") W.AFANavigate(page); }
  function scrollToTop() {
    try { W.scrollTo(0, 0); } catch (e) {}
    var hub = document.getElementById("screen-hub");
    if (hub) hub.scrollTop = 0;
    var body = document.getElementById("hub-body");
    if (body) body.scrollTop = 0;
  }

  /* The ONE way to change pages. */
  function go(page, opts) {
    opts = opts || {};
    page = primaryOf(page);
    if (!allPages().some(function (p) { return p[0] === page; })) return false;
    if (current && current !== page && !opts.fromHistory) {
      stack.push(current);
      try { W.history.pushState({ page: page }, "", "#" + page); } catch (e) {}
    }
    var grp = groupOf(page);
    if (grp) lastPage[grp.id] = page;
    closePanels();
    current = page;
    routeInApp(page);
    scrollToTop();
    sync(page);
    return true;
  }
  function back() {
    if (!stack.length) return false;
    var prev = stack.pop();
    try { W.history.replaceState({ page: prev }, "", "#" + prev); } catch (e) {}
    return go(prev, { fromHistory: true });
  }
  /* Tab tap: straight to its first page (or the page you last visited there). */
  function tab(groupId) {
    var grp = null;
    for (var i = 0; i < NAV.length; i++) if (NAV[i].id === groupId) grp = NAV[i];
    if (!grp) return false;
    return go(lastPage[grp.id] || grp.pages[0][0]);
  }
  if (W.addEventListener) {
    W.addEventListener("popstate", function (e) {
      var p = e && e.state && e.state.page;
      if (p) { stack.pop(); go(p, { fromHistory: true }); }
      else if (stack.length) back();
    });
  }

  /* ===== Legacy dropdown panels (700-1023px band; phones use the bottom bar) ===== */
  var panel = null, openKey = null, anchor = null, closeTimer = null, openTimer = null, lastPointer = "mouse";
  function closePanels() {
    if (panel) { panel.hidden = true; panel.className = "hm-panel"; }
    if (anchor) anchor.setAttribute("aria-expanded", "false");
    openKey = null; anchor = null;
  }
  function close(restoreFocus) {
    closePanels();
    if (restoreFocus && anchor && anchor.focus) { try { anchor.focus(); } catch (e) {} }
  }
  function nav() { return document.getElementById("hub-nav"); }
  function tabButton(tab) { var n = nav(); return n && n.querySelector('[data-tab="' + tab + '"]'); }
  function runAction(act) {
    if (act === "reset" && typeof window.confirm === "function" && !window.confirm("Reset save? This deletes your league and starts over.")) return;
    var id = act === "save" ? "btn-save-hub" : act === "sim" ? "btn-sim-now" : act === "reset" ? "btn-hub-reset" : null;
    var b = id && document.getElementById(id);
    if (b) b.click();
  }
  function ensureSections(tab) {
    tab = primaryOf(tab);
    var existing = document.querySelector(".nav-pills");
    var section = groupOf(tab) ? groupOf(tab).id : "settings";
    if (existing && existing.getAttribute("data-section") !== section) { existing.remove(); }
    var pillsHost = document.getElementById("hub-body");
    /* sync() places the pill row after this call. */
  }
  function placeSectionBar(tab) {
    var host = document.getElementById("hub-body");
    if (!host) return null;
    var grp = groupOf(tab);
    if (!grp && tab !== "guide") return null;
    host.querySelectorAll(".nav-pills").forEach(function (n) { n.remove(); });
    var wrap = document.createElement("div");
    wrap.innerHTML = sectionBar(tab);
    var bar = wrap.firstChild;
    host.insertBefore(bar, host.firstChild);
    bar.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest("[data-go]");
      if (b) go(b.getAttribute("data-go"));
    });
    return bar;
  }

  /* ===== Nav chrome: bottom bar (phone), sidebar (laptop), crumbs, gear ===== */
  function el(tag, cls) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  }
  function ensureChrome() {
    labelTopBar();
    var hub = document.getElementById("screen-hub");
    if (!hub || document.getElementById("nav-bottombar")) return;
    var bar = el("nav", "nav-bottombar");
    bar.id = "nav-bottombar";
    bar.setAttribute("aria-label", "Main tabs");
    NAV.forEach(function (g) {
      var b = el("button", "nav-tab");
      b.type = "button";
      b.setAttribute("data-grouptab", g.id);
      b.innerHTML = '<span class="nav-ico" aria-hidden="true">' + g.icon + '</span><span class="nav-lbl">' + g.label + "</span>";
      b.addEventListener("click", function () { tab(g.id); });
      bar.appendChild(b);
    });
    hub.appendChild(bar);

    var side = el("nav", "nav-sidebar");
    side.id = "nav-sidebar";
    side.setAttribute("aria-label", "Main tabs");
    NAV.forEach(function (g) {
      var grpEl = el("div", "nav-sidegroup");
      var head = el("button", "nav-sidehead");
      head.type = "button";
      head.setAttribute("data-grouptab", g.id);
      head.innerHTML = '<span class="nav-ico" aria-hidden="true">' + g.icon + "</span>" + g.label;
      head.addEventListener("click", function () { tab(g.id); });
      grpEl.appendChild(head);
      g.pages.forEach(function (p) {
        var b = el("button", "nav-sidesub");
        b.type = "button";
        b.setAttribute("data-gopage", p[0]);
        b.textContent = p[1];
        b.addEventListener("click", function () { go(p[0]); });
        grpEl.appendChild(b);
      });
      side.appendChild(grpEl);
    });
    hub.appendChild(side);

    var topbar = hub.querySelector("header.topbar");
    if (topbar && !document.getElementById("nav-gear")) {
      var gearWrap = el("div", "nav-gearwrap");
      var gear = el("button", "btn btn-sm nav-gear");
      gear.id = "nav-gear";
      gear.type = "button";
      gear.setAttribute("aria-haspopup", "menu");
      gear.setAttribute("aria-label", "Settings");
      gear.textContent = "\u2699 Settings";
      var menu = el("div", "nav-gearmenu");
      menu.id = "nav-gear-menu";
      menu.hidden = true;
      menu.setAttribute("role", "menu");
      SETTINGS_PAGES.concat([["act:save", "Save"], ["act:reset", "Reset save"]]).forEach(function (it) {
        var b = el("button", "nav-gearitem");
        b.type = "button";
        b.setAttribute("data-gearact", it[0]);
        b.textContent = it[1];
        menu.appendChild(b);
      });
      gear.addEventListener("click", function () { menu.hidden = !menu.hidden; });
      menu.addEventListener("click", function (e) {
        var b = e.target && e.target.closest && e.target.closest("[data-gearact]");
        if (!b) return;
        menu.hidden = true;
        var act = b.getAttribute("data-gearact");
        if (act.indexOf("act:") === 0) runAction(act.slice(4));
        else go(act);
      });
      gearWrap.appendChild(gear);
      gearWrap.appendChild(menu);
      topbar.appendChild(gearWrap);
    }
  }

  function placeCrumb(tab) {
    var host = document.getElementById("hub-body");
    if (!host) return;
    var crumb = document.getElementById("nav-crumb");
    if (!crumb) {
      crumb = el("div", "nav-crumb");
      crumb.id = "nav-crumb";
      host.insertBefore(crumb, host.firstChild);
    }
    var grp = groupOf(tab);
    var tabName = grp ? grp.label : "Settings";
    var backVisible = stack.length > 0 && grp && grp.pages[0][0] !== tab;
    crumb.innerHTML =
      '<button type="button" class="btn btn-sm nav-back" id="nav-back"' + (backVisible ? "" : " hidden") + '>\u2039 Back</button>' +
      '<span class="nav-where"><b>' + tabName + "</b> \u203A " + labelOf(tab) + "</span>";
    var bb = crumb.querySelector("#nav-back");
    if (bb) bb.addEventListener("click", function () { back(); });
  }

  /* Called by the app after every hub render. */
  function sync(tabId) {
    tabId = primaryOf(tabId || current || "home");
    current = tabId;
    ensureChrome();
    ensureSections(tabId);
    placeSectionBar(tabId);
    placeCrumb(tabId);
    var grp = groupOf(tabId) || { id: "" };
    document.querySelectorAll("[data-grouptab]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-grouptab") === grp.id);
    });
    document.querySelectorAll("[data-gopage]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-gopage") === tabId);
    });
    document.querySelectorAll(".nav-pill").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-go") === tabId);
    });
    var backBtn = document.getElementById("nav-back");
    if (backBtn) backBtn.hidden = !(stack.length > 0 && grp.id && grp.pages && grp.pages[0][0] !== tabId);
    /* TEAM landing: big labeled tile grid instead of a long list. */
    var host = document.getElementById("hub-body");
    var tiles = document.getElementById("nav-tiles");
    if (host && grp.id === "team" && tabId === "club") {
      if (!tiles) {
        tiles = el("div", "nav-tiles");
        tiles.id = "nav-tiles";
        host.insertBefore(tiles, host.firstChild);
        tiles.addEventListener("click", function (e) {
          var b = e.target && e.target.closest && e.target.closest("[data-go]");
          if (b) go(b.getAttribute("data-go"));
        });
      }
      tiles.innerHTML = NAV[4].pages.map(function (p) {
        return '<button type="button" class="nav-tile' + (p[0] === tabId ? " on" : "") + '" data-go="' + p[0] + '"><strong>' + p[1] + "</strong></button>";
      }).join("");
    } else if (tiles) tiles.remove();
  }

  function bind() {
    ensureChrome();
    document.querySelectorAll("#hub-nav .hm-top[data-tab]").forEach(function (b) {
      /* Top tabs are plain buttons: one tap goes to that tab (its last page, or its first). */
      b.removeAttribute("data-menu");
      b.removeAttribute("aria-haspopup");
      b.removeAttribute("aria-expanded");
      b.addEventListener("click", function (e) {
        var grp = topGroupOf(b);
        if (!grp) return;
        if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
        tab(grp.id);
      });
    });
    /* Hidden legacy buttons (used by older links and tests) go straight to their own page. */
    document.querySelectorAll("#hub-nav .hm-hidden [data-tab]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
        go(b.getAttribute("data-tab"));
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var m = document.getElementById("nav-gear-menu");
      if (m) m.hidden = true;
      var p = document.querySelector(".hm-panel");
      if (p) p.remove();
    });
    document.addEventListener("click", function (e) {
      var m = document.getElementById("nav-gear-menu");
      var g = document.getElementById("nav-gear");
      if (m && !m.hidden && g && !g.contains(e.target) && !m.contains(e.target)) m.hidden = true;
    });
  }
  /* Which NAV group a visible top-bar button stands for (by position: Home, Team, Schedule, League, Roster). */
  var TOP_GROUPS = { home: "home", culture: "team", slate: "season", standings: "frontoffice", roster: "roster" };
  function topGroupOf(b) {
    var id = TOP_GROUPS[b.getAttribute("data-tab")];
    for (var i = 0; i < NAV.length; i++) if (NAV[i].id === id) return NAV[i];
    return null;
  }
  function labelTopBar() {
    document.querySelectorAll("#hub-nav .hm-top[data-tab]").forEach(function (b) {
      var grp = topGroupOf(b);
      var t = b.querySelector(".hub-nav-text");
      if (grp && t) t.textContent = grp.id === "frontoffice" ? "Front Office" : grp.label;
      var caret = b.querySelector(".hm-caret");
      if (caret) caret.style.display = "none";
    });
  }

  /* Minimal dropdown for the 700-1023 band (unchanged feel, one-tap items). */
  function openMenuFor(groupId, trigger) {
    if (!groupId) return;
    var old = document.querySelector(".hm-panel");
    if (old) old.remove();
    var p = el("div", "hm-panel");
    p.setAttribute("role", "menu");
    var items = (MENUS[groupId] || []).filter(function (it) { return it[0].indexOf("act:") !== 0; });
    p.innerHTML = items.map(function (it) {
      return '<button type="button" class="hm-sub" data-go="' + it[0] + '">' + it[1] + "</button>";
    }).join("");
    document.body.appendChild(p);
    if (trigger && trigger.getBoundingClientRect) {
      var r = trigger.getBoundingClientRect();
      p.style.left = Math.round(r.left) + "px";
      p.style.top = Math.round(r.bottom + 6) + "px";
    }
    p.hidden = false;
    anchor = trigger;
    p.addEventListener("click", function (e) {
      var sub = e.target && e.target.closest && e.target.closest("[data-go]");
      if (sub) { go(sub.getAttribute("data-go")); p.remove(); }
    });
    setTimeout(function () {
      document.addEventListener("pointerdown", function h(e) {
        if (!p.contains(e.target)) { p.remove(); document.removeEventListener("pointerdown", h, true); }
      }, true);
    }, 0);
  }

  W.AFAHubMenu = {
    NAV: NAV, MENUS: MENUS, SECTIONS: SECTIONS, TAB_ALIAS: TAB_ALIAS,
    primaryOf: primaryOf, groupOf: groupOf, labelOf: labelOf,
    open: function () {}, close: close, sync: sync, bind: bind,
    isOpen: function () { return !!document.querySelector(".hm-panel:not([hidden])"); }
  };
  W.AFA = W.AFA || {};
  W.AFA.nav = { go: go, back: back, tab: tab, reset: function () { stack.length = 0; }, state: function () { return { page: current, stack: stack.slice(), lastPage: lastPage }; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})(window);
