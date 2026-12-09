// Makes public/map.json: world coastlines, country borders, and lakes, rivers and roads trimmed into data/ (Natural Earth, public domain), US state lines (us-atlas),
// airports (airport-data-js, CC BY 4.0), runways (OurAirports, public domain, trimmed into data/runways.json), US airspace (FAA, public domain, trimmed into data/airspace.json) and cities for the search (GeoNames, CC BY 4.0).
const fs = require('node:fs'), path = require('node:path');
const topojson = require('topojson-client');
const airports = require('airport-data-js'), { pieces } = require('./map.js');

(async () => {
  const land = require('world-atlas/land-10m.json');
  const line = (pts) => pts.map(([lon, lat]) => [+lat.toFixed(3), +lon.toFixed(3)]), mesh = (m) => pieces(m.coordinates.map(line));
  const shape = topojson.feature(land, land.objects.land), polygons = (shape.features || [shape]).flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates));
  const outlines = polygons.flat().map(line), lakes = require('./data/lakes.json');
  const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] / 1000, flat[2 * i + 1] / 1000]);
  const rivers = pieces(require('./data/rivers.json').map(pairs)), roads = require('./data/roads.json').flatMap(([kind, ...flat]) => pieces([pairs(flat)], { kind }));   // kind: 1 freeway, 2 highway
  const world = require('world-atlas/countries-10m.json'), us = require('us-atlas/states-10m.json'), shared = (a, b) => a !== b;
  const borders = [...mesh(topojson.mesh(world, world.objects.countries, shared)), ...mesh(topojson.mesh(us, us.objects.states, shared))];
  const runways = require('./data/runways.json');
  // the controlled airspace around US airports: classes B, C and D
  const airspace = require('./data/airspace.json').flatMap(([kind, ring]) => pieces([ring], { kind }));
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
  fs.writeFileSync(out, JSON.stringify({ land: outlines, lakes, borders, rivers, roads, airspace, runways, airports: list, cities }));
  console.log(`map.json: ${outlines.length} coasts, ${lakes.length} lakes, ${rivers.length} river and ${roads.length} road pieces, ${runways.length} runways, ${list.length} airports, ${cities.length} cities, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
})();
