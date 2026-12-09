# flightsim-radar

An old-school radar scope for an iPad (7th, 8th or 9th gen) in a 3D-printed console. A small program on the flight sim PC reads the sim and serves the page over the home network. Nothing is hosted.

![The console](pictures/console.png)

| Hood off | Home knob out | Controls |
|---|---|---|
| ![Hood off](pictures/hood-off.png) | ![Home knob out](pictures/home-knob-out.png) | ![Controls](pictures/controls.png) |

| Following one flight | Live traffic over New York | Centered on an airport, in amber | Search |
|---|---|---|---|
| ![Focus mode](pictures/radar-focus.jpg) | ![New York](pictures/radar-new-york.jpg) | ![Airport view](pictures/radar-airport.jpg) | ![Search](pictures/radar-search.jpg) |

The menu's four pages:

| View | Map | Planes | Setup |
|---|---|---|---|
| ![View page](pictures/menu-view.jpg) | ![Map page](pictures/menu-map.jpg) | ![Planes page](pictures/menu-planes.jpg) | ![Setup page](pictures/menu-setup.jpg) |

The console pictures are computer renderings with a real screenshot placed on the iPad. It hasn't been printed yet, or tested with a real simulator or iPad. More: [front](pictures/console-front.png), [back](pictures/console-back.png), [hood lifting off](pictures/hood-lifting-off.png), [3D view](console/assembled-view.stl).

## Get it

- **Program for the sim PC:** [Flight Sim Radar.zip](https://github.com/jsbigred/flightsim-radar/releases/latest), then follow [SETUP.txt](SETUP.txt)
- **3D print files and assembly:** [console](console/README.md)
- **Is it safe?** [What it opens, sends and protects](SECURITY.md)

## Questions for the pilot

1. Which simulator: Microsoft Flight Simulator 2020, 2024 or X-Plane? On a PC? (It can't work with an Xbox.)
2. Does anything on the panel or the scope look wrong?
3. What's missing? Navaids, weather?

## What it does

- **Microsoft Flight Simulator 2020/2024** through SimConnect, **X-Plane 12.1.1+** through its local web API. It finds whichever is running by itself; nothing to install or set up in the sim
- **Real planes** from adsb.lol when no sim is flying (500 requests a day, so about 2.7 hours of watching)
- **Focus mode**: tap a plane and follow it. Shows its altitude, climb, speed, track, squawk and autopilot altitude, its type's engines, size, weight, landing speed and wake class, and its airline and route
- **Search** for a city, state or airport code, from a city list kept on the PC, or for a flight or tail number anywhere
- **Menu on the scope** to turn each of these on or off: rings, sweep, coastlines and lakes, state lines, airports, runways and approach paths, US airspace (classes B, C and D), military markers, labels, trails, course lines, close-call warnings, a height filter
- **Center on** your plane or on the nearest big airport, like a tower's scope
- **Seven colors**: green, yellow, amber, red, blue, purple, white
- **Power button** that blanks the scope, and an amber lamp that shows through the console
- **Distress codes** turn a real plane red: emergency, radio failure, hijack
- Setup guide for the person using it: [SETUP.txt](SETUP.txt)

## Work on it

Needs Node 24.

| Command | Does |
|---|---|
| `npm ci` | install |
| `npm start` | run it at http://localhost:8080 |
| `npm test` | test against stand-in simulators |
| `npm run build` | make `dist/Flight Sim Radar.zip` for Windows |

`sources.js` gets the planes, `planes.js` knows about them, `places.js` does the search, `server.js` serves them, `public/index.html` is the whole radar page. The visible circle is 76 mm in radius, which is 395 points on a 10.2" iPad, to match the console.

## Credits

Live aircraft: [adsb.lol](https://adsb.lol) (ODbL). Aircraft sizes and US airspace: FAA (public domain). Aircraft names, airlines and routes: [VRS standing data](https://github.com/vradarserver/standing-data) (CC0). Coastlines, lakes and country borders: Natural Earth. State lines: US Census Bureau. Runways: [OurAirports](https://ourairports.com) (public domain). Airports: airport-data-js (CC BY 4.0). Cities: GeoNames (CC BY 4.0). SimConnect: [node-simconnect](https://github.com/EvenAR/node-simconnect) (LGPL 3.0).
