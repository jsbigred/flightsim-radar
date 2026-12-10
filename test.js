// Stand-in simulators: a fake SimConnect server and a fake X-Plane web API. Run: npm test
const test = require('node:test'), assert = require('node:assert'), net = require('node:net'), http = require('node:http');
const sources = require('./sources.js'), online = require('./online.js');
const { createServer, isHome, isOurs, newer } = require('./server.js'), { nearby, clip } = require('./map.js'), { makeDetails, flightCall, kindOf, typeSearch } = require('./planes.js');
const { makeSearch } = require('./places.js');

const quiet = () => {};
const until = async (fn) => { for (let i = 0; i < 60; i++) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timed out'); };
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));


function packet(id, body) {
  const head = Buffer.alloc(12);
  [12 + body.length, 4, id].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  return Buffer.concat([head, body]);
}
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
const f64 = (...v) => { const b = Buffer.alloc(v.length * 8); v.forEach((x, i) => b.writeDoubleLE(x, i * 8)); return b; };
const str = (s, n) => { const b = Buffer.alloc(n); b.write(s); return b; };
const plane = (req, obj, nums, tail, airline, flight, type) =>
  packet(9, Buffer.concat([u32(req, obj, 1, 0, 1, 3, 11), f64(...nums), str(tail, 32), str(airline, 64), str(flight, 8), str(type, 64)]));

function fakeMsfs(state) {
  return net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    state.sock = sock;
    sock.on('error', quiet);
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 16 && buf.length >= buf.readUInt32LE(0)) {
        const p = buf.subarray(0, buf.readUInt32LE(0));
        buf = buf.subarray(p.length);
        const type = p.readUInt32LE(8) & 0xffff;
        if (type === 1) sock.write(packet(2, Buffer.concat([str('Fake', 256), u32(12, 0, 0, 0, 0, 0, 0, 0, 0, 0)])));
        if (type === 0x0f) {
          const req = p.readUInt32LE(16), kind = p.readUInt32LE(28);
          if (kind === 0) sock.write(plane(req, 1, state.own, 'N1TEST', '', '', 'TT:ATCCOM.AC_MODEL_C172.0.text'));
          if (kind === 2) for (const a of state.traffic) sock.write(plane(req, ...a));
        }
      }
    });
  });
}

test('Microsoft Flight Simulator: own plane, traffic, ground and menu filtering, reconnect', async () => {
  const state = { own: [40.5, -73.5, 5000, 90, 120, 0, 0, 103], traffic: [
    [1, [40.5, -73.5, 5000, 90, 120, 0, 0, 103], 'N1TEST', '', '', 'C172'],              // the user again: must not show twice
    [7, [40.6, -73.6, 9000, 180, 250, -1200, 0, 193], 'N900DL', 'Delta', '1173', 'TT:ATCCOM.AC_MODEL_A320.0.text'],
    [8, [40.61, -73.61, 13, 0, 0, 0, 1, 13], 'N2GND', '', '', 'B738'] ] };                // parked
  const srv = fakeMsfs(state), port = await listen(srv);
  const src = sources.msfs({ remote: { host: '127.0.0.1', port }, retry: 200, log: quiet });
  const d = await until(() => src.get()?.planes.length && src.get());
  assert.equal(d.own.lat, 40.5);
  assert.equal(d.own.var, -13);                                                       // 13 degrees west
  assert.deepEqual(d.planes.map((p) => [p.id, p.call, p.type, p.alt, p.hdg, p.gs, p.vs, !!p.ground]), [[7, 'DELTA1173', 'A320', 9000, 180, 250, -1200, false], [8, 'N2GND', 'B738', 13, 0, 0, 0, true]]);
  state.own = [0.0004, 0.014, 0, 0, 0, 0, 1, 0];
  await until(() => src.get() === null);                                              // main menu
  state.own = [41, -73, 5000, 90, 120, 0, 0, 103];
  state.sock.destroy();                                                               // sim restarts
  await until(() => src.get()?.own.lat === 41);
  state.sock.destroy(); srv.close();
});

