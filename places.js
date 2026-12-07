// Finds a city, state, country or airport code in the offline lists that build-map.js makes.
const STATES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming';
const stateName = new Map(STATES.split(',').map((s) => [s.slice(0, 2), s.slice(3)]));
const norm = (s) => String(s).normalize('NFD').replace(/[^\p{L}\p{N}\s,-]/gu, '').replace(/[\s,-]+/g, ' ').trim().toLowerCase();

function makeSearch(cities, airports) {   // cities: [name, country, state, lat, lon], biggest first
  const countries = new Intl.DisplayNames('en', { type: 'region' });
  const list = cities.map(([name, country, state, lat, lon]) => {
    const us = country === 'US', long = us ? stateName.get(state) || state : countries.of(country);
    const n = norm(name), region = norm(long);
    return { label: `${name}, ${us ? state : long}`, lat, lon, region, keys: [`${n} ${region}`, `${n} ${norm(us ? state : country)}`] };
  });
  const regions = new Set(list.map((c) => c.region));
  return (text, max = 4) => {
    const q = norm(text).slice(0, 60);
    if (q.length < 2) return [];
    const found = new Map(), add = (p) => found.has(p.label) || found.set(p.label, { label: p.label, lat: p.lat, lon: p.lon });
    if (q.length >= 3 && q.length <= 4) for (const [id, lat, lon] of airports) if ([q, 'k' + q].includes(id.toLowerCase())) add({ label: id + ' airport', lat, lon });
    if (regions.has(q)) for (const c of list) { if (found.size >= 2) break; if (c.region === q) add(c); }   // a whole state: its biggest cities
    for (const c of list) { if (found.size >= max) break; if (c.keys.some((k) => k.startsWith(q))) add(c); }
    return [...found.values()].slice(0, max);
  };
}

module.exports = { makeSearch };
