/* Live Game view helpers. All scores, plays, and win odds come from the AFA sim. */
(function (root) {
  "use strict";

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c];
    });
  }
  function clockFmt(sec) {
    if (root.AFAGameDay && root.AFAGameDay.clockFmt) return root.AFAGameDay.clockFmt(sec || 0);
    sec = Math.max(0, sec | 0);
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }
  function shortName(player) {
    if (!player) return "";
    if (typeof player === "string") return player;
    var name = String(player.name || "").trim();
    if (!name) return "";
    var parts = name.split(/\s+/);
    if (parts.length === 1) return parts[0];
    return parts[0].charAt(0) + ". " + parts[parts.length - 1];
  }
  function person(part) {
    if (!part) return null;
    if (typeof part === "string") return { name: part };
    return part;
  }
  function ordinal(n) {
    n = n | 0;
    if (n === 1) return "1st";
    if (n === 2) return "2nd";
    if (n === 3) return "3rd";
    return n + "th";
  }
  function ballSpot(possAbbr, defAbbr, yardline) {
    var yl = clamp(yardline == null ? 25 : yardline, 1, 99);
    if (yl === 50) return "50";
    if (yl < 50) return (possAbbr || "OWN") + " " + yl;
    return (defAbbr || "OPP") + " " + (100 - yl);
  }
  function downDistance(down, dist, possAbbr, defAbbr, yardline) {
    return ordinal(down || 1) + " & " + (dist || 10) + " · " + ballSpot(possAbbr, defAbbr, yardline);
  }
  function secondsLeft(quarter, clock) {
    var q = quarter || 1;
    var left = clock == null ? 900 : clock;
    if (q >= 5) return left;
    return Math.max(0, (4 - q) * 900 + left);
  }
  function winProbHome(homeScore, awayScore, quarter, clock, possession, yardline, pregame) {
    var possHome = possession === "home";
    var absYard = possHome ? (yardline || 25) : 100 - (yardline || 25);
    if (root.AFAGameDay && typeof root.AFAGameDay.winProb === "function") {
      return root.AFAGameDay.winProb(homeScore || 0, awayScore || 0, secondsLeft(quarter, clock), possHome, absYard, pregame);
    }
    var margin = (homeScore || 0) - (awayScore || 0);
    var timeFrac = clamp(secondsLeft(quarter, clock) / 3600, 0, 1);
    var wp = pregame != null ? pregame : 0.5;
    wp += margin * (0.03 + 0.07 * (1 - timeFrac));
    if (possHome && secondsLeft(quarter, clock) < 120 && margin >= 0) wp += 0.04;
    if (!possHome && secondsLeft(quarter, clock) < 120 && margin <= 0) wp -= 0.04;
    if (absYard != null && possHome) wp += (absYard - 50) * 0.001 * (1 - timeFrac);
    return clamp(wp, 0.02, 0.98);
  }
  function absYard(side, yardline) {
    var yl = yardline == null ? 25 : yardline;
    return side === "away" ? 100 - yl : yl;
  }
  function isOffensePlay(p) {
    return p && p.kind !== "kickoff";
  }
  function visiblePlays(plays, cursor) {
    plays = plays || [];
    if (cursor == null || cursor >= plays.length) return plays.slice();
    return plays.slice(0, Math.max(0, cursor));
  }
  function lastPlay(plays) {
    return plays && plays.length ? plays[plays.length - 1] : null;
  }
  function situationFrom(plays, liveSit) {
    if (liveSit && liveSit.quarter) {
      return {
        quarter: liveSit.quarter,
        clock: liveSit.clock,
        down: liveSit.down,
        distance: liveSit.distance,
        yardline: liveSit.yardline,
        possession: liveSit.possession,
        homeScore: liveSit.homeScore,
        awayScore: liveSit.awayScore,
        wp: liveSit.wp
      };
    }
    var p = lastPlay(plays);
    if (!p) {
      return { quarter: 1, clock: 900, down: 1, distance: 10, yardline: 25, possession: "home", homeScore: 0, awayScore: 0 };
    }
    var poss = p.kickoff ? (p.recvSide || (p.side === "home" ? "away" : "home")) : p.side;
    var yl = p.kickoff ? (p.recvYardline || 25) : (p.postYardline != null ? p.postYardline : 25);
    if (p.touchdown || p.fg || p.punt || p.interception || p.fumble || p.fgMiss) {
      poss = p.side === "home" ? "away" : "home";
      yl = p.kickoff ? yl : 25;
    }
    return {
      quarter: p.quarter || 1,
      clock: p.clockAfter != null ? p.clockAfter : 900,
      down: p.firstDown || p.touchdown ? 1 : (p.down || 1),
      distance: p.distance || 10,
      yardline: yl,
      possession: poss,
      homeScore: p.homeScore || 0,
      awayScore: p.awayScore || 0,
      wp: p.wpAfter
    };
  }
  function currentDrive(plays) {
    var list = (plays || []).filter(isOffensePlay);
    if (!list.length) return { plays: [], side: null, start: 25 };
    var id = list[list.length - 1].driveId;
    var drive = list.filter(function (p) { return p.driveId === id; });
    return {
      id: id,
      side: drive[0].side,
      start: drive[0].preYardline != null ? drive[0].preYardline : 25,
      plays: drive
    };
  }
  function driveResult(plays) {
    var last = lastPlay(plays);
    if (!last) return "";
    if (last.touchdown) return "TD";
    if (last.fg) return "FG";
    if (last.fgMiss) return "FG miss";
    if (last.interception) return "INT";
    if (last.fumble) return "FUM";
    if (last.punt) return "Punt";
    if (last.turnoverOnDowns) return "Downs";
    if (last.safety) return "Safety";
    return "";
  }
  function driveSummary(drive, abbr) {
    if (!drive || !drive.plays.length) return "Drive chart fills in after the opening snap. Simulated.";
    var rushN = 0, rushY = 0, passN = 0, passC = 0, passY = 0;
    drive.plays.forEach(function (p) {
      if (p.kind === "run") { rushN += 1; rushY += Number(p.yards) || 0; }
      if (p.kind === "pass") {
        passN += 1;
        if (p.complete) { passC += 1; passY += Number(p.yards) || 0; }
      }
    });
    var start = drive.start == null ? 25 : drive.start;
    var from = start <= 50 ? ("own " + start) : ("opp " + (100 - start));
    var bits = [(abbr || "Club") + " from " + from + ": " + drive.plays.length + " plays"];
    if (rushN) bits.push(rushN + " rush, " + rushY + " yds");
    if (passN) bits.push(passC + "/" + passN + " pass, " + passY + " yds");
    var result = driveResult(drive.plays);
    if (result) bits.push(result);
    return bits.join(". ") + ".";
  }
  function resultBadge(play) {
    if (!play) return "";
    if (play.touchdown) return "TD";
    if (play.fg) return "FG";
    if (play.interception) return "INT";
    if (play.fumble || play.turnoverOnDowns) return "TO";
    if (play.safety) return "SAF";
    return "";
  }
  function playHeadline(play) {
    if (!play) return "Play";
    var part = play.participants || {};
    var yards = Math.abs(Number(play.yards) || 0);
    if (play.kind === "kickoff") return play.label || "Kickoff";
    if (play.fg || play.fgMiss) {
      var k = shortName(person(part.kicker)) || "Kicker";
      var dist = play.fgDist || ((100 - (play.preYardline || 50)) + 17);
      return k + " " + dist + " yd FG" + (play.fgMiss ? " no good" : "");
    }
    if (play.punt) {
      var punter = shortName(person(part.punter)) || "Punter";
      return punter + " punt" + (play.puntGross ? " " + play.puntGross + " yd" : "");
    }
    if (play.interception) {
      var qb = shortName(person(part.qb)) || "QB";
      var interceptor = shortName(person(part.interceptor));
      return qb + " intercepted" + (interceptor ? " by " + interceptor : "");
    }
    if (play.fumble) {
      var fum = shortName(person(part.fumbler || part.ballCarrier || part.qb)) || "Ball carrier";
      return fum + " fumble";
    }
    if (play.sack) {
      var sacked = shortName(person(part.qb)) || "QB";
      return sacked + " sacked for " + yards;
    }
    if (play.kind === "run") {
      var runner = shortName(person(part.ballCarrier)) || "Runner";
      return runner + " " + (play.yards || 0) + " yd run" + (play.touchdown ? ", TD" : "");
    }
    if (play.kind === "pass") {
      var passer = shortName(person(part.qb)) || "QB";
      var rec = shortName(person(part.receiver || part.target));
      if (!play.complete) return passer + " incomplete" + (rec ? " to " + rec : "");
      return (rec || passer) + " " + (play.yards || 0) + " yd catch" + (play.touchdown ? ", TD" : "");
    }
    if (play.touchdown) return (play.label || "Touchdown");
    return play.label || play.kind || "Play";
  }
  function emptyLine() {
    return { passAtt: 0, passCmp: 0, passYd: 0, passTd: 0, passInt: 0, rushAtt: 0, rushYd: 0, rushTd: 0, rec: 0, recYd: 0, recTd: 0, fgAtt: 0, fgMade: 0, fgLong: 0 };
  }
  function keyOf(player) {
    if (!player) return "";
    return player.id || player.name || "";
  }
  function accumulate(plays) {
    var lines = {};
    function line(player) {
      var id = keyOf(player);
      if (!id) return null;
      if (!lines[id]) lines[id] = Object.assign(emptyLine(), { id: id, name: player.name, pos: player.pos });
      return lines[id];
    }
    (plays || []).forEach(function (p) {
      var part = p.participants || {};
      if (p.kind === "pass" && part.qb) {
        var qb = line(part.qb);
        if (qb) {
          qb.passAtt += 1;
          if (p.interception) qb.passInt += 1;
          if (p.complete) {
            qb.passCmp += 1;
            qb.passYd += Number(p.yards) || 0;
            if (p.touchdown) qb.passTd += 1;
          }
        }
      }
      if (p.kind === "pass" && p.complete && (part.receiver || part.target)) {
        var wr = line(part.receiver || part.target);
        if (wr) {
          wr.rec += 1;
          wr.recYd += Number(p.yards) || 0;
          if (p.touchdown) wr.recTd += 1;
        }
      }
      if (p.kind === "run" && part.ballCarrier) {
        var rb = line(part.ballCarrier);
        if (rb) {
          rb.rushAtt += 1;
          rb.rushYd += Number(p.yards) || 0;
          if (p.touchdown) rb.rushTd += 1;
        }
      }
      if ((p.fg || p.fgMiss) && part.kicker) {
        var k = line(part.kicker);
        if (k) {
          k.fgAtt += 1;
          if (p.fg) {
            k.fgMade += 1;
            k.fgLong = Math.max(k.fgLong, p.fgDist || 0);
          }
        }
      }
    });
    return lines;
  }
  function statLineText(play, lines) {
    var part = (play && play.participants) || {};
    var player = person(part.kicker || part.ballCarrier || part.receiver || part.qb || part.punter);
    if (!player) return "Simulated snap";
    var row = lines[keyOf(player)] || emptyLine();
    var pos = player.pos || "";
    if (play.fg || play.fgMiss) {
      return (pos || "K") + " · " + row.fgMade + "/" + row.fgAtt + " FG" + (row.fgLong ? ", long " + row.fgLong : "");
    }
    if (play.kind === "run") {
      return (pos || "RB") + " · " + row.rushAtt + " car, " + row.rushYd + " yds" + (row.rushTd ? ", " + row.rushTd + " TD" : "");
    }
    if (play.kind === "pass" && (part.receiver || (play.complete && part.target))) {
      return (pos || "WR") + " · " + row.rec + " rec, " + row.recYd + " yds" + (row.recTd ? ", " + row.recTd + " TD" : "");
    }
    if (play.kind === "pass" || play.sack || play.interception) {
      return (pos || "QB") + " · " + row.passCmp + "/" + row.passAtt + ", " + row.passYd + " yds" + (row.passTd ? ", " + row.passTd + " TD" : "") + (row.passInt ? ", " + row.passInt + " INT" : "");
    }
    return (pos ? pos + " · " : "") + "Simulated snap";
  }
  function featuredPlayer(play) {
    var part = (play && play.participants) || {};
    return person(part.ballCarrier || part.receiver || part.kicker || part.qb || part.punter || part.interceptor);
  }
  function driveChartSVG(drive, home, away) {
    var w = 360, h = 92, pad = 18;
    var fieldW = w - pad * 2;
    function xOf(abs) { return pad + (clamp(abs, 0, 100) / 100) * fieldW; }
    var homeColor = (home && home.primary) || "#0a2a4a";
    var awayColor = (away && away.primary) || "#8b1e1e";
    var marks = "";
    [20, 50, 80].forEach(function (yl) {
      var x = xOf(yl);
      marks += '<line x1="' + x + '" y1="18" x2="' + x + '" y2="74" stroke="rgba(255,255,255,.18)" />';
      marks += '<text x="' + x + '" y="14" text-anchor="middle" fill="#c9d4ea" font-size="9">' + (yl === 50 ? "50" : "20") + "</text>";
    });
    var path = "";
    var dots = "";
    var tag = "";
    (drive.plays || []).forEach(function (p, i) {
      var x1 = xOf(absYard(p.side, p.preYardline));
      var x2 = xOf(absYard(p.side, p.postYardline != null ? p.postYardline : p.preYardline));
      var y = 48;
      if (p.kind === "pass" && p.complete) {
        var mid = (x1 + x2) / 2;
        path += '<path d="M' + x1 + " " + y + " Q " + mid + " 22 " + x2 + " " + y + '" fill="none" stroke="#5ce1e6" stroke-width="2" />';
      } else if (p.kind === "run" || (p.kind === "pass" && p.complete === false && !p.interception)) {
        path += '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke="#7dffb0" stroke-width="2" />';
      } else {
        path += '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke="#ffe14a" stroke-width="2" />';
      }
      dots += '<circle cx="' + x1 + '" cy="' + y + '" r="3.2" fill="#fff" />';
      if (i === drive.plays.length - 1) {
        dots += '<circle cx="' + x2 + '" cy="' + y + '" r="4.2" fill="#ffe14a" />';
        var who = featuredPlayer(p);
        var label = shortName(who) || "DRIVE";
        tag = '<g class="lg-drive-tag"><rect x="' + clamp(x2 - 28, 8, w - 78) + '" y="76" width="72" height="14" rx="7" fill="#111827" stroke="#ffe14a" />'
          + '<text x="' + clamp(x2 + 8, 44, w - 42) + '" y="86" text-anchor="middle" fill="#ffe14a" font-size="8">DRIVE · ' + esc(label) + "</text></g>";
      }
    });
    return '<svg class="lg-field" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Simulated drive chart">'
      + '<rect x="0" y="18" width="' + pad + '" height="56" fill="' + awayColor + '" />'
      + '<rect x="' + (w - pad) + '" y="18" width="' + pad + '" height="56" fill="' + homeColor + '" />'
      + '<rect x="' + pad + '" y="18" width="' + fieldW + '" height="56" fill="#16351f" />'
      + marks + path + dots + tag
      + "</svg>";
  }
  function wpPath(points, side) {
    if (!points.length) return "";
    var w = 360, h = 88;
    return points.map(function (pt, i) {
      var x = points.length === 1 ? 0 : (i / (points.length - 1)) * w;
      var home = pt.home;
      var y = side === "home" ? (1 - home) * h : home * h;
      return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    }).join(" ");
  }
  function winProbSeries(plays, pregame) {
    var pts = [{ home: pregame != null ? pregame : 0.5 }];
    (plays || []).forEach(function (p) {
      var home = p.wpAfter;
      if (home == null) {
        home = winProbHome(p.homeScore, p.awayScore, p.quarter, p.clockAfter, p.side, p.postYardline, pregame);
      }
      pts.push({ home: clamp(home, 0.02, 0.98) });
    });
    return pts;
  }
  function otherGames(weekGames, current, teamsById) {
    return (weekGames || []).map(function (g) {
      var home = teamsById(g.home) || { abbr: g.home };
      var away = teamsById(g.away) || { abbr: g.away };
      var status = "Kickoff";
      if (g.played) status = "Final " + (g.as || 0) + "–" + (g.hs || 0);
      else if (current && g === current) status = g.live ? "Live" : "Kickoff";
      else if (g.live) status = "Live";
      return { home: home.abbr, away: away.abbr, status: status, current: current && g.home === current.home && g.away === current.away };
    });
  }
  function feedItems(plays, teams) {
    var items = [];
    var prevQ = null;
    var lines = {};
    (plays || []).forEach(function (p, idx) {
      var q = p.quarter || 1;
      if (prevQ != null && q !== prevQ) {
        items.push({ type: "break", label: q === 3 ? "Halftime" : ("End of Q" + prevQ) });
      }
      if (p.timeout) items.push({ type: "break", label: "Timeout" });
      prevQ = q;
      lines = accumulate(plays.slice(0, idx + 1));
      var poss = teams[p.side] || {};
      var def = teams[p.side === "home" ? "away" : "home"] || {};
      items.push({
        type: "play",
        play: p,
        down: downDistance(p.down, p.distance, poss.abbr, def.abbr, p.preYardline),
        redZone: (p.preYardline || 0) >= 80 && p.kind !== "kickoff",
        headline: playHeadline(p),
        stat: statLineText(p, lines),
        badge: resultBadge(p),
        score: (p.awayScore || 0) + "–" + (p.homeScore || 0),
        clock: "Q" + q + " " + clockFmt(p.clockBefore != null ? p.clockBefore : p.clockAfter)
      });
    });
    return items;
  }

  function render(ctx) {
    ctx = ctx || {};
    var home = ctx.home || {};
    var away = ctx.away || {};
    var plays = ctx.plays || [];
    var sit = situationFrom(plays, ctx.liveSit);
    var drive = currentDrive(plays);
    var driveTeam = drive.side === "away" ? away : home;
    var poss = sit.possession === "away" ? away : home;
    var def = sit.possession === "away" ? home : away;
    var midLine = ctx.final ? "Final" : downDistance(sit.down, sit.distance, poss.abbr, def.abbr, sit.yardline);
    var clockLine = ctx.final ? "Final" : ("Q" + (sit.quarter || 1) + " · " + clockFmt(sit.clock));
    var pregame = ctx.pregameWP != null ? ctx.pregameWP : 0.5;
    var series = winProbSeries(plays, pregame);
    var lastWp = series[series.length - 1].home;
    var homePct = Math.round(lastWp * 100);
    var awayPct = 100 - homePct;
    var rec = ctx.records || {};
    var homeRec = rec[home.id] || { w: 0, l: 0, t: 0 };
    var awayRec = rec[away.id] || { w: 0, l: 0, t: 0 };
    var others = otherGames(ctx.weekGames, ctx.game, ctx.teamById || function () { return null; });
    var tab = ctx.tab === "stats" ? "stats" : "live";
    var items = feedItems(plays, { home: home, away: away });
    var feed = items.map(function (item) {
      if (item.type === "break") return '<div class="lg-break">' + esc(item.label) + "</div>";
      return '<article class="lg-card">'
        + '<div class="lg-card-top"><span>' + esc(item.down) + "</span>"
        + (item.redZone ? '<span class="lg-rz">RZ</span>' : "")
        + '<span class="lg-clock">' + esc(item.clock) + "</span></div>"
        + '<div class="lg-card-main"><strong>' + esc(item.headline) + "</strong>"
        + (item.badge ? '<span class="lg-badge lg-' + item.badge.toLowerCase() + '">' + esc(item.badge) + "</span>" : "")
        + '<span class="lg-score">' + esc(item.score) + "</span></div>"
        + '<div class="lg-stat">' + esc(item.stat) + "</div></article>";
    }).join("") || '<p class="help">The opening kickoff will land here. Simulated.</p>';

    var strip = others.map(function (g) {
      return '<span class="lg-other' + (g.current ? " on" : "") + '"><b>' + esc(g.away) + " @ " + esc(g.home) + "</b> " + esc(g.status) + "</span>";
    }).join("");

    var stats = ctx.boxHtml || '<p class="help">Box score fills in from this simulated game.</p>';
    var controls = '<div class="lg-controls">'
      + '<button type="button" class="btn btn-sm" data-lg="play">' + (ctx.paused === false ? "Pause" : "Play") + "</button>"
      + '<button type="button" class="btn btn-sm" data-lg="step">Next play</button>'
      + '<button type="button" class="btn btn-sm" data-lg="drive">Next drive</button>'
      + '<button type="button" class="btn btn-sm btn-primary" data-lg="end">Sim to end</button>'
      + "</div>";

    return '<section class="live-game" id="live-game">'
      + '<div class="lg-scorebar">'
      + '<div class="lg-team" style="--club:' + esc(away.primary || "#8b1e1e") + '"><span class="lg-abbr">' + esc(away.abbr || "AWY") + "</span><small>" + awayRec.w + "-" + awayRec.l + (awayRec.t ? "-" + awayRec.t : "") + "</small><b>" + (sit.awayScore || 0) + "</b></div>"
      + '<div class="lg-mid"><div>' + esc(clockLine) + "</div><div>" + esc(midLine) + "</div><small>Simulated</small></div>"
      + '<div class="lg-team home" style="--club:' + esc(home.primary || "#0a2a4a") + '"><b>' + (sit.homeScore || 0) + '</b><small>' + homeRec.w + "-" + homeRec.l + (homeRec.t ? "-" + homeRec.t : "") + '</small><span class="lg-abbr">' + esc(home.abbr || "HME") + "</span></div>"
      + "</div>"
      + '<div class="lg-strip" aria-label="Other games this week">' + (strip || "<span>No other games on this slate.</span>") + "</div>"
      + driveChartSVG(drive, home, away)
      + '<p class="lg-drive-sum">' + esc(driveSummary(drive, driveTeam.abbr)) + " <span class=\"sim-tag\">Simulated</span></p>"
      + '<div class="lg-wp"><div class="lg-wp-head"><strong>Win probability</strong><span class="sim-tag">Simulated</span></div>'
      + '<svg class="lg-wp-chart" viewBox="0 0 360 88" role="img" aria-label="Simulated win probability">'
      + '<path d="' + wpPath(series, "away") + " L 360 88 L 0 88 Z\" fill=\"" + esc(away.primary || "#8b1e1e") + '" opacity=".55" />'
      + '<path d="' + wpPath(series, "home") + " L 360 0 L 0 0 Z\" fill=\"" + esc(home.primary || "#0a2a4a") + '" opacity=".7" />'
      + '<path d="' + wpPath(series, "home") + '" fill="none" stroke="#fff" stroke-width="1.5" />'
      + "</svg>"
      + '<div class="lg-wp-now"><span>' + esc(away.abbr || "AWY") + " " + awayPct + "%</span><span>" + esc(home.abbr || "HME") + " " + homePct + "%</span></div></div>"
      + '<div class="lg-tabs"><button type="button" class="lg-tab' + (tab === "live" ? " on" : "") + '" data-lg-tab="live">Live</button>'
      + '<button type="button" class="lg-tab' + (tab === "stats" ? " on" : "") + '" data-lg-tab="stats">Stats</button></div>'
      + (tab === "stats" ? '<div class="lg-stats">' + stats + "</div>" : '<div class="lg-feed">' + feed + "</div>")
      + controls
      + "</section>";
  }

  var api = {
    shortName: shortName,
    ballSpot: ballSpot,
    downDistance: downDistance,
    winProbHome: winProbHome,
    visiblePlays: visiblePlays,
    situationFrom: situationFrom,
    currentDrive: currentDrive,
    driveSummary: driveSummary,
    playHeadline: playHeadline,
    resultBadge: resultBadge,
    accumulate: accumulate,
    statLineText: statLineText,
    winProbSeries: winProbSeries,
    otherGames: otherGames,
    feedItems: feedItems,
    render: render
  };
  root.AFALiveGame = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