test('X-Plane: own plane, traffic, and recovery when ids change', async () => {
  const arr = (...v) => [...v, ...Array(64 - v.length).fill(0)];
  const bytes = (...v) => Buffer.concat([...v.map((s) => str(s, 8)), Buffer.alloc(512 - v.length * 8)]).toString('base64');
  const P = 'sim/flightmodel/position/', T = 'sim/cockpit2/tcas/targets/';
  const vals = { [P + 'latitude']: 47.4, [P + 'longitude']: -122.3, [P + 'elevation']: 1000, [P + 'true_psi']: 45, [P + 'mag_psi']: 30, [P + 'groundspeed']: 100,
    [T + 'position/lat']: arr(47.4, 47.5, 47.6), [T + 'position/lon']: arr(-122.3, -122.4, -122.5), [T + 'position/ele']: arr(1000, 2000, 100),
    [T + 'position/psi']: arr(45, 270, 0), [T + 'position/V_msc']: arr(100, 200, 0), [T + 'position/vertical_speed']: arr(0, 500, 0),
    [T + 'position/weight_on_wheels']: arr(0, 0, 1), [T + 'flight_id']: bytes('ME', 'ASA12', 'GND'), [T + 'icao_type']: bytes('C172', 'B738', 'A320') };
  let base = 100;
  const names = Object.keys(vals);
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), m = /^\/api\/v1\/datarefs\/(\d+)\/value$/.exec(u.pathname);
    const name = m && names[m[1] - base];
    const data = m ? vals[name] : u.searchParams.getAll('filter[name]').sort().map((n) => ({ id: base + names.indexOf(n), name: n }));
    if (data === undefined || q.headers.accept !== 'application/json') return r.writeHead(404).end('{}');
    r.end(JSON.stringify({ data }));
  });
  const src = sources.xplane({ url: 'http://127.0.0.1:' + await listen(srv), retry: 100, log: quiet });
  const d = await until(() => src.get());
  assert.equal(Math.round(d.own.alt), 3281);
  assert.equal(d.own.var, 15);
  assert.deepEqual(d.planes.map((p) => [p.call, p.type, Math.round(p.alt), p.hdg, Math.round(p.gs), p.vs, !!p.ground]), [['ASA12', 'B738', 6562, 270, 389, 500, false], ['GND', 'A320', 328, 0, 0, 0, true]]);
  base = 900; vals[P + 'latitude'] = 48;                                             // new X-Plane session, new ids
  await until(() => src.get()?.own.lat === 48);
  srv.closeAllConnections(); srv.close();
});

test('real planes: position-less aircraft and airport trucks dropped, coasting goes the right way', () => {
  const got = sources.parseLive({ ac: [{ hex: 'a', flight: 'DAL1 ', t: 'B712', lat: 33, lon: -84, alt_baro: 5000, gs: 360, track: 90, squawk: '7700' }, { hex: 'b', lat: 33, lon: -84, alt_baro: 'ground', true_heading: 90 }, { hex: 'c', alt_baro: 100 }, { hex: 'd', lat: 33, lon: -84, alt_baro: 'ground', category: 'C1' }] });
  assert.deepEqual(got.map((p) => [p.id, p.call, p.em, p.ground, p.alt]), [['a', 'DAL1', 'EM', false, 5000], ['b', 'b', undefined, true, 0]]);
  const c = sources.coast(got[0], 60);                                               // 6 nm east
  assert.ok(Math.abs(c.lat - 33) < 1e-9 && Math.abs((c.lon + 84) * 60 * Math.cos((33 * Math.PI) / 180) - 6) < 0.01);
});

test('real planes: the second feed stands in for the first', async () => {
  const asked = [], host = (u) => new URL(u).host;
  let sick = 429;
  const ask = sources.makeAsk(async (u) => { asked.push(host(u)); return host(u) === 'opendata.adsb.fi' && sick ? new Response('', { status: sick }) : new Response('{"ac":[{"hex":"a","lat":1,"lon":1,"alt_baro":900}]}'); }, 0);
  const got = await ask('near', { lat: 1, lon: 1 });
  assert.deepEqual([got.every, got.planes.length, asked], [20000, 1, ['opendata.adsb.fi', 'api.adsb.lol']]);
  await ask('near', { lat: 1, lon: 1 });                                             // the first is left alone for a while
  assert.deepEqual(asked.slice(2), ['api.adsb.lol']);
  const fine = await sources.makeAsk(async () => new Response('{"ac":[]}'), 0)('near', { lat: 1, lon: 1 });
  const wide = []; await sources.makeAsk(async (u) => { wide.push(u); return new Response('{"ac":[]}'); }, 0)('near', { lat: 1, lon: 2, dist: 250 });
  assert.match(wide[0], /lat\/1\/lon\/2\/dist\/250$/);   // zoomed out: 250 miles round
  assert.deepEqual(fine, { planes: [], every: 5000 });
  assert.deepEqual((await sources.makeAsk(async () => new Response('', { status: 404 }), 0)('flight', 'DAL1')).planes, []);
  for (const body of ['junk', 'null', '{"ac":5}']) await assert.rejects(sources.makeAsk(async () => new Response(body), 0)('near', { lat: 1, lon: 1 }));
});

