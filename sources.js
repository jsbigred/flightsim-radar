// Where the planes come from. Each source has get() -> {own, planes} or null when it has nothing fresh.
// Plane: {id, call, type, lat, lon, alt (ft), hdg (deg true), gs (kt), vs (ft/min), em (emergency code), ground (true if it's on it)}.
const simconnect = require('node-simconnect');

const STALE = 5000;
const F64 = simconnect.SimConnectDataType.FLOAT64;
const FIELDS = [   // order matters: values arrive in this order
  ['lat', 'PLANE LATITUDE', 'degrees'], ['lon', 'PLANE LONGITUDE', 'degrees'], ['alt', 'PLANE ALTITUDE', 'feet'],
  ['hdg', 'PLANE HEADING DEGREES TRUE', 'degrees'], ['gs', 'GROUND VELOCITY', 'knots'],
  ['vs', 'VERTICAL SPEED', 'feet per minute'], ['ground', 'SIM ON GROUND', 'bool'], ['mag', 'PLANE HEADING DEGREES MAGNETIC', 'degrees'],
];
const TEXTS = [['tail', 'ATC ID', 'STRING32'], ['airline', 'ATC AIRLINE', 'STRING64'],
  ['flight', 'ATC FLIGHT NUMBER', 'STRING8'], ['type', 'ATC MODEL', 'STRING64']];

const clean = (s) => String(s || '').replace(/\0.*$/s, '').trim();
// Flight Simulator often answers with a translation key such as "TT:ATCCOM.AC_MODEL_A320.0.text"
const cleanType = (s) => (/AC_MODEL[_ ]?([A-Z0-9]+)/.exec(s) || [, /^TT:|^\$\$/.test(s) ? '' : s])[1].slice(0, 8);
const inMenu = (p) => Math.abs(p.lat) < 0.1 && Math.abs(p.lon) < 0.1;   // both sims park you near 0,0 in menus

function msfs({ remote, retry = 5000, log = console.log } = {}) {
  let own = null, seen = new Map();
  const DEF = 1, REQ_USER = 1, REQ_TRAFFIC = 2, RADIUS = 185000;   // metres; the sim's limit is 200 km

  async function connect() {
    let handle;
    try {
      ({ handle } = await simconnect.open('Flight sim radar', simconnect.Protocol.KittyHawk, remote && { remote }));
    } catch { return void setTimeout(connect, retry); }   // not running
    log('Connected to Microsoft Flight Simulator');
    for (const [, name, unit] of FIELDS) handle.addToDataDefinition(DEF, name, unit, F64);
    for (const [, name, type] of TEXTS) handle.addToDataDefinition(DEF, name, null, simconnect.SimConnectDataType[type]);
    const poll = () => {
      const T = simconnect.SimObjectType;
      handle.requestDataOnSimObjectType(REQ_USER, DEF, 0, T.USER);
      handle.requestDataOnSimObjectType(REQ_TRAFFIC, DEF, RADIUS, T.AIRCRAFT);
      handle.requestDataOnSimObjectType(REQ_TRAFFIC, DEF, RADIUS, T.HELICOPTER);
    };
    const timer = setInterval(poll, 1000);
    poll();
    handle.on('simObjectDataByType', ({ requestID, objectID, outOf, data }) => {
      if (!outOf) return;   // "none found"
      const p = { id: objectID, at: Date.now() };
      for (const [key] of FIELDS) p[key] = data.readFloat64();
      for (const [key, , type] of TEXTS) p[key] = clean(data[type.replace('STRING', 'readString')]());
      p.call = p.flight ? (p.airline + p.flight).replace(/\s/g, '').toUpperCase() : p.tail;
      p.type = cleanType(p.type);
      p.var = p.hdg - p.mag;
      if (requestID === REQ_USER) own = p; else seen.set(objectID, p);
    });
    handle.on('exception', (e) => log('Flight Simulator refused a request, code', e.exception));
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      clearInterval(timer); own = null; seen.clear();
      log('Flight Simulator closed');
      setTimeout(connect, retry);
    };
    handle.on('close', end); handle.on('quit', end); handle.on('error', end);
  }
  connect();
  return { name: 'FLIGHT SIM', get() {
    const now = Date.now();
    if (!own || now - own.at > STALE || inMenu(own)) return null;
    for (const [id, p] of seen) if (now - p.at > STALE) seen.delete(id);
    return { own, planes: [...seen.values()].filter((p) => p.id !== own.id) };
  } };
}

