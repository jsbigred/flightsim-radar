# flightsim-radar

An old-school green radar scope for an iPad in a 3D-printed console. A small program on the flight sim PC reads the sim and serves the page over the home network. Nothing is hosted.

![The console](pictures/console.png)

| Hood off | Home knob out | Controls |
|---|---|---|
| ![Hood off](pictures/hood-off.png) | ![Home knob out](pictures/home-knob-out.png) | ![Controls](pictures/controls.png) |

| Live traffic over New York | A plane picked out | Search | Menu |
|---|---|---|---|
| ![New York](pictures/radar-new-york.jpg) | ![Plane selected](pictures/radar-plane-selected.jpg) | ![Search](pictures/radar-search.jpg) | ![Menu](pictures/radar-menu.jpg) |

The console pictures are computer renderings with a real screenshot placed on the iPad. It hasn't been printed yet, or tested with a real simulator or iPad. More: [front](pictures/console-front.png), [back](pictures/console-back.png), [hood lifting off](pictures/hood-lifting-off.png), [3D view](console/assembled-view.stl).

## Get it

- **Program for the sim PC:** [Flight Sim Radar.zip](https://github.com/jsbigred/flightsim-radar/releases/latest), then follow [SETUP.txt](SETUP.txt)
- **3D print files and assembly:** [console](console/README.md)

## Questions for the pilot

1. Which simulator: Microsoft Flight Simulator 2020, 2024 or X-Plane? On a PC?
2. Should the scope stay centered on your plane (now), or on an airport like a real tower's?
3. Hide planes above or below a height? Over a busy city, half the traffic is just passing over at 35,000 feet.
4. More map: runway lines, airspace rings, state borders? It shows coastlines and airports now.
5. Does anything on the panel look wrong?

## What it does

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