test('VATSIM: pilots near the place, their routes, and who is controlling', async () => {
  const pilot = { cid: 1234567, name: 'Somebody Real', callsign: 'DAL1', latitude: 33, longitude: -84, altitude: 30000, groundspeed: 400, heading: 90, transponder: '7700', flight_plan: { aircraft_short: 'B738', departure: 'KATL', arrival: 'KJFK' } };
  const list = { pilots: [pilot, { ...pilot, cid: 2, callsign: 'FAR1', latitude: 50 }, { ...pilot, cid: 'x' }, { ...pilot, cid: 3, latitude: 'x' }, null],
    controllers: [{ callsign: 'ATL_GND', frequency: '121.900', facility: 3 }, { callsign: 'ATL_N_TWR', frequency: '119.100', facility: 4 }, { callsign: 'ATL_OBS', frequency: '199.998', facility: 0 }, { callsign: 'JFK_TWR', frequency: '119.100', facility: 4 }, null] };
  const src = online.vatsim({ place: { name: 'T', lat: 33, lon: -84 }, wanted: () => true, get: async () => new Response(JSON.stringify(list)), tick: 5 });
  await until(() => src.get().planes.length);
  const [p, ...more] = src.get().planes;
  assert.deepEqual([p.id, p.call, p.type, p.em, p.ground, more.length, JSON.stringify(p).includes('Somebody')], ['v1234567', 'DAL1', 'B738', 'EM', false, 0, false]);
  assert.deepEqual([src.route('DAL1'), src.route('NOPE'), src.atc('KATL'), src.atc('KCLT')], [['KATL', 'KJFK'], undefined, [['TWR', '119.1'], ['GND', '121.9']], []]);
  assert.equal(await src.find('FAR1'), 'v2');
  assert.deepEqual(src.get().planes.map((q) => q.call), ['FAR1']);                   // following it, so the planes are the ones round it
  for (const junk of [null, {}, { pilots: 'x', controllers: 5 }, []]) assert.deepEqual(online.parseVatsim(junk), { planes: [], atc: [] });
});

test('rain and airport weather: asked once, checked, and never fatal', async () => {
  const asked = [], png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]), rain = online.makeRain({ get: async (u) => { asked.push(u); return new Response(u.endsWith('/1.png') ? 'junk' : png); } });
  assert.deepEqual([...await rain(8, 3, 2)], [...png]); await rain(8, 3, 2);
  assert.equal(asked.length, 1);
  assert.equal(await rain(8, 3, 1), null);
  for (const bad of [[9, 1, 1], [8, 256, 1], [8, -1, 1], [8, 1.5, 1], [NaN, 1, 1]]) assert.equal(await rain(...bad), null);
  assert.equal(asked.length, 2);
  const metar = { obsTime: Date.now() / 1000 - 600, wdir: 90, wspd: 14, wgst: 22, visib: '10+', altim: 1022.4, temp: 11.7 }, weather = (body, status = 200) => online.makeWeather({ get: async () => new Response(body, { status }) })('KATL');
  assert.deepEqual(await weather(JSON.stringify([metar])), { dir: '090', kt: 14, gust: 22, vis: 10, inches: '30.19', temp: 12 });
  assert.deepEqual(await weather(JSON.stringify([{ ...metar, wdir: 'VRB', wgst: null, visib: undefined, altim: 'x', temp: null }])), { dir: 'VRB', kt: 14, gust: 0, vis: null, inches: null, temp: null });
  for (const [body, status] of [['junk'], ['[]'], ['null'], ['x', 500], [null, 204], [JSON.stringify([{ ...metar, obsTime: 5 }])]]) assert.equal(await weather(body, status), null);
  assert.equal(await online.makeWeather({ get: async () => assert.fail('asked') })('../x'), null);
});

