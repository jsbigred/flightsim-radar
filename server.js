// Flight sim radar: reads the sim on this PC and serves the radar page to iPads on the home network.
const crypto = require('node:crypto'), fs = require('node:fs'), http = require('node:http'), net = require('node:net'), os = require('node:os'), path = require('node:path'), sea = require('node:sea'), { styleText: paint } = require('node:util');   // paint: colors only in a real window
const sources = require('./sources.js'), online = require('./online.js'), { makeSearch } = require('./places.js'), { makeDetails, flightCall, kindOf, typeSearch } = require('./planes.js'), { prepare, nearby } = require('./map.js');

const asset = (name) => (sea.isSea() ? Buffer.from(sea.getRawAsset(name)) : fs.readFileSync(path.join(__dirname, 'public', name)));

const file = path.join(sea.isSea() ? path.dirname(process.execPath) : __dirname, 'config.json');
function loadConfig() {
  const base = { port: 8080, realPlanesNear: { name: 'Atlanta, GA', lat: 33.6407, lon: -84.4277 } };   // until someone searches for a place
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(base, null, 2) + '\n');
  let c;
  try { c = { ...base, ...JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) }; } catch { throw new Error(`config.json has a typo in it. Fix it or delete it: ${file}`); }
  const { lat, lon } = c.realPlanesNear || {};
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error('config.json: realPlanesNear needs lat and lon numbers');
  if (!(Number.isInteger(c.port) && c.port > 0 && c.port < 65536)) throw new Error('config.json: port must be a number from 1 to 65535');
  return c;
}

// Body of a "go to" request: {lat, lon, label}, or {home: true} to go back to the flight. Throws if it isn't one.
function parseGoTo(body) {
  const { lat, lon, label, home } = JSON.parse(body);
  if (home === true) return null;
  if (!(typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && typeof label === 'string' && label)) throw new Error('bad place');
  return { name: label.replace(/\p{C}/gu, '').slice(0, 60), lat, lon };
}

// Only devices in the house may connect, even if the router is ever set to let the internet in.
const house = new net.BlockList();
for (const [ip, bits] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]]) house.addSubnet(ip, bits);
const isHome = (ip) => net.isIPv4(ip || '') && house.check(ip);

// A website can point its own name at this PC and then read the radar through a visitor's browser. Turning away names that aren't ours stops it.
const ME = os.hostname().toLowerCase(), NAMES = new Set(['localhost', ME, ME + '.local', ME + '.lan', ME + '.home']);
const isOurs = (host) => { const name = (host || '').toLowerCase().replace(/:\d+$/, ''); return isHome(name) || NAMES.has(name); };