function xplane({ url = 'http://localhost:8086', retry = 5000, log = console.log } = {}) {   // X-Plane 12.1.1 or newer
  const POS = 'sim/flightmodel/position/', TGT = 'sim/cockpit2/tcas/targets/', TP = TGT + 'position/';
  const REFS = { lat: POS + 'latitude', lon: POS + 'longitude', ele: POS + 'elevation', psi: POS + 'true_psi', mag: POS + 'mag_psi', spd: POS + 'groundspeed',
    tLat: TP + 'lat', tLon: TP + 'lon', tEle: TP + 'ele', tPsi: TP + 'psi', tSpd: TP + 'V_msc', tVs: TP + 'vertical_speed',
    tGnd: TP + 'weight_on_wheels', tId: TGT + 'flight_id', tType: TGT + 'icao_type' };
  let ids = null, latest = null;
  const api = async (path) => {
    const r = await fetch(url + '/api/v1/datarefs' + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error('X-Plane answered ' + r.status);
    return (await r.json()).data;
  };
  const FT = 3.28084, KT = 1.94384;
  async function loop() {
    try {
      if (!ids) {
        const found = new Map((await api('?' + Object.values(REFS).map((n) => 'filter[name]=' + n).join('&'))).map((d) => [d.name, d.id]));
        const missing = Object.values(REFS).filter((n) => !found.has(n));
        if (missing.length) throw new Error('X-Plane is missing ' + missing);
        ids = Object.fromEntries(Object.entries(REFS).map(([k, n]) => [k, found.get(n)]));
        log('Connected to X-Plane');
      }
      const v = Object.fromEntries(await Promise.all(Object.entries(ids).map(async ([k, id]) => [k, await api(`/${id}/value`)])));
      const text = (b64, i) => clean(Buffer.from(b64, 'base64').subarray(i * 8, i * 8 + 8).toString('latin1'));
      const own = { id: 0, lat: v.lat, lon: v.lon, alt: v.ele * FT, hdg: v.psi, var: v.psi - v.mag, gs: v.spd * KT, at: Date.now() };
      const planes = v.tLat.map((lat, i) => ({ id: i, lat, lon: v.tLon[i], alt: v.tEle[i] * FT, hdg: v.tPsi[i], gs: v.tSpd[i] * KT,
        vs: v.tVs[i], ground: v.tGnd[i], call: text(v.tId, i), type: text(v.tType, i) }))
        .filter((p, i) => i > 0 && !inMenu(p));   // 0 is the user; empty slots sit at 0,0
      latest = { own, planes };
      setTimeout(loop, 1000);
    } catch {
      if (ids) log('X-Plane closed');
      ids = latest = null;   // ids change every X-Plane session
      setTimeout(loop, retry);
    }
  }
  loop();
  return { name: 'X-PLANE', get: () => (latest && Date.now() - latest.own.at < STALE && !inMenu(latest.own) ? latest : null) };
}

// Move a plane along its heading for dt seconds.
function coast(p, dt) {
  const nm = (p.gs * dt) / 3600, a = (p.hdg * Math.PI) / 180;
  return { ...p, lat: p.lat + (nm * Math.cos(a)) / 60, lon: p.lon + (nm * Math.sin(a)) / 60 / Math.cos((p.lat * Math.PI) / 180) };
}

const EMERGENCY = { 7500: 'HJ', 7600: 'RF', 7700: 'EM' };   // hijack, radio failure, emergency, as controllers see them
const num = (x) => (Number.isFinite(x) ? x : 0), short = (s) => clean(typeof s === 'string' ? s.replace(/\p{C}/gu, '') : '').slice(0, 8);
const parseLive = (json) => (Array.isArray(json?.ac) ? json.ac.slice(0, 1500) : [])
  .filter((a) => a && typeof a.hex === 'string')
  .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lon) && (Number.isFinite(a.alt_baro) || (a.alt_baro === 'ground' && !/^C/.test(a.category))))   // C: trucks and towers
  .map((a) => ({ id: short(a.hex), call: short(a.flight) || short(a.r) || short(a.hex), type: short(a.t), lat: a.lat, lon: a.lon, alt: num(a.alt_baro), ground: a.alt_baro === 'ground', age: Math.max(0, Math.min(30, num(a.seen_pos))), hdg: num(a.track ?? a.true_heading), gs: num(a.gs), vs: num(a.baro_rate), em: EMERGENCY[a.squawk],
    kind: { A1: 'prop', A3: 'jet', A5: 'heavy', A6: 'fighter', A7: 'heli', B1: 'glider' }[a.category] || '', reg: short(a.r), sq: /^[0-7]{4}$/.test(a.squawk) ? a.squawk : '', mil: !!(num(a.dbFlags) & 1), set: num(a.nav_altitude_mcp) }));   // set: the altitude dialled into the autopilot

// Reads an answer from the internet, but never more than 5 MB of it.
async function small(r, most = 5e6) {
  const parts = []; let size = 0;
  for await (const p of r.body) { if ((size += p.length) > most) throw new Error('the feed sent too much'); parts.push(p); }
  return Buffer.concat(parts);
}
const smallJson = async (r) => JSON.parse(await small(r));