test('map lookup works near the date line', () => {
  const map = { airspace: [{ kind: 'B', box: [50, -179.9, 51, -179], pts: [3] }, { kind: 'D', box: [50, 0, 51, 1], pts: [4] }], borders: [], runways: [['A', 50, -179.5, 50, -179.4], ['B', 50, 10, 50, 10.1]], coast: [{ box: [50, 179, 51, 179.9], pts: [1] }, { box: [50, 0, 51, 1], pts: [2] }], airports: [['A', 50, -179.5, 1], ['B', 50, 10, 1]] };
  assert.deepEqual(nearby(map, 50.5, -179.8), { land: [], lakes: [], coast: [[1]], borders: [], rivers: [], roads: [], cities: [], airspace: [['B', [3]]], runways: [['A', 50, -179.5, 50, -179.4]], airports: [['A', 50, -179.5, 1]] });
});

test('map outlines are cut to the piece in view', () => {
  const square = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]], area = (r) => Math.abs(r.reduce((a, [y, x], i) => { const [v, u] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2);
  assert.equal(area(clip(square, [2, 2, 4, 4])), 4);     // a view all inside the land is all land
  assert.equal(area(clip(square, [-1, -1, 1, 1])), 1);   // a corner
  assert.equal(clip(square, [20, 20, 30, 30]), null);
  const land = [{ box: [0, 0, 10, 10], ring: square }, { box: [0, 170, 10, 180], ring: square.map(([y, x]) => [y, x + 170]) }];
  assert.equal(nearby({ land }, 5, -179.5).land.length, 1);   // seen across the date line
  assert.equal(nearby({ land }, 5, 100).land.length, 0);
});

test('place search: city, city and state, whole state, airport, accents', () => {
  const find = makeSearch([['Houston', 'US', 'TX', 1, 1], ['Paris', 'FR', '', 2, 2], ['Portland', 'US', 'OR', 3, 3], ['Dallas', 'US', 'TX', 4, 4], ['St. Louis', 'US', 'MO', 5, 5],
    ['Portland', 'US', 'ME', 6, 6], ['Paris', 'US', 'TX', 7, 7], ['Texas City', 'US', 'TX', 8, 8], ['Z\u00fcrich', 'CH', '', 9, 9]], [['KJFK', 40, -73, 2]]);
  const names = (q) => find(q).map((p) => p.label);
  assert.deepEqual(names('PORTLAND'), ['Portland, OR', 'Portland, ME']);
  for (const q of ['portland me', 'Portland, Maine', ' portland  ,ME']) assert.deepEqual(names(q), ['Portland, ME'], q);
  assert.deepEqual(names('texas'), ['Houston, TX', 'Dallas, TX', 'Texas City, TX']);
  assert.deepEqual(names('paris'), ['Paris, France', 'Paris, TX']);
  assert.deepEqual([names('st louis'), names('zurich'), names('jfk'), names('p'), names('zzzz')], [['St. Louis, MO'], ['Z\u00fcrich, Switzerland'], ['KJFK airport'], [], []]);
});

test('plane pictures', () => {
  for (const [type, kind] of [['B738', 'jet'], ['A388', 'quad'], ['B77W', 'heavy'], ['C172', 'prop'], ['BE20', 'twin'], ['R44', 'heli'], ['EC35', 'heli'], ['F16', 'fighter'], ['CL60', 'biz'], ['GLID', 'glider'], ['zzz', ''], ['__proto__', ''], [undefined, '']]) assert.equal(kindOf(type), kind, type);
});

test('update check: which version is newer', () => {
  for (const [a, b, n] of [['1.7.3', '1.7.2', true], ['1.10.0', '1.9.9', true], ['1.7.2', '1.7.2', false], ['1.7.1', '1.7.2', false], ['2.0.0', '1.99.99', true]]) assert.equal(newer(a, b), n, a + ' ' + b);
});

test('plane type search: codes first, then names', () => {
  assert.deepEqual(typeSearch('c-17')[0], { code: 'C17', name: 'Boeing Globemaster 3', exact: true });
  assert.ok(typeSearch('globemaster').some((t) => t.code === 'C17'));
  assert.ok(typeSearch('a380').length && typeSearch('boeing 737').length);
  for (const q of ['', 'ab', '__proto__', 'zzzzzz']) assert.deepEqual(typeSearch(q).filter((t) => t.exact), [], q);
});

