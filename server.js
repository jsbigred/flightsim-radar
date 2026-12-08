// Flight sim radar: reads the sim on this PC and serves the radar page to iPads on the home network.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), sea = require('node:sea');
const sources = require('./sources.js'), { makeSearch } = require('./places.js');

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

// Coastline pieces and airports near a point.
function nearby(map, lat, lon, deg = 2) {
  const wide = deg / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const dLon = (x) => ((x - lon + 540) % 360) - 180;
  return {
    coast: map.coast.filter(({ box: [s, w, n, e] }) => s < lat + deg && n > lat - deg && (dLon(w) < wide && dLon(e) > -wide)).map((c) => c.pts),
    airports: map.airports.filter(([, a, b]) => Math.abs(a - lat) < deg && Math.abs(dLon(b)) < wide),
  };
}

// Body of a "go to" request: {lat, lon, label}, or {home: true} to go back to the flight. Throws if it isn't one.
function parseGoTo(body) {
  const { lat, lon, label, home } = JSON.parse(body);
  if (home === true) return null;
  if (!(typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && typeof label === 'string' && label)) throw new Error('bad place');
  return { name: label.slice(0, 60), lat, lon };
}

function createServer({ map, snapshot, search = () => [], goTo = () => {}, clients = new Set() }) {
  const pages = { '/': ['index.html', 'text/html; charset=utf-8'], '/icon.png': ['icon.png', 'image/png'] };
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/goto') {
      // insisting on JSON stops other websites from posting here through someone's browser
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return res.writeHead(415).end();
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 1000) req.destroy(); });
      req.on('end', () => {
        let place;
        try { place = parseGoTo(body); } catch { return res.writeHead(400).end(); }
        goTo(place);
        res.writeHead(204).end();
      });
      return;
    }
    if (req.method !== 'GET') return res.writeHead(405).end();
    if (url.pathname === '/search') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(search(url.searchParams.get('q') || '')));
    if (pages[url.pathname]) {
      const [file, type] = pages[url.pathname];
      return res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(asset(file));
    }
    if (url.pathname === '/map') {
      const lat = parseFloat(url.searchParams.get('lat')), lon = parseFloat(url.searchParams.get('lon'));
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return res.writeHead(400).end();
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(nearby(map, lat, lon)));
    }
    if (url.pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const send = () => res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
      const timer = setInterval(send, 1000);
      clients.add(res);
      req.on('close', () => { clearInterval(timer); clients.delete(res); });
      return send();
    }
    res.writeHead(404).end();
  });
}

function main() {
  const config = loadConfig(), clients = new Set();
  const sims = [sources.msfs(), sources.xplane()];
  const simRunning = () => sims.some((s) => s.get());
  let away = false;   // looking at another place in the middle of a flight
  const live = sources.live({ place: config.realPlanesNear, wanted: () => clients.size > 0 && (away || !simRunning()) });
  const goTo = (place) => {
    away = !!place && simRunning();
    if (!place) return;
    live.goTo(place);
    config.realPlanesNear = place;
    try { fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n'); } catch (e) { console.log('Could not remember that place:', e.message); }
  };
  const round = (p) => ({ id: p.id, call: p.call, type: p.type, lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5), alt: Math.round(p.alt), hdg: Math.round(p.hdg), gs: Math.round(p.gs), vs: Math.round(p.vs || 0), fixed: p.fixed, var: Math.round(p.var || 0) });
  const snapshot = () => {
    const flying = simRunning();
    if (!flying) away = false;
    for (const s of away ? [live] : [...sims, live]) {
      const d = s.get();
      if (d) return { source: s.name, place: d.place, flying, own: round(d.own), planes: d.planes.map(round) };
    }
    return { source: null, flying, own: null, planes: [] };
  };
  const map = JSON.parse(asset('map.json'));
  const server = createServer({ map, snapshot, clients, goTo, search: makeSearch(map.cities, map.airports) });
  server.on('error', (e) => fatal(e.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is already in use. Is the radar already running? If not, change "port" in config.json.`) : e));
  server.listen(config.port, () => {
    const ips = Object.entries(os.networkInterfaces()).filter(([n]) => !/vEthernet|VMware|VirtualBox|Tailscale|WSL/i.test(n)).flatMap(([, a]) => a)
      .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
    console.log('\n  FLIGHT SIM RADAR\n\n  On the iPad, open Safari and go to:\n');
    for (const a of ips) console.log(`      http://${a.address}:${config.port}`);
    console.log(`\n  If that address keeps changing, try this one instead:\n\n      http://${os.hostname().toLowerCase()}.local:${config.port}`);
    console.log('\n  RUNNING. Minimize this window while you fly. Close it to stop the radar.\n');
  });
}

function fatal(e) {
  console.error(`\n  ${e.message}\n\n  This window closes in 60 seconds.`);
  setTimeout(() => process.exit(1), 60000);   // a double-clicked window would vanish before anyone could read it
}

if (require.main === module || sea.isSea()) try { main(); } catch (e) { fatal(e); }
module.exports = { createServer, nearby };
