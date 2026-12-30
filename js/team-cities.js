/* Real city coordinates for the 32 AFA clubs. These are public geographic
 * facts, not ratings or stats. Anchorage is drawn in the Alaska inset. */
(function (W) {
  W.AFA_TEAM_CITIES = {
    prov: { city: "Providence", state: "RI", lat: 41.824, lon: -71.4128 },
    hart: { city: "Hartford", state: "CT", lat: 41.7658, lon: -72.6734 },
    alb: { city: "Albany", state: "NY", lat: 42.6526, lon: -73.7562 },
    syr: { city: "Syracuse", state: "NY", lat: 43.0481, lon: -76.1474 },
    sav: { city: "Savannah", state: "GA", lat: 32.0809, lon: -81.0912 },
    chs: { city: "Charleston", state: "SC", lat: 32.7765, lon: -79.9311 },
    wilm: { city: "Wilmington", state: "NC", lat: 34.2257, lon: -77.9447 },
    ral: { city: "Raleigh", state: "NC", lat: 35.7796, lon: -78.6382 },
    ash: { city: "Asheville", state: "NC", lat: 35.5951, lon: -82.5515 },
    knx: { city: "Knoxville", state: "TN", lat: 35.9606, lon: -83.9207 },
    bir: { city: "Birmingham", state: "AL", lat: 33.5186, lon: -86.8104 },
    mob: { city: "Mobile", state: "AL", lat: 30.6954, lon: -88.0399 },
    lou: { city: "Louisville", state: "KY", lat: 38.2527, lon: -85.7585 },
    lex: { city: "Lexington", state: "KY", lat: 38.0406, lon: -84.5037 },
    gso: { city: "Greensboro", state: "NC", lat: 36.0726, lon: -79.792 },
    roc: { city: "Rochester", state: "NY", lat: 43.1566, lon: -77.6088 },
    spk: { city: "Spokane", state: "WA", lat: 47.6588, lon: -117.426 },
    eug: { city: "Eugene", state: "OR", lat: 44.0521, lon: -123.0868 },
    boi: { city: "Boise", state: "ID", lat: 43.615, lon: -116.2023 },
    anc: { city: "Anchorage", state: "AK", lat: 61.2181, lon: -149.9003 },
    tuc: { city: "Tucson", state: "AZ", lat: 32.2226, lon: -110.9747 },
    sfe: { city: "Santa Fe", state: "NM", lat: 35.687, lon: -105.9378 },
    elp: { city: "El Paso", state: "TX", lat: 31.7619, lon: -106.485 },
    ren: { city: "Reno", state: "NV", lat: 39.5296, lon: -119.8138 },
    cos: { city: "Colorado Springs", state: "CO", lat: 38.8339, lon: -104.8214 },
    bil: { city: "Billings", state: "MT", lat: 45.7833, lon: -108.5007 },
    far: { city: "Fargo", state: "ND", lat: 46.8772, lon: -96.7898 },
    sxf: { city: "Sioux Falls", state: "SD", lat: 43.5446, lon: -96.7311 },
    fre: { city: "Fresno", state: "CA", lat: 36.7378, lon: -119.7871 },
    bak: { city: "Bakersfield", state: "CA", lat: 35.3733, lon: -119.0187 },
    oma: { city: "Omaha", state: "NE", lat: 41.2565, lon: -95.9345 },
    dsm: { city: "Des Moines", state: "IA", lat: 41.5868, lon: -93.625 }
  };

  // Same Albers USA layout used to draw assets/usa-map.svg. Keeping the
  // projection here means city dots and state borders cannot drift apart.
  var RAD = Math.PI / 180;
  function conicRaw(phi0, phi1) {
    var sy0 = Math.sin(phi0);
    var n = (sy0 + Math.sin(phi1)) / 2;
    var c = 1 + sy0 * (2 * n - sy0);
    var r0 = Math.sqrt(c) / n;
    return function (lambda, phi) {
      var r = Math.sqrt(c - 2 * n * Math.sin(phi)) / n;
      return [r * Math.sin(lambda * n), r0 - r * Math.cos(lambda * n)];
    };
  }
  function makeProjection(parallels, rotate, center, scale, translate) {
    var raw = conicRaw(parallels[0] * RAD, parallels[1] * RAD);
    var c = raw(center[0] * RAD, center[1] * RAD);
    return function (lon, lat) {
      var lambda = lon * RAD + rotate * RAD;
      var phi = lat * RAD;
      if (Math.abs(lambda) > Math.PI) lambda -= Math.round(lambda / (2 * Math.PI)) * 2 * Math.PI;
      var p = raw(lambda, phi);
      return [translate[0] + scale * (p[0] - c[0]), translate[1] - scale * (p[1] - c[1])];
    };
  }
  var lower48 = makeProjection([29.5, 45.5], 96, [-0.6, 38.7], 1070, [480, 250]);
  var alaska = makeProjection([55, 65], 154, [-2, 58.5], 1070 * 0.35, [480 - 0.307 * 1070, 250 + 0.201 * 1070]);
  var hawaii = makeProjection([8, 18], 157, [-3, 19.9], 1070, [480 - 0.205 * 1070, 250 + 0.212 * 1070]);

  W.AFA_MAP_VIEW = { width: 900, height: 530 };
  W.AFAMapProject = function (lat, lon) {
    var isAlaska = lat > 50 && lon < -130;
    var isHawaii = lat < 25 && lon < -150;
    var point = isAlaska ? alaska(lon, lat) : (isHawaii ? hawaii(lon, lat) : lower48(lon, lat));
    return { x: point[0], y: point[1], alaska: isAlaska, hawaii: isHawaii };
  };
})(typeof window !== "undefined" ? window : globalThis);
