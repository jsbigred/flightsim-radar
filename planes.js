// What's known about a plane: its type's specs (kept in the program), its airline, and where it's flying from and to.
const { types, airlines } = require('./data/specs.json');
const { smallJson } = require('./sources.js');

// Flights are sold as DL685 but fly as DAL685. A two-letter code that several airlines have shared needs to be in here.
const SOLD = { AA: 'AAL', AC: 'ACA', AF: 'AFR', AM: 'AMX', AS: 'ASA', AZ: 'ITY', B6: 'JBU', BA: 'BAW', CX: 'CPA', DL: 'DAL', EI: 'EIN', EK: 'UAE', F9: 'FFT', FX: 'FDX', G4: 'AAY', HA: 'HAL', IB: 'IBE',
  JL: 'JAL', KL: 'KLM', LH: 'DLH', LX: 'SWR', MX: 'MXY', NH: 'ANA', NK: 'NKS', QF: 'QFA', QR: 'QTR', SQ: 'SIA', SY: 'SCX', TK: 'THY', UA: 'UAL', VS: 'VIR', WN: 'SWA', WS: 'WJA', '5X': 'UPS' };
const byCode = new Map();
for (const [icao, [, iata]] of Object.entries(airlines)) if (iata) byCode.set(iata, byCode.has(iata) ? null : icao);
const soldAs = (code) => (Object.hasOwn(SOLD, code) ? SOLD[code] : byCode.get(code));

// "dl 685" -> DAL685, or null if it can't be a flight or a tail number
function flightCall(text) {
  const s = String(text).toUpperCase().replace(/[\s-]/g, '').slice(0, 9), sold = /^([A-Z]\d|\d[A-Z]|[A-Z]{2})(\d{1,4}[A-Z]?)$/.exec(s);
  if (sold && soldAs(sold[1])) return soldAs(sold[1]) + sold[2].replace(/^0+(?=\d)/, '');
  return /^(?=.*\d)[A-Z][A-Z0-9]{1,7}$/.test(s) ? s : null;
}

function makeDetails({ get = fetch } = {}) {
  const routes = new Map();   // callsign -> promise of its airports, or null
  const word = (s, n) => (typeof s === 'string' ? s.replace(/\p{C}/gu, '').slice(0, n) : '');
  async function route(call) {
    const r = await get(`https://vrs-standing-data.adsb.lol/routes/${call.slice(0, 2)}/${call}.json`, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('the route list answered ' + r.status);
    const list = (await smallJson(r))._airports, good = Array.isArray(list) ? list.slice(0, 6).filter((a) => a && Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180) : [];
    return good.length > 1 ? good.map((a) => ({ code: word(a.iata, 4) || word(a.icao, 4), city: word(a.location, 24), lat: a.lat, lon: a.lon })) : null;
  }
  return async (call, type, real) => {
    const airline = /^[A-Z]{3}\d/.test(call) && Object.hasOwn(airlines, call.slice(0, 3)) ? airlines[call.slice(0, 3)][0] : '';
    if (real && airline && /^[A-Z0-9]{4,8}$/.test(call) && !routes.has(call)) {
      if (routes.size > 300) routes.clear();
      const asking = route(call).catch(() => { routes.delete(call); return null; });   // try again next time
      routes.set(call, asking);
    }
    return { airline, route: real ? (await routes.get(call)) || null : null, spec: Object.hasOwn(types, type) ? types[type] : null };
  };
}

module.exports = { makeDetails, flightCall };