const PAGE = asset('index.html').toString().replace(/\r\n/g, '\n');
const hash = (tag) => `'sha256-${crypto.createHash('sha256').update(new RegExp(`<${tag}>([^]*?)</${tag}>`).exec(PAGE)[1]).digest('base64')}'`;
const SAFE = {   // the browser runs only the script and style we shipped, loads only from here, and shows the page in no other site
  'content-security-policy': `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin',
};
const MAX_SCREENS = 8;

// Body of a "follow" request: {id} of a plane on the scope, {id: null} to stop, or {flight} to find one by its number. Throws if it isn't one.
function parseFollow(body) {
  const { id, flight, vatsim: v } = JSON.parse(body), vatsim = v === true;
  if (id === null || (typeof id === 'string' && /^~?[0-9a-z]{1,8}$/i.test(id))) return { id, vatsim };
  if (typeof flight === 'string' && flightCall(flight)) return { flight: flightCall(flight), vatsim };
  throw new Error('bad plane');
}

function createServer({ map, snapshot, search = () => [], goTo = () => {}, follow = () => {}, details = () => ({}), rain = async () => null, weather = async () => null, ofType = async () => [], clients = new Set() }) {
  const pages = { '/': [PAGE, 'text/html; charset=utf-8'], '/icon.png': [asset('icon.png'), 'image/png'] };
  const server = http.createServer({ maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 15000, connectionsCheckingInterval: 5000 }, (req, res) => {
    for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
    if (!isOurs(req.headers.host)) return res.writeHead(403, { 'content-type': 'text/plain' }).end('Use the address shown in the radar window on the PC.');
    const url = URL.parse(req.url, 'http://x');
    if (!url || !req.url.startsWith('/')) return res.writeHead(400).end();
    if (req.method === 'POST' && (url.pathname === '/goto' || url.pathname === '/follow')) {
      // other websites can't post here through someone's browser: the sender must be our own page, and it must be JSON
      const from = req.headers.origin;
      if (from && from.toLowerCase() !== 'http://' + req.headers.host.toLowerCase()) return res.writeHead(403).end();
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return res.writeHead(415).end();
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 1000) req.destroy(); });
      req.on('end', async () => {
        let what;
        try { what = (url.pathname === '/goto' ? parseGoTo : parseFollow)(body); } catch { return res.writeHead(400).end(); }
        if (url.pathname === '/goto') { goTo(what); return res.writeHead(204).end(); }
        try {
          const id = await follow(what);
          if (what.flight) res.writeHead(id ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify({ id })); else res.writeHead(204).end();
        } catch { res.writeHead(502).end(); }
      });
      return;
    }
    if (req.method !== 'GET') return res.writeHead(405).end();
    if (url.pathname === '/types') {                 // the nearest planes of a type that are flying, nearest the place being looked at
      const code = (url.searchParams.get('code') || '').toUpperCase(), lat = parseFloat(url.searchParams.get('lat')), lon = parseFloat(url.searchParams.get('lon'));
      if (!/^[A-Z0-9]{2,4}$/.test(code) || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return res.writeHead(400).end();
      ofType(code, url.searchParams.has('vatsim'), { lat, lon }).then((d) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(d)), () => res.writeHead(502).end());
      return;
    }
    if (url.pathname === '/search') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(search((url.searchParams.get('q') || '').slice(0, 100))));
    if (Object.hasOwn(pages, url.pathname)) {
      const [body, type] = pages[url.pathname];
      return res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(body);
    }
    if (url.pathname === '/map') {
      const lat = parseFloat(url.searchParams.get('lat')), lon = parseFloat(url.searchParams.get('lon'));
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return res.writeHead(400).end();
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(nearby(map, lat, lon, Math.min(6, Math.max(1, parseFloat(url.searchParams.get('deg')) || 2)))));
    }
    if (url.pathname === '/plane') {
      const [call, type] = ['call', 'type'].map((k) => (url.searchParams.get(k) || '').slice(0, 10).toUpperCase());
      Promise.resolve(details(call, type, url.searchParams.has('vatsim'))).then((d) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(d)), () => res.writeHead(502).end());
      return;
    }
    if (url.pathname === '/rain') {                  // a piece of the weather radars' picture
      const spot = ['z', 'x', 'y'].map((k) => url.searchParams.get(k) || '');
      if (!spot.every((s) => /^\d{1,3}$/.test(s))) return res.writeHead(400).end();
      rain(...spot.map(Number)).then((png) => (png ? res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=240' }).end(png) : res.writeHead(404).end()), () => res.writeHead(502).end());
      return;
    }
    if (url.pathname === '/weather') {
      const id = url.searchParams.get('id') || '';
      if (!/^[A-Z0-9-]{2,8}$/.test(id)) return res.writeHead(400).end();
      weather(id, url.searchParams.has('vatsim')).then((d) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(d)), () => res.writeHead(502).end());
      return;
    }
    if (url.pathname === '/events') {
      const vatsim = url.searchParams.has('vatsim');
      if (clients.size >= MAX_SCREENS) return res.writeHead(503).end();
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const send = () => (res.writableLength > 1e6 ? res.destroy() : res.write(`data: ${JSON.stringify(snapshot(vatsim))}\n\n`));   // a stuck iPad must not pile up data here
      const timer = setInterval(send, 1000);
      res.vatsim = vatsim; res.far = url.searchParams.has('far');
      clients.add(res);
      req.on('close', () => { clearInterval(timer); clients.delete(res); });
      return send();
    }
    res.writeHead(404).end();
  });
  server.maxConnections = 64;
  server.on('connection', (s) => { if (!isHome(s.remoteAddress)) s.destroy(); });
  return server;
}

function main() {
  process.title = 'Flight Sim Radar';                 // the window's title, instead of the program's path
  if (process.platform !== 'win32' && process.stdout.isTTY) process.stdout.write('\x1b]0;Flight Sim Radar\x07');   // the Mac's Terminal
  const config = loadConfig(), clients = new Set();
  const sims = process.platform === 'win32' ? [sources.msfs(), sources.xplane()] : [sources.xplane()];   // Microsoft's sim is Windows only
  const simRunning = () => sims.some((s) => s.get());
  let away = false;   // looking at another place in the middle of a flight
  const reach = () => ([...clients].some((c) => c.far) ? 250 : 90);   // miles round the place: wider while a screen is zoomed out past 60
  const live = sources.live({ place: config.realPlanesNear, wanted: () => watched(false), reach });
  const vatsim = online.vatsim({ place: config.realPlanesNear, wanted: () => watched(true), reach });
  const watched = (v) => (away || !simRunning()) && [...clients].some((c) => c.vatsim === v);
  const goTo = (place) => {
    away = !!place && simRunning();
    if (!place) return;
    live.goTo(place); vatsim.goTo(place);
    config.realPlanesNear = place;
    try { fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n'); } catch (e) { console.log(paint('yellow', '  Could not remember that place: ' + e.message)); }
  };
  const follow = async ({ id, flight, vatsim: v }) => {
    const net = v ? vatsim : live;
    if (!flight) return net.follow(id);
    const found = await net.find(flight);
    if (found) away = simRunning();   // leave the flight on the scope to go and look at this one
    return found;
  };
  const round = (p) => ({ id: p.id, call: p.call, type: p.type, lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5), alt: Math.round(p.alt), hdg: Math.round(p.hdg), gs: Math.round(p.gs), vs: Math.round(p.vs || 0), em: p.em, fixed: p.fixed, var: Math.round(p.var || 0),
    kind: kindOf(p.type) || p.kind || undefined, reg: p.reg || undefined, sq: p.sq || undefined, mil: p.mil || undefined, ground: !!p.ground || undefined, set: p.set || undefined });
  const look = makeDetails();
  const snapshot = (v) => {
    const flying = simRunning();
    if (!flying) away = false;
    const net = v ? vatsim : live;
    for (const s of away ? [net] : [...sims, net]) {
      const d = s.get();
      if (d) return { source: s.name, place: d.place, flying, own: round(d.own), planes: d.planes.map(round) };
    }
    return { source: null, flying, own: null, planes: [] };
  };
  const map = prepare(JSON.parse(asset('map.json')));
  const airports = new Map(map.airports.map(([code, lat, lon]) => [code, { code, city: code, lat, lon }]));
  const details = async (call, type, v) => {
    const real = !v && (away || !simRunning()) && live.has(call), d = await look(call, type, real), route = v && vatsim.route(call)?.map((c) => airports.get(c));   // nothing is asked about a sim's planes
    return route && route.every(Boolean) ? { ...d, route } : d;
  };
  const report = online.makeWeather(), weather = async (id, v) => ({ ...(await report(id)), atc: v ? vatsim.atc(id) : [] });
  const ofType = async (code, v, at) => {
    const all = (await (v ? vatsim : live).ofType(code)).filter((p) => !p.ground && flightCall(p.call || '') && Number.isFinite(p.lat));
    return { count: all.length, planes: all.map((p) => ({ call: p.call, nm: Math.round(online.apart(p, at)), alt: Math.round(p.alt) })).sort((a, b) => a.nm - b.nm).slice(0, 3) };
  };
  const places = makeSearch(map.cities, map.airports), search = (q) => [...typeSearch(q).map((t) => ({ label: `Type ${t.code}, ${t.name}`, type: t.code })), ...places(q)];
  const server = createServer({ map, snapshot, clients, goTo, follow, details, weather, ofType, rain: online.makeRain(), search });
  server.on('error', (e) => fatal(e.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is already in use. Is the radar already running? If not, change "port" in config.json.`) : e));
  const alone = config.onlyThisComputer === true;   // the Mac version starts out this way: no iPad, and nobody else on the network can see it
  server.listen(config.port, alone ? '127.0.0.1' : '0.0.0.0', () => {   // not IPv6, whose addresses are often reachable from the internet
    const ips = Object.entries(os.networkInterfaces()).filter(([n]) => !/vEthernet|VMware|VirtualBox|Tailscale|WSL/i.test(n)).flatMap(([, a]) => a)
      .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
    const title = `\n  ${paint(['bold', 'greenBright'], 'FLIGHT SIM RADAR')} ${paint('green', version)}\n  ${paint('gray', 'Help and updates:')} ${paint('cyan', REPO)}\n`, url = (u) => '      ' + paint(['bold', 'cyanBright'], u);
    const running = (s) => `\n  ${paint(['bold', 'greenBright'], 'RUNNING.')} ${s}\n`;
    setTimeout(checkForUpdate, 3000);                 // after the address is up, so it's the last thing in the window
    setInterval(checkForUpdate, 6 * 3600000).unref();
    if (alone) return console.log(`${title}\n  Open in your browser:\n\n${url(`http://localhost:${config.port}`)}\n${running('Close this window to stop the radar.')}`);
    console.log(`${title}\n  On the iPad, open Safari and go to:\n`);
    for (const a of ips) console.log(url(`http://${a.address}:${config.port}`));
    console.log(`\n  If that address keeps changing, try this one instead:\n\n${url(`http://${os.hostname().toLowerCase()}.local:${config.port}`)}`);
    console.log(running('Minimize this window while you fly. Close it to stop the radar.'));
  });
}

// Asks GitHub which version is newest, and says so in the window. Nothing about this computer is sent.
const { version } = require('./package.json'), REPO = 'https://github.com/jsbigred/flightsim-radar';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
let told = '';
async function checkForUpdate() {
  try {
    const r = await fetch('https://api.github.com/repos/jsbigred/flightsim-radar/releases/latest', { headers: { 'user-agent': 'flight-sim-radar' }, redirect: 'error', signal: AbortSignal.timeout(10000) });
    const tag = r.ok ? String((await sources.smallJson(r)).tag_name || '').replace(/^v/, '') : '';
    if (!/^\d+\.\d+\.\d+$/.test(tag) || tag === told) return;
    told = tag;
    console.log(newer(tag, version) ? `  ${paint(['bold', 'black', 'bgYellowBright'], ' UPDATE ')} ${paint(['bold', 'yellowBright'], `Version ${tag} is out (you have ${version}). Get it here:`)}\n\n      ${paint(['bold', 'cyanBright'], REPO + '/releases/latest')}\n` : paint('gray', '  Up to date.\n'));
  } catch {}                                         // no internet, or GitHub busy: try again later
}

function fatal(e) {
  console.error(`\n  ${paint(['bold', 'redBright'], e.message, { stream: process.stderr })}\n\n  This window closes in 60 seconds.`);
  setTimeout(() => process.exit(1), 60000);   // a double-clicked window would vanish before anyone could read it
}

// node-simconnect lets one slip out when a SimConnect.cfg on the PC is broken; that must not stop the radar
if (require.main === module || sea.isSea()) process.on('unhandledRejection', (e) => console.log(paint('yellow', '  Could not reach the sim: ' + e.message)));
if (require.main === module || sea.isSea()) try { main(); } catch (e) { fatal(e); }
module.exports = { createServer, nearby, isHome, isOurs, newer };
