# flightsim-radar

An old-school green radar scope for an iPad in a 3D-printed console. A small program on the flight sim PC reads the sim and serves the page over the home network. Nothing is hosted.

- **Microsoft Flight Simulator 2020/2024** through SimConnect, **X-Plane 12.1.1+** through its local web API, checked automatically
- **Real planes** from adsb.lol when no sim is flying (500 requests a day, so about 2.7 hours of watching)
- **Search** for a city, state or airport code, from a city list kept on the PC
- Setup guide for the person using it: [SETUP.txt](SETUP.txt)

## Work on it

Needs Node 24.

| Command | Does |
|---|---|
| `npm ci` | install |
| `npm start` | run it at http://localhost:8080 |
| `npm test` | test against stand-in simulators |
| `npm run build` | make `dist/Flight Sim Radar.zip` for Windows |

`sources.js` gets the planes, `places.js` does the search, `server.js` serves them, `public/index.html` is the whole radar page. The visible circle is 76 mm in radius, which is 395 points on a 10.2" iPad, to match the console.

## Credits

Live aircraft: [adsb.lol](https://adsb.lol) (ODbL). Coastlines: Natural Earth. Airports: airport-data-js (CC BY 4.0). Cities: GeoNames (CC BY 4.0). SimConnect: [node-simconnect](https://github.com/EvenAR/node-simconnect) (LGPL 3.0).