test('plane details: flight numbers, specs, and a route list it does not trust', async () => {
  for (const [typed, call] of [['dl 685', 'DAL685'], ['DAL685', 'DAL685'], ['DL0042', 'DAL42'], ['n123ab', 'N123AB'], ['boston', null], ['../x1', null], ['A/1', null], ['x'.repeat(500) + '1', null], ['__proto__1', null]]) assert.equal(flightCall(typed), call, typed);
  const asked = [], answer = (status, body) => async (url) => { asked.push(url); return new Response(body, { status }); };
  const jfk = { iata: 'JFK', location: 'New York', lat: 40.6, lon: -73.8 }, lax = { iata: 'LAX', location: 'L'.repeat(900), lat: 33.9, lon: -118.4 };
  const d = await makeDetails({ get: answer(200, JSON.stringify({ _airports: [jfk, null, { lat: 'x' }, lax] })) })('DAL685', 'B738', true);
  assert.equal(asked[0], 'https://vrs-standing-data.adsb.lol/routes/DA/DAL685.json');
  assert.deepEqual([d.airline, d.spec.name, d.route.length, d.route[0].city, d.route[1].city.length], ['Delta Air Lines', 'Boeing 737-800', 2, 'New York', 24]);
  for (const get of [answer(404, ''), answer(500, ''), answer(200, 'junk'), answer(200, 'null'), answer(200, '{"_airports":"x"}'), async () => { throw new Error('offline'); }]) assert.equal((await makeDetails({ get })('DAL685', 'B738', true)).route, null);
  asked.length = 0;   // nothing is sent out for a sim's planes, or for anything that isn't an airline flight
  for (const [c, t, real] of [['DAL685', 'B738', false], ['../../X1', 'x', true], ['__proto__', '__proto__', true], ['DAL1/../..', 'constructor', true], ['', '', true]]) assert.equal((await makeDetails({ get: answer(200, '{}') })(c, t, real)).route, null);
  assert.deepEqual(asked, []);
});

test('web server: streams, and gives out nothing but its own files', async () => {
  const went = [];
  const srv = createServer({ map: { coast: [], borders: [], runways: [], airports: [] }, snapshot: () => ({ source: 'T', own: null, planes: [] }), goTo: (p) => went.push(p), follow: async (w) => { if (w.flight === 'DAL3') throw new Error('offline'); return w.flight === 'DAL1' ? 'abc' : null; }, details: (call, type) => ({ call, type }) });
  const root = 'http://127.0.0.1:' + await listen(srv);
  const ev = await fetch(root + '/events');
  assert.match(new TextDecoder().decode((await ev.body.getReader().read()).value), /^data: \{"source":"T"/);
  for (const p of ['/config.json', '/..%2fserver.js', '/map.json', '/constructor']) assert.equal((await fetch(root + p)).status, 404, p);
  assert.equal((await fetch(root + '/map?lat=x&lon=1')).status, 400);
  for (const [p, want] of [['/rain?z=8&x=1&y=../x', 400], ['/rain', 400], ['/rain?z=8&x=1&y=1', 404], ['/weather?id=../x', 400], ['/weather', 400], ['/weather?id=KATL', 200]]) assert.equal((await fetch(root + p)).status, want, p);
  assert.equal((await fetch(root + '/', { method: 'POST' })).status, 405);
  const go = async (body, type = 'application/json', path = '/goto') => (await fetch(root + path, { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) })).status;
  assert.equal(await go({ lat: 33, lon: -84, label: 'Atlanta, GA' }), 204);
  assert.equal(await go({ home: true }), 204);
  assert.equal(await go({ lat: 33, lon: -84, label: 'x' }, 'text/plain'), 415);
  for (const bad of ['nope', 'null', { lat: 95, lon: 0, label: 'x' }, { lat: '1/../x', lon: 0, label: 'x' }, { lat: 1, lon: 1 }]) assert.equal(await go(bad), 400, JSON.stringify(bad));
  for (const [body, want] of [[{ id: 'a1b2c3' }, 204], [{ id: null }, 204], [{ flight: 'DL1' }, 200], [{ flight: 'DL2' }, 404], [{ flight: 'DL3' }, 502], [{ flight: '../x' }, 400], [{ id: '../x' }, 400], [{ id: 5 }, 400], [{}, 400], ['null', 400], ['nope', 400]]) assert.equal(await go(body, 'application/json', '/follow'), want, JSON.stringify(body));
  assert.deepEqual(await (await fetch(root + '/plane?call=dal1&type=' + 'b'.repeat(999))).json(), { call: 'DAL1', type: 'B'.repeat(10) });
  assert.deepEqual(went, [{ name: 'Atlanta, GA', lat: 33, lon: -84 }, null]);
  srv.closeAllConnections(); srv.close();
});

