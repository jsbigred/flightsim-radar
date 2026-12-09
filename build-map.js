// Makes public/map.json: world coastlines, lakes (trimmed into data/lakes.json) and country borders (Natural Earth, public domain), US state lines (us-atlas),
// airports (airport-data-js, CC BY 4.0), runways (OurAirports, public domain, trimmed into data/runways.json), US airspace (FAA, public domain, trimmed into data/airspace.json) and cities for the search (GeoNames, CC BY 4.0).
const fs = require('node:fs'), path = require('node:path');
const topojson = require('topojson-client');
const airports = require('airport-data-js');

(async () => {
  const land = require('world-atlas/land-10m.json');
  const pieces = (mesh) => {
    const out = [];
    for (const line of mesh.coordinates) for (let i = 0; i < line.length - 1; i += 40) {
      const pts = line.slice(i, i + 41).map(([lon, lat]) => [+lat.toFixed(3), +lon.toFixed(3)]);
      const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
      out.push({ box: [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)], pts });
    }
    return out;
  };
  const rings = (list) => pieces({ coordinates: list.map((ring) => ring.map(([lat, lon]) => [lon, lat])) });
  const coast = [...pieces(topojson.mesh(land, land.objects.land)), ...rings(require('./data/lakes.json'))];
  const world = require('world-atlas/countries-10m.json'), us = require('us-atlas/states-10m.json'), shared = (a, b) => a !== b;
  const borders = [...pieces(topojson.mesh(world, world.objects.countries, shared)), ...pieces(topojson.mesh(us, us.objects.states, shared))];
  const runways = require('./data/runways.json');
  // the controlled airspace around US airports: classes B, C and D
  const airspace = require('./data/airspace.json').flatMap(([kind, ring]) => rings([ring]).map((p) => ({ kind, ...p })));
  const list = [];
  for (const [type, big] of [['large_airport', 2], ['medium_airport', 1], ['small_airport', 0]]) {
    for (const a of await airports.getAirportsByType(type)) {
      const lat = Number(a.latitude), lon = Number(a.longitude);
      // no ICAO code = mostly heliports and seaplane docks: only shown zoomed in
      if (Number.isFinite(lat) && Number.isFinite(lon)) list.push([a.icao || a.iata, +lat.toFixed(4), +lon.toFixed(4), a.icao ? big : 0]);
    }
  }
  const cities = require('all-the-cities').sort((a, b) => b.population - a.population)
    .map((c) => [c.name, c.country, c.country === 'US' ? c.adminCode : '', +c.loc.coordinates[1].toFixed(3), +c.loc.coordinates[0].toFixed(3)]);
  const out = path.join(__dirname, 'public', 'map.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ coast, borders, airspace, runways, airports: list, cities }));
  console.log(`map.json: ${coast.length} coast and ${borders.length} border pieces, ${runways.length} runways, ${list.length} airports, ${cities.length} cities, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
})();
