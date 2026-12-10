// The rest of what comes from the internet, all of it free and without an account:
// VATSIM's online pilots and controllers, rain from the US weather radars, and airport weather. Each is asked for only while a screen wants it.
const { coast, small, smallJson, short, num, EMERGENCY } = require('./sources.js');

const opts = () => ({ redirect: 'error', signal: AbortSignal.timeout(10000) });
const code = (s) => (typeof s === 'string' && /^[A-Z][A-Z0-9]{3}$/.test(s) ? s : '');   // an airport's
const apart = (a, b) => Math.hypot(a.lat - b.lat, (((a.lon - b.lon + 540) % 360) - 180) * Math.cos((a.lat * Math.PI) / 180)) * 60;   // nautical miles

// --- VATSIM: people flying and controlling together online ---
const parseVatsim = (json) => ({
  planes: (Array.isArray(json?.pilots) ? json.pilots.slice(0, 6000) : [])
    .filter((p) => p && Number.isInteger(p.cid) && p.cid > 0 && p.cid < 1e7 && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180)
    .map((p) => ({ id: 'v' + p.cid, call: short(p.callsign), type: short(p.flight_plan?.aircraft_short), lat: p.latitude, lon: p.longitude, alt: num(p.altitude), hdg: num(p.heading), gs: num(p.groundspeed), vs: 0,
      ground: num(p.groundspeed) < 40, em: EMERGENCY[p.transponder], sq: /^[0-7]{4}$/.test(p.transponder) ? p.transponder : '', from: code(p.flight_plan?.departure), to: code(p.flight_plan?.arrival) })),   // nobody's name is kept
  atc: (Array.isArray(json?.controllers) ? json.controllers.slice(0, 3000) : [])
    .filter((c) => c && num(c.facility) > 0 && typeof c.callsign === 'string' && /^1[0-3]\d\.\d{3}$/.test(c.frequency))   // facility 0 only watches
    .map((c) => [c.callsign, c.frequency.replace(/0{1,2}$/, '')]),
});

function vatsim({ place, wanted, get = fetch, log = console.log, tick = 1000, reach = () => 90 }) {
  let all = null, at = 0, nextAt = 0, busy = false, failed = false, follow = null;   // follow: {id, until}
  const EVERY = 15000, WATCH = 60000;   // they make a new list every 15 seconds
  setInterval(async () => {
    if (!wanted() || busy || Date.now() < nextAt) return;
    busy = true; nextAt = Date.now() + EVERY;
    try {
      const r = await get('https://data.vatsim.net/v3/vatsim-data.json', opts());
      if (!r.ok) throw new Error('VATSIM answered ' + r.status);
      const next = parseVatsim(await smallJson(r)), now = Date.now(), was = new Map(all && now - at < 60000 ? all.planes.map((p) => [p.id, p]) : []);
      for (const p of next.planes) { const q = was.get(p.id); if (q) p.vs = Math.round(((p.alt - q.alt) / (now - at)) * 600) * 100; }   // they don't say how fast it's climbing
      all = next; at = now; failed = false;
    } catch (e) {
      if (!failed) log('Could not get VATSIM:', e.message);
      failed = true;
    }
    busy = false;
  }, tick);
  const named = (call) => all && all.planes.find((p) => p.call === call);
  return { name: 'VATSIM', goTo(p) { place = p; follow = null; },
    follow(id) { follow = id ? { id, until: Date.now() + WATCH } : null; },
    async find(call) {
      if (!all) throw new Error('no list yet');
      const p = named(call);
      if (p) follow = { id: p.id, until: Date.now() + WATCH };
      return p ? p.id : null;
    },
    ofType: async (code) => (all ? all.planes.filter((p) => p.type === code) : []),
    route(call) { const p = named(call); return p && p.from && p.to && p.from !== p.to ? [p.from, p.to] : null; },
    atc(id) {   // who is controlling at an airport: [['TWR', '119.1'], ...]. KATL's are ATL_TWR and so on
      const order = ['TWR', 'APP', 'GND', 'DEL', 'DEP'], names = [id, id.replace(/^K/, '')];
      return (all ? all.atc : []).map(([call, hz]) => [call.split('_'), hz]).filter(([c]) => names.includes(c[0]) && order.includes(c.at(-1)))
        .map(([c, hz]) => [c.at(-1), hz]).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).slice(0, 4);
    },
    get() {
      const age = Date.now() - at, old = age > 90000;
      if (failed && (!all || old)) return null;
      if (follow && Date.now() > follow.until) follow = null;
      const planes = all && !old ? all.planes : [], mid = (follow && planes.find((p) => p.id === follow.id)) || place;
      return { place: place.name, own: { lat: place.lat, lon: place.lon, hdg: 0, alt: 0, gs: 0, fixed: true }, planes: planes.filter((p) => apart(p, mid) < reach() + 5).map((p) => coast(p, age / 1000)) };
    } };
}

// Keeps each answer for a while, and hands two askers the same one.
function keep(fetcher, good, bad, most) {
  const kept = new Map();
  return (id, ...rest) => {
    const had = kept.get(id);
    if (had && Date.now() < had.until) return had.answer;
    kept.delete(id);
    if (kept.size >= most) kept.delete(kept.keys().next().value);
    const it = { until: Date.now() + good };
    it.answer = fetcher(...rest).catch(() => { it.until = Date.now() + bad; return null; });
    kept.set(id, it);
    return it.answer;
  };
}

// --- rain: a map tile from the US weather radars, as Iowa State University draws them (public domain) ---
function makeRain({ get = fetch } = {}) {
  const one = keep(async (z, x, y) => {
    const r = await get(`https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${z}/${x}/${y}.png`, opts());
    if (!r.ok) throw new Error('rain answered ' + r.status);
    const png = await small(r, 5e5);
    if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('not a picture');
    return png;
  }, 240000, 30000, 150);
  return async (z, x, y) => ([6, 7, 8].includes(z) && [x, y].every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** z) ? one(`${z}/${x}/${y}`, z, x, y) : null);
}

// --- weather at an airport, from the US government's Aviation Weather Center (public domain) ---
function makeWeather({ get = fetch } = {}) {
  const one = keep(async (id) => {
    const r = await get(`https://aviationweather.gov/api/data/metar?ids=${id}&format=json`, opts());
    if (r.status === 204) return null;               // nothing is measured there
    if (!r.ok) throw new Error('weather answered ' + r.status);
    const m = JSON.parse(await small(r, 1e5))?.[0];
    if (!m || !(Date.now() / 1000 - m.obsTime < 7200)) return null;
    const vis = parseFloat(m.visib);
    return { dir: Number.isFinite(m.wdir) ? String(m.wdir).padStart(3, '0').slice(0, 3) : 'VRB', kt: num(m.wspd), gust: num(m.wgst), vis: Number.isFinite(vis) ? vis : null,
      inches: Number.isFinite(m.altim) ? (m.altim * 0.02953).toFixed(2) : null, temp: Number.isFinite(m.temp) ? Math.round(m.temp) : null };
  }, 240000, 60000, 150);
  return async (id) => (code(id) ? one(id, id) : null);
}

module.exports = { vatsim, parseVatsim, makeRain, makeWeather, apart };