test('security: only the house, only our own page, and nothing it is sent can knock it over', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.9.9', '192.168.1.50']) assert.ok(isHome(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.64.0.1', '192.169.0.1', '::1', '::ffff:8.8.8.8', '', undefined]) assert.ok(!isHome(ip), ip);
  for (const h of ['localhost:8080', 'LOCALHOST', '192.168.1.50:8080', require('node:os').hostname() + '.local:8080']) assert.ok(isOurs(h), h);
  for (const h of ['evil.com', 'localhost.evil.com', '192.168.1.50.evil.com', '8.8.8.8', '', undefined]) assert.ok(!isOurs(h), h);

  const srv = createServer({ map: { coast: [], borders: [], runways: [], airports: [] }, snapshot: () => ({}), search: (q) => [q.length] });
  const port = await listen(srv);
  // raw requests, because a browser or fetch would tidy them up first
  const raw = (text) => new Promise((done) => { let got = ''; const s = net.connect(port, '127.0.0.1', () => s.write(text)); s.on('data', (d) => { got += d; s.end(); }); s.on('error', () => {}); s.on('close', () => done(+got.slice(9, 12))); });
  const get = (p, host = 'localhost', extra = '') => raw(`GET ${p} HTTP/1.1\r\nHost: ${host}\r\n${extra}\r\n`);
  const post = (body, extra = '') => raw(`POST /goto HTTP/1.1\r\nHost: localhost:${port}\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\n${extra}\r\n${body}`);
  const place = JSON.stringify({ lat: 1, lon: 1, label: 'x' });
  assert.equal(await get('/'), 200);
  assert.equal(await get('/', 'evil.com'), 403);
  assert.equal(await get('//'), 400);   // used to crash the program
  for (const p of ['http://[', '*', '/%', '/%00', '/../../config.json', '//x/config.json', '/__proto__', '/toString']) assert.ok([400, 403, 404].includes(await get(p)), p);
  assert.equal(await get('/', 'localhost', 'X: ' + 'a'.repeat(9000) + '\r\n'), 431);
  assert.equal(await raw('TRACE / HTTP/1.1\r\nHost: localhost\r\n\r\n'), 405);
  assert.equal(await raw('rubbish\r\n\r\n'), 400);
  assert.equal(await post(place), 204);
  assert.equal(await post(place, `Origin: http://localhost:${port}\r\n`), 204);
  for (const o of ['http://evil.com', 'null', `https://localhost:${port}`, 'http://localhost:1']) assert.equal(await post(place, `Origin: ${o}\r\n`), 403, o);
  assert.equal(await post('x'.repeat(5000)), 0);   // hung up on
  for (const body of ['[]', '1', '{"lat":1e999,"lon":0,"label":"x"}', '{"__proto__":{"home":true}}']) assert.equal(await post(body), 400, body);
  const root = 'http://127.0.0.1:' + port, page = await fetch(root + '/');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'; script-src 'sha256-/);
  assert.equal(page.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await (await fetch(root + '/search?q=' + 'a'.repeat(2000))).json(), [100]);
  const screens = await Promise.all(Array.from({ length: 12 }, () => fetch(root + '/events')));
  assert.equal(screens.filter((r) => r.status === 200).length, 8);
  assert.equal(await get('/'), 200);   // still standing
  srv.closeAllConnections(); srv.close();

  const nasty = sources.parseLive({ ac: [null, { hex: {} }, { hex: 'a', flight: 'X\u001b[31m' + 'y'.repeat(99), t: {}, r: [], lat: 1, lon: 1, alt_baro: 1, track: 'x', gs: {}, baro_rate: null }] });
  assert.deepEqual(nasty, [{ id: 'a', call: 'X[31myyy', type: '', lat: 1, lon: 1, alt: 1, ground: false, age: 0, hdg: 0, gs: 0, vs: 0, em: undefined, kind: '', reg: '', sq: '', mil: false, set: 0 }]);
  for (const j of [null, {}, { ac: 'x' }, []]) assert.deepEqual(sources.parseLive(j), []);
});
