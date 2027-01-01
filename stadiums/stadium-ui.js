/* AFA Stadium designer UI. Requires stadium-data.js + stadiums.js + stadium.css.
   AFAStadiumUI.mount(el, stadium, {primary, secondary, winPct, onChange(stadium), league:{id:stadium}}) */
(function (root) {
  const S = root.AFAStadiums;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const M = (n) => "$" + (n / 1e6).toFixed(1) + "M";
  function opts(obj, cur) { return Object.keys(obj).map((k) => `<option value="${k}"${k === cur ? " selected" : ""}>${obj[k].label}</option>`).join(""); }
  const LIGHTING = { day: { label: "Day" }, night: { label: "Night" } };
  let svgSerial = 0;

  function svg(s, o, att) {
    const p = o.primary || "#1e4d8c", q = o.secondary || "#f2c14e";
    const id = `afs-stadium-${++svgSerial}-`;
    const lighting = s.lighting === "night" ? "night" : "day";
    const isNight = lighting === "night";
    const skyTop = isNight ? "#081225" : "#70b8df";
    const skyBottom = isNight ? "#1a304b" : "#d9e7dc";
    const w = 840, h = 500, cx = 420, cy = 246;
    const turf = s.surface === "turf" ? "#3f9956" : s.surface === "hybrid" ? "#397d48" : "#386f42";
    const tiers = s.bowl === "steep" ? 3 : (att.capacity > 78000 ? 3 : 2);
    const crowdCount = Math.round(84 * Math.max(0.35, Math.min(1, att.fill)));
    let out = `<svg class="afs-stadium-art lighting-${lighting}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Illustrated ${lighting} ${esc(s.roof === "dome" ? "domed" : s.roof === "retractable" ? "retractable-roof" : "open-air")} football stadium with ${att.attendance.toLocaleString()} fans" xmlns="http://www.w3.org/2000/svg"><defs>
      <linearGradient id="${id}sky" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="${s.roof === "open" ? skyTop : (isNight ? "#080f1c" : "#182330")}"/><stop offset="1" stop-color="${s.roof === "open" ? skyBottom : (isNight ? "#1b2938" : "#465967")}"/></linearGradient>
      <linearGradient id="${id}shell" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#62717b"/><stop offset=".28" stop-color="#303d48"/><stop offset="1" stop-color="#151e28"/></linearGradient>
      <linearGradient id="${id}field" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#4d9650"/><stop offset="1" stop-color="${turf}"/></linearGradient>
      <radialGradient id="${id}glow"><stop stop-color="#fff7d1" stop-opacity=".94"/><stop offset="1" stop-color="#fff7d1" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}light-beam" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#fff4cc" stop-opacity=".24"/><stop offset="1" stop-color="#fff4cc" stop-opacity="0"/></linearGradient>
      <filter id="${id}lamp-glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="${id}shadow" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="13"/></filter>
      <clipPath id="${id}bowl"><ellipse cx="${cx}" cy="${cy}" rx="322" ry="178"/></clipPath>
      </defs><rect width="840" height="500" rx="18" fill="url(#${id}sky)"/>`;
    if (s.roof === "open") {
      if (isNight) {
        out += `<g class="afs-night-sky"><circle cx="720" cy="70" r="38" fill="url(#${id}glow)" opacity=".9"/><circle cx="720" cy="61" r="14" fill="#e3edff"/><circle cx="727" cy="55" r="13" fill="${skyTop}"/>${[[650, 48], [678, 92], [770, 51], [745, 102], [611, 74]].map((pt) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="1.7" fill="#fff" opacity=".82"/>`).join("")}</g>`;
      } else out += `<circle cx="720" cy="70" r="45" fill="url(#${id}glow)" opacity=".72"/>`;
      out += `<path d="M0 388 Q170 335 330 388 T840 382 V500 H0Z" fill="${isNight ? "#101923" : "#16242d"}" opacity=".8"/>`;
    } else {
      out += `<path d="M30 34 Q420 -26 810 34 L764 94 Q420 45 76 94Z" fill="${isNight ? "#0a1220" : "#16222d"}" stroke="${isNight ? "#8494a4" : "#82919a"}" stroke-width="5"/><path d="M76 72 Q420 20 764 72 M111 81 Q420 36 729 81 M145 90 Q420 51 695 90" fill="none" stroke="#91a0aa" stroke-opacity="${isNight ? ".78" : ".62"}" stroke-width="3"/>`;
      if (s.roof === "retractable") {
        out += `<path d="M236 53 Q420 22 604 53 L577 99 Q420 74 263 99Z" fill="${isNight ? "#0b1830" : "#66818d"}" fill-opacity="${isNight ? ".92" : ".42"}" stroke="${isNight ? "#d4dded" : "#bed0d6"}" stroke-width="2" stroke-dasharray="9 7"/>`;
        if (isNight) out += `<g class="afs-night-sky"><circle cx="331" cy="65" r="2" fill="#fff"/><circle cx="398" cy="51" r="1.7" fill="#fff"/><circle cx="470" cy="62" r="1.8" fill="#fff"/><circle cx="528" cy="73" r="1.4" fill="#fff"/></g>`;
      }
    }
    out += `<ellipse cx="${cx}" cy="${cy + 77}" rx="329" ry="180" fill="#000" opacity=".55" filter="url(#${id}shadow)"/>`;
    // Outer concrete shell, open corners and concourse bands give the bowl depth.
    out += `<path d="M105 133 Q420 40 735 133 L785 285 Q420 425 55 285Z" fill="url(#${id}shell)" stroke="#9caab1" stroke-opacity=".72" stroke-width="4"/>`;
    out += `<path d="M82 193 Q420 92 758 193 M68 225 Q420 126 772 225 M60 264 Q420 166 780 264 M72 303 Q420 209 768 303" fill="none" stroke="#a9b4b8" stroke-opacity=".34" stroke-width="5"/>`;
    // A continuous upper deck with repeated seating bays and bright vomitory breaks.
    out += `<ellipse cx="${cx}" cy="${cy}" rx="314" ry="169" fill="#202b34" stroke="#d4d9d9" stroke-opacity=".5" stroke-width="4"/>`;
    out += `<ellipse cx="${cx}" cy="${cy}" rx="286" ry="148" fill="#404c54" stroke="#b4bec0" stroke-opacity=".55" stroke-width="3"/>`;
    for (let row = 0; row < 7; row++) {
      out += `<ellipse cx="${cx}" cy="${cy - row * 2}" rx="${280 - row * 12}" ry="${142 - row * 7}" fill="none" stroke="${row % 2 ? "#8c999c" : "#24313a"}" stroke-opacity=".78" stroke-width="${row === 0 ? 3 : 2}"/>`;
    }
    out += `<ellipse cx="${cx}" cy="${cy}" rx="208" ry="102" fill="#222e37" stroke="#d1d5d4" stroke-opacity=".76" stroke-width="5"/>`;
    out += `<ellipse cx="${cx}" cy="${cy}" rx="188" ry="89" fill="#303d45" stroke="#151e25" stroke-width="3"/>`;
    for (let i = 0; i < tiers; i++) {
      const yy = 190 + i * 15;
      out += `<path d="M${cx - 185 + i * 11} ${yy} Q${cx} ${yy - 38} ${cx + 185 - i * 11} ${yy}" fill="none" stroke="${i === 0 ? q : "#c7d0d0"}" stroke-opacity="${i === 0 ? ".8" : ".42"}" stroke-width="${i === 0 ? 4 : 3}"/>`;
    }
    // Thousands of implied seats resolve into home-color sections and neutral aisles.
    out += `<g clip-path="url(#${id}bowl)">`;
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * Math.PI * 2;
      const x = cx + Math.cos(a) * 260;
      const y = cy + Math.sin(a) * 127;
      const aisle = i % 7 === 0;
      const occupied = i < crowdCount;
      const color = aisle ? "#d5d0b8" : occupied ? (i % 5 === 0 ? q : p) : "#899397";
      out += `<rect x="${x - 6}" y="${y - 3}" width="12" height="6" rx="2" fill="${color}" opacity="${occupied ? ".92" : ".22"}" transform="rotate(${Math.round(a * 180 / Math.PI)} ${x} ${y})"/>`;
    }
    out += `</g>`;
    // Field is correctly marked to 120 yards including end zones, hash marks and sidelines.
    const fx = cx - 208, fy = cy - 63, fw = 416, fh = 126, end = fw / 12;
    out += `<path d="M${fx - 5} ${fy + 6} L${fx + fw + 5} ${fy + 6} L${fx + fw + 11} ${fy + fh + 11} L${fx - 11} ${fy + fh + 11}Z" fill="#101820" opacity=".65"/>`;
    out += `<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="4" fill="url(#${id}field)" stroke="#ecf0df" stroke-width="3"/>`;
    out += `<rect x="${fx}" y="${fy}" width="${end}" height="${fh}" fill="${p}"/><rect x="${fx + fw - end}" y="${fy}" width="${end}" height="${fh}" fill="${p}"/>`;
    const playingX = fx + end, playingW = fw - 2 * end;
    for (let yard = 0; yard <= 10; yard++) {
      const x = playingX + yard * (playingW / 10);
      out += `<line x1="${x}" y1="${fy + 2}" x2="${x}" y2="${fy + fh - 2}" stroke="#f1f0dd" stroke-opacity=".78" stroke-width="${yard === 5 ? 3 : 1.5}"/>`;
      if (yard > 0 && yard < 10) {
        out += `<line x1="${x}" y1="${fy + 31}" x2="${x}" y2="${fy + 43}" stroke="#f1f0dd" stroke-width="2"/><line x1="${x}" y1="${fy + fh - 43}" x2="${x}" y2="${fy + fh - 31}" stroke="#f1f0dd" stroke-width="2"/>`;
        if (yard === 5) out += `<text x="${x + 14}" y="${fy + 30}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">50</text><text x="${x + 14}" y="${fy + fh - 17}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">50</text>`;
        if (yard < 5) {
          const n = yard * 10;
          out += `<text x="${x + 8}" y="${fy + 30}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">${n}</text><text x="${x + 8}" y="${fy + fh - 17}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">${n}</text>`;
          const farX = playingX + playingW - yard * (playingW / 10);
          out += `<text x="${farX + 8}" y="${fy + 30}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">${n}</text><text x="${farX + 8}" y="${fy + fh - 17}" fill="#f6f3db" font-family="Arial,sans-serif" font-size="13" font-weight="700" opacity=".9">${n}</text>`;
        }
      }
      if (yard < 10) {
        const x5 = x + playingW / 20;
        out += `<line x1="${x5}" y1="${fy + 38}" x2="${x5}" y2="${fy + 45}" stroke="#f1f0dd" stroke-width="1.5"/><line x1="${x5}" y1="${fy + fh - 45}" x2="${x5}" y2="${fy + fh - 38}" stroke="#f1f0dd" stroke-width="1.5"/>`;
      }
    }
    out += `<line x1="${fx}" y1="${fy + 10}" x2="${fx + fw}" y2="${fy + 10}" stroke="#fff" stroke-width="2"/><line x1="${fx}" y1="${fy + fh - 10}" x2="${fx + fw}" y2="${fy + fh - 10}" stroke="#fff" stroke-width="2"/><text x="${fx + end / 2}" y="${cy + 5}" fill="${q}" font-family="Arial,sans-serif" font-size="10" font-weight="700" text-anchor="middle">${esc((o.abbr || s.teamId || "AFA").slice(0, 5))}</text><text x="${fx + fw - end / 2}" y="${cy + 5}" fill="${q}" font-family="Arial,sans-serif" font-size="10" font-weight="700" text-anchor="middle">${esc((o.abbr || s.teamId || "AFA").slice(0, 5))}</text>`;
    // Catwalks, support legs, banks of LED floodlights and ribbon scoreboards.
    out += `<path d="M96 128 L150 145 M744 128 L690 145 M86 327 L146 305 M754 327 L694 305" stroke="#c5cdd0" stroke-width="7" opacity=".82"/><path d="M96 128 L96 170 M744 128 L744 170 M86 327 L86 289 M754 327 L754 289" stroke="#96a4aa" stroke-width="5"/>`;
    const lampOpacity = isNight ? ".98" : ".56";
    for (let i = 0; i < 4; i++) out += `<circle class="afs-floodlight" cx="${116 + i * 13}" cy="${110 + i * 2}" r="${isNight ? 5 : 4}" fill="#fff8d4" opacity="${lampOpacity}"/><circle class="afs-floodlight" cx="${724 - i * 13}" cy="${110 + i * 2}" r="${isNight ? 5 : 4}" fill="#fff8d4" opacity="${lampOpacity}"/>`;
    const bw = s.board === "mega" ? 176 : s.board === "hd" ? 126 : 96;
    // Roof profile remains translucent enough that the bowl and field stay visible.
    if (s.roof !== "open") {
      const roofOpacity = s.roof === "dome" ? (isNight ? ".34" : ".22") : (isNight ? ".08" : ".1");
      const roofTint = s.roof === "dome" && isNight ? q : "#b8c6cc";
      out += `<path d="M73 156 Q420 40 767 156 L744 183 Q420 82 96 183Z" fill="${roofTint}" fill-opacity="${roofOpacity}" stroke="#e0e6e7" stroke-opacity="${isNight ? ".9" : ".78"}" stroke-width="4"/>`;
      for (let i = -2; i <= 2; i++) out += `<path d="M${cx + i * 105} 105 L${cx + i * 74} 174" stroke="#e1e8e9" stroke-opacity=".38" stroke-width="3"/>`;
    }
    if (isNight) {
      if (s.roof === "dome") {
        out += `<ellipse class="afs-night-cove" cx="${cx}" cy="${cy - 5}" rx="188" ry="88" fill="none" stroke="${q}" stroke-width="5" stroke-opacity=".72" filter="url(#${id}lamp-glow)"/><ellipse cx="${cx}" cy="${cy - 5}" rx="154" ry="68" fill="url(#${id}glow)" opacity=".2"/>`;
      }
      const beamOpacity = s.roof === "dome" ? ".16" : s.roof === "retractable" ? ".24" : ".18";
      out += `<g class="afs-night-beams" opacity="${beamOpacity}"><path d="M122 113 L382 192 L296 203Z" fill="url(#${id}light-beam)"/><path d="M718 113 L458 192 L544 203Z" fill="url(#${id}light-beam)"/><path d="M93 326 L358 277 L300 251Z" fill="url(#${id}light-beam)"/><path d="M747 326 L482 277 L540 251Z" fill="url(#${id}light-beam)"/><ellipse cx="${cx}" cy="${cy}" rx="205" ry="94" fill="url(#${id}glow)" opacity=".12"/></g>`;
    }
    out += `<path d="M${cx - bw / 2} 119 L${cx + bw / 2} 119 L${cx + bw / 2 - 7} 145 L${cx - bw / 2 + 7} 145Z" fill="#10171d" stroke="${q}" stroke-width="3"/><path d="M${cx - bw / 2 + 12} 125 H${cx + bw / 2 - 12}" stroke="#ecf4e7" stroke-width="2" opacity=".9"/><text x="${cx}" y="139" fill="${q}" font-family="Arial,sans-serif" font-size="12" font-weight="700" text-anchor="middle">${att.attendance.toLocaleString()} IN ATTENDANCE</text>`;
    for (let i = 0; i < Math.min(12, Math.round(s.suites / 8)); i++) out += `<rect x="${cx - 90 + i * 15}" y="349" width="10" height="8" rx="1" fill="${q}" stroke="#1a242c" stroke-width="1"/>`;
    out += `<rect x="24" y="444" width="792" height="38" rx="10" fill="#0c141d" fill-opacity=".9" stroke="#778790" stroke-opacity=".5"/><text x="44" y="469" fill="#f4f5ee" font-family="Arial,sans-serif" font-size="20" font-weight="700">${esc(s.name)}</text><text x="796" y="468" fill="#b6c4c9" font-family="Arial,sans-serif" font-size="12" text-anchor="end">${esc(s.roof === "open" ? "OPEN AIR" : s.roof === "dome" ? "ENCLOSED DOME" : "RETRACTABLE ROOF")}  ·  ${tiers} SEATING TIERS</text></svg>`;
    return out;
  }
  function chart(s) {
    const pts = [0.2, 0.35, 0.5, 0.65, 0.8].map((wp) => { const r = S.seasonRevenue(s, { winPct: wp }); return { wp, att: r.avgAttendance, rev: r.total }; });
    const cap = S.capacity(s), maxR = Math.max.apply(null, pts.map((p) => p.rev));
    let out = `<svg viewBox="0 0 300 110" width="100%"><text x="4" y="10" fill="#9fb2c8" font-size="9">Avg attendance (bars) & revenue (line) by win %</text>`;
    pts.forEach((p, i) => { const bh = 80 * p.att / cap; out += `<rect x="${20 + i * 55}" y="${98 - bh}" width="30" height="${bh}" fill="#4a7ab5"/><text x="${35 + i * 55}" y="108" fill="#9fb2c8" font-size="8" text-anchor="middle">${Math.round(p.wp * 100)}%</text>`; });
    out += `<polyline fill="none" stroke="#f2c14e" stroke-width="2" points="${pts.map((p, i) => (35 + i * 55) + "," + (98 - 80 * p.rev / maxR)).join(" ")}"/>`;
    return out + "</svg>";
  }
  function leagueChart(league, wps) {
    const rows = S.leagueTable(league, wps); const max = Math.max.apply(null, rows.map((r) => r.capacity));
    return `<table><tr><th>Team</th><th>Cap</th><th>Avg att</th><th>Fill</th><th>dB</th><th>Revenue</th><th>Upg</th></tr>${rows.map((r) =>
      `<tr><td>${r.teamId.toUpperCase()}</td><td><svg width="50" height="8"><rect width="${50 * r.capacity / max}" height="8" fill="#4a7ab5"/></svg> ${(r.capacity / 1000).toFixed(1)}k</td><td>${(r.avgAtt / 1000).toFixed(1)}k</td><td>${Math.round(r.fill * 100)}%</td><td>${r.noiseDb}</td><td>${M(r.revenue)}</td><td>${r.upgrades}</td></tr>`).join("")}</table>`;
  }

  function meter(v) { const col = v >= 65 ? "#2e7d32" : v >= 45 ? "#f2c14e" : "#e07a5f"; return `<div class="afs-meter" title="Fan loyalty/satisfaction (0-100)"><div style="width:${v}%;background:${col}"></div><span>Fan loyalty ${v}/100</span></div>`; }
  function fanPanel(s, wp, att) {
    const d = S.diagnose(s), F = s.fans;
    const tiers = ["upper", "lower", "club"].map((k) => { const t = att.tiers[k]; const col = t.price > t.fair.high ? "#e07a5f" : t.price < t.fair.low ? "#7ec8e3" : "#9fe09f";
      return `<label>${k[0].toUpperCase() + k.slice(1)} $${t.price} <span style="color:${col}">fair $${t.fair.low}-$${t.fair.high}</span> · ${t.sold.toLocaleString()}/${t.seats.toLocaleString()} sold</label>
        <input type="range" min="${Math.round(t.fair.mid * 0.4)}" max="${Math.round(t.fair.mid * 2.2)}" data-price="${k}" value="${t.price}">`; }).join("");
    const alert = d.alert && d.reasons.length ? `<div class="afs-alert" title="${d.reasons.map((r) => r.reason + ": " + r.pct + "% of recent fan losses").join("\n")}">⚠ ${d.message}<br>${d.reasons.map((r) => r.fix.action === "roster" || r.fix.action === "upgrades" ? `<span class="lock">Fix: ${r.fix.label}</span>` : `<button data-fix="${r.fix.action}">${r.fix.label}</button>`).join(" ")}</div>` : "";
    return `${meter(d.loyalty)}${alert}
      <div class="lock">Season-ticket holders ${F.sth.toLocaleString()} · casual ${F.casual.toLocaleString()} · bandwagon ${F.bandwagon.toLocaleString()}${F.seasons && F.seasons.length ? " · last renewal " + Math.round(F.seasons[F.seasons.length - 1].renewal * 100) + "%" : ""}</div>
      <h3 style="margin-top:10px">Ticket pricing</h3>${tiers}
      <div class="lock">Projected/game: ${att.attendance.toLocaleString()} fans (${Math.round(att.fill * 100)}%) · ${M(S.gameRevenue(s, att))} gate</div>
      <button data-fix="setFairPrices">Set fair prices</button>
      <label>Community programs (cash ${M(s.cash)})</label><select data-comm><option value="1000000">$1M</option><option value="2000000" selected>$2M</option><option value="5000000">$5M</option></select><button data-fix="communityInvest">Invest</button>`;
  }
  function mount(el, s, o) {
    o = o || {};
    function render() {
      const wp = o.winPct == null ? 0.5 : o.winPct;
      S.ensureFans(s); const att = S.attendance(s, { winPct: wp }); const rev = S.seasonRevenue(s, { winPct: wp });
      const gd = S.gameDay(s, { winPct: wp, stakes: 0.5, margin: 3 });
      const ups = S.availableUpgrades(s, rev.total, wp); const tier = S.unlockedTier(s, rev.total, wp);
      el.innerHTML = `<div class="afs"><div>
        <h3>Stadium Designer</h3>
        <label>Name</label><input data-k="name" value="${esc(s.name)}">
        <label>Roof</label><select data-k="roof">${opts(S.ROOFS, s.roof)}</select>
        <label>Lighting</label><select data-k="lighting">${opts(LIGHTING, s.lighting || "day")}</select>
        <label>Seating bowl</label><select data-k="bowl">${opts(S.BOWLS, s.bowl)}</select>
        ${fanPanel(s, wp, att)}
        <details><summary>Advanced</summary>
          <label>Surface</label><select data-k="surface">${opts(S.SURFACES, s.surface)}</select>
          <label>Video board</label><select data-k="board">${opts(S.BOARDS, s.board)}</select>
          <label>Luxury suites: ${s.suites} (−40 seats each)</label><input type="range" min="0" max="150" data-k="suites" value="${s.suites}">
          <label>Club seats: ${s.clubSeats}</label><input type="range" min="0" max="12000" step="500" data-k="clubSeats" value="${s.clubSeats}">
          <label><input type="checkbox" data-k="namingRights" ${s.namingRights ? "checked" : ""} style="width:auto"> Sell naming rights</label>
        </details>
        <details open><summary>Upgrades — tier ${tier} unlocked · cash ${M(s.cash)}</summary>
          ${ups.map((u) => `<div class="upg"><span>${esc(u.name)}<br><span class="lock">${u.reason || M(u.cost) + " · " + u.build + " offseason(s)"}</span></span><button data-up="${u.id}" ${u.ok ? "" : "disabled"}>Build</button></div>`).join("")}
          ${s.pending.length ? `<div class="lock">Under construction: ${s.pending.map((p) => p.id + " (" + p.left + ")").join(", ")}</div>` : ""}
        </details></div>
      <div>${svg(s, o, att)}
        <div class="stats"><div class="stat"><b>${att.capacity.toLocaleString()}</b><span>Capacity</span></div><div class="stat"><b>${Math.round(att.fill * 100)}%</b><span>Fill (${att.attendance.toLocaleString()})</span></div>
        <div class="stat"><b>${gd.noise.db} dB</b><span>Crowd noise</span></div><div class="stat"><b>+${gd.homePoints.toFixed(1)}</b><span>HFA pts</span></div>
        <div class="stat"><b>${(gd.noise.falseStartProb * 100).toFixed(1)}%</b><span>Opp false start/snap</span></div><div class="stat"><b>${M(rev.total)}</b><span>Season revenue</span></div>
        <div class="stat"><b>${M(rev.suites + rev.club)}</b><span>Premium</span></div><div class="stat"><b>${S.faAppeal(s)}</b><span>FA appeal</span></div></div>
        ${chart(s)}${o.league ? `<details><summary>League stadium comparison</summary>${leagueChart(o.league, o.winPcts)}</details>` : ""}</div></div>`;
      el.querySelectorAll("[data-k]").forEach((inp) => inp.addEventListener(inp.type === "range" ? "input" : "change", () => {
        const k = inp.dataset.k; s[k] = inp.type === "checkbox" ? inp.checked : inp.type === "range" ? +inp.value : inp.value;
        if (k === "roof" && s.roof !== "open" && !s.built.includes("roofR") && !s.built.includes("roofD") && !o.freeDesign) { /* design mode allows free change pre-season */ }
        o.onChange && o.onChange(s); render();
      }));
      el.querySelectorAll("[data-price]").forEach((inp) => inp.addEventListener("change", () => { const p = {}; p[inp.dataset.price] = +inp.value; S.setPrices(s, p); o.onChange && o.onChange(s); render(); }));
      el.querySelectorAll("[data-fix]").forEach((b) => b.addEventListener("click", () => { const a = b.dataset.fix;
        if (a === "communityInvest") S.investCommunity(s, +el.querySelector("[data-comm]").value); else S.applyFix(s, a); o.onChange && o.onChange(s); render(); }));
      el.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { S.startUpgrade(s, b.dataset.up, rev.total, wp); o.onChange && o.onChange(s); render(); }));
    }
    render(); return { render };
  }
  root.AFAStadiumUI = { mount, svg, chart, leagueChart };
})(window);