// Real aircraft from volunteers with antennas. adsb.fi allows a request a second; adsb.lol, 500 a day, so it only stands in when adsb.fi can't answer.
const FEEDS = [
  { every: 5000, near: (p) => `https://opendata.adsb.fi/api/v3/lat/${p.lat}/lon/${p.lon}/dist/${p.dist || 90}`, flight: (call) => 'https://opendata.adsb.fi/api/v2/callsign/' + call },
  { every: 20000, near: (p) => `https://api.adsb.lol/v2/point/${p.lat}/${p.lon}/${p.dist || 90}`, flight: (call) => 'https://api.adsb.lol/v2/callsign/' + call, type: (t) => 'https://api.adsb.lol/v2/type/' + t },   // only adsb.lol finds a type
];
function makeAsk(get = fetch, gap = 1100) {
  const state = FEEDS.map(() => ({ rest: 0, fails: 0 }));   // rest: leave it alone until then
  let turn = 0;
  return async (kind, what) => {                     // -> {planes, every}
    let why = new Error('the feeds are resting'), empty = null;
    for (const [i, feed] of FEEDS.entries()) {
      const s = state[i];
      if (!feed[kind] || Date.now() < s.rest) continue;
      const now = Date.now(), mine = Math.max(now, turn);   // one at a time, never faster than they allow
      turn = mine + gap;
      if (mine > now) await new Promise((r) => setTimeout(r, mine - now));
      let pause = Math.min(600, 15 * 2 ** s.fails);
      try {
        const r = await get(feed[kind](what), { redirect: 'error', signal: AbortSignal.timeout(8000) });
        if (r.status === 429) pause = Math.max(60, Number(r.headers.get('retry-after')) || 0);
        const none = kind === 'flight' && r.status === 404;
        if (!r.ok && !none) throw new Error('the feed answered ' + r.status);
        const json = none ? { ac: [] } : await smallJson(r);
        if (!Array.isArray(json?.ac)) throw new Error('the feed sent something else');
        const planes = parseLive(json);
        s.fails = 0;
        if (kind !== 'flight' || planes.length) return { planes, every: feed.every };
        empty = { planes, every: feed.every };       // perhaps the other one can hear it
      } catch (e) { why = e; s.fails++; s.rest = Date.now() + pause * 1000; }
    }
    if (empty) return empty;
    throw why;
  };
}
// wanted() keeps it quiet unless someone is watching with no sim running.
function live({ place, wanted, log = console.log, ask = makeAsk(), reach = () => 90 }) {   // place: {lat, lon, name}
  let latest = null, nextAt = 0, failed = false, busy = false, follow = null, foundAt = 0;   // follow: {id, lat, lon, until}, the plane to keep in the middle of the search area
  setInterval(async () => {
    if (follow && Date.now() > follow.until) follow = null;   // nobody is watching it any more
    if (!wanted() || busy || Date.now() < nextAt) return;
    busy = true;
    nextAt = Date.now() + 5000;
    const began = Date.now(), asked = place, chased = follow;
    try {
      const { planes, every } = await ask('near', { ...(chased || place), dist: reach() });
      busy = false;
      if (asked !== place || chased !== follow) return void (nextAt = 0);   // someone searched for another place or plane meanwhile
      nextAt = began + every;
      const prey = chased && planes.find((p) => p.id === chased.id);
      if (prey) Object.assign(chased, { lat: prey.lat, lon: prey.lon });
      latest = { planes, at: Date.now() };
      failed = false;
    } catch (e) {
      if (!failed) log('Could not get real planes:', e.message);
      failed = true;
    }
    busy = false;
  }, 1000);
  const soon = () => { nextAt = Math.min(nextAt, Date.now() + 1000); }, WATCH = 60000;
  return { name: 'REAL PLANES', goTo(p) { place = p; latest = follow = null; soon(); },
  has: (call) => !!latest && latest.planes.some((p) => p.call === call),
  follow(id) {   // the page repeats this while it's following
    if (follow && follow.id === id) return void (follow.until = Date.now() + WATCH);
    const p = latest && latest.planes.find((q) => q.id === id);
    if (!p && !follow) return;
    follow = p ? { id, lat: p.lat, lon: p.lon, until: Date.now() + WATCH } : null;
    soon();
  },
  async ofType(code) {   // every plane of a type, anywhere in the world
    if (Date.now() < foundAt + 1500) throw new Error('too soon');
    foundAt = Date.now();
    return (await ask('type', code)).planes;
  },
  async find(call) {   // a flight anywhere in the world -> its id, or null if it isn't in the air
    if (Date.now() < foundAt + 1500) throw new Error('too soon');
    foundAt = Date.now();
    const { planes } = await ask('flight', call), p = planes.find((q) => !q.ground) || planes[0];
    if (!p) return null;
    follow = { id: p.id, lat: p.lat, lon: p.lon, until: Date.now() + WATCH };
    latest = { planes: [p], at: Date.now() };
    failed = false;
    soon();
    return p.id;
  },
  get() {
    const age = latest ? Date.now() - latest.at : 0;
    const old = age > 90000;
    if (failed && (!latest || old)) return null;
    return { place: place.name, own: { lat: place.lat, lon: place.lon, hdg: 0, alt: 0, gs: 0, fixed: true },
      planes: latest && !old ? latest.planes.map((p) => coast(p, age / 1000 + p.age)) : [] };
  } };
}

module.exports = { msfs, xplane, live, makeAsk, coast, parseLive, cleanType, small, smallJson, short, num, EMERGENCY };
