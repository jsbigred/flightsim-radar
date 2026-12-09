// The map: cuts out the part near a point for the page to draw.

// Long lines in short pieces, each with the box it fits in, so far-off ones can be skipped quickly. A line is [[lat, lon], ...].
function pieces(lines, more = {}) {
  const out = [];
  for (const line of lines) for (let i = 0; i < line.length - 1; i += 40) {
    const pts = line.slice(i, i + 41);
    out.push({ ...more, box: boxOf(pts), pts });
  }
  return out;
}
function boxOf(pts) {
  let s = 90, w = 180, n = -90, e = -180;
  for (const [lat, lon] of pts) { if (lat < s) s = lat; if (lat > n) n = lat; if (lon < w) w = lon; if (lon > e) e = lon; }
  return [s, w, n, e];
}

// The part of a filled outline inside a box, cut along one side of the box at a time.
function clip(ring, [s, w, n, e]) {
  let pts = ring;
  for (const [axis, at, sign] of [[0, s, 1], [0, n, -1], [1, w, 1], [1, e, -1]]) {
    const from = pts, inside = (p) => sign * (p[axis] - at) >= 0;
    pts = [];
    for (let i = 0; i < from.length; i++) {
      const a = from[(i || from.length) - 1], b = from[i];
      if (inside(a) !== inside(b)) { const k = (at - a[axis]) / (b[axis] - a[axis]), p = [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]; p[axis] = at; pts.push(p.map((v) => +v.toFixed(3))); }
      if (inside(b)) pts.push(b);
    }
    if (pts.length < 3) return null;
  }
  return pts;
}

// map.json holds whole outlines; this adds the pieces to draw along their edges.
function prepare(map) {
  const edge = (rings) => rings.map((ring) => ({ box: boxOf(ring), ring }));
  return { ...map, land: edge(map.land), lakes: edge(map.lakes), coast: [...pieces(map.land), ...pieces(map.lakes)] };
}

function nearby(map, lat, lon, deg = 2) {
  const wide = deg / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const dLon = (x) => ((x - lon + 540) % 360) - 180;
  const near = (list) => (list || []).filter(({ box: [s, w, n, e] }) => s < lat + deg && n > lat - deg && (dLon(w) < wide && dLon(e) > -wide)), lines = (list) => near(list).map((c) => c.pts);
  const spots = (list, at) => (list || []).filter((p) => Math.abs(p[at] - lat) < deg && Math.abs(dLon(p[at + 1])) < wide);
  // the box may hang over the date line, where the outlines start again from the other side
  const windows = [-360, 0, 360].map((turn) => [Math.max(-90, lat - deg), lon - wide + turn, Math.min(90, lat + deg), lon + wide + turn]).filter(([, w, , e]) => e > -180 && w < 180);
  const filled = (list) => windows.flatMap((b) => (list || []).filter(({ box: [s, w, n, e] }) => s < b[2] && n > b[0] && w < b[3] && e > b[1]).map(({ ring }) => clip(ring, b)).filter(Boolean));
  return {
    land: filled(map.land), lakes: filled(map.lakes),
    coast: lines(map.coast), borders: lines(map.borders), rivers: lines(map.rivers),
    roads: near(map.roads).map(({ kind, pts }) => [kind, pts]), airspace: near(map.airspace).map(({ kind, pts }) => [kind, pts]),
    runways: spots(map.runways, 1), airports: spots(map.airports, 1),
    cities: spots(map.cities, 3).slice(0, 300).map(([name, , , a, b]) => [name, a, b]),   // the list is biggest first
  };
}

module.exports = { pieces, prepare, nearby, clip };
