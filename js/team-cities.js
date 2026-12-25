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

  W.AFAMapProject = function (lat, lon) {
    if (lat > 55) {
      return { x: 78 + ((lon + 170) / 30) * 150, y: 430 + ((72 - lat) / 16) * 90, alaska: true };
    }
    return {
      x: 36 + ((lon + 125) / 59) * 860,
      y: 28 + ((49.5 - lat) / 25.5) * 390,
      alaska: false
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
