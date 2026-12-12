# Flight Sim Radar

An old-school radar scope for an iPad (7th, 8th or 9th gen) in a 3D-printed console. A small program on the flight sim PC reads the sim and serves the page over the home network. Nothing is hosted. It also runs by itself in a browser on a Mac or PC.

![The console](pictures/console.png)

| Hood off | Home knob out | Controls |
|---|---|---|
| ![Hood off](pictures/hood-off.png) | ![Home knob out](pictures/home-knob-out.png) | ![Controls](pictures/controls.png) |

| Live traffic over New York | The color map | Quick menu | Changing the color |
|---|---|---|---|
| ![New York](pictures/radar-new-york.jpg) | ![Color map](pictures/radar-color-map.jpg) | ![Quick menu](pictures/radar-quick-menu.jpg) | ![Quick menu colors](pictures/radar-quick-colors.jpg) |

| Rain near Portland | Following one flight | Centered on an airport, in amber | Search |
|---|---|---|---|
| ![Rain](pictures/radar-rain.jpg) | ![Focus mode](pictures/radar-focus.jpg) | ![Airport view](pictures/radar-airport.jpg) | ![Search](pictures/radar-search.jpg) |

On a Mac:

![On a Mac](pictures/radar-mac.jpg)

The menu's four pages:

| View | Map | Planes | Setup |
|---|---|---|---|
| ![View page](pictures/menu-view.jpg) | ![Map page](pictures/menu-map.jpg) | ![Planes page](pictures/menu-planes.jpg) | ![Setup page](pictures/menu-setup.jpg) |

The console pictures are computer renderings with a real screenshot placed on the iPad. It hasn't been printed yet, or tested with a real simulator or iPad. More: [front](pictures/console-front.png), [back](pictures/console-back.png), [hood lifting off](pictures/hood-lifting-off.png), [3D view](console/assembled-view.stl).

## Get it

- **Program for the sim PC:** [Flight Sim Radar.zip](https://github.com/jsbigred/flightsim-radar/releases/latest), then follow [SETUP.txt](SETUP.txt)
- **Mac with an Apple chip (M1 or newer):** [Flight Sim Radar for Mac.zip](https://github.com/jsbigred/flightsim-radar/releases/latest), then follow its [READ ME](mac/READ-ME.txt). Shows real planes, or X-Plane
- **Raspberry Pi 3, 4, 5 or Zero 2 W, no computer needed:** three lines to paste, in its [READ ME](pi/READ-ME.txt). The iPad is the screen and the Pi sits inside the console. Shows real planes and VATSIM, not a simulator
- **3D print files and assembly:** [console](console/README.md), for the Bambu H2D or X2D
- **Is it safe?** [What it opens, sends and protects](SECURITY.md)

## What it does

- **Microsoft Flight Simulator 2020/2024** through SimConnect, **X-Plane 12.1.1+** through its local web API. It finds whichever is running by itself; nothing to install or set up in the sim
- **Real planes** when no sim is flying, updated every 5 seconds, from [adsb.fi](https://adsb.fi) with adsb.lol as a backup. Parked and taxiing ones too, if you like
- **VATSIM**: or watch the people flying online, and see which controllers are on at the nearest big airport
- **Rain** from the US weather radars, and the **wind, visibility and pressure** at the nearest big airport
- **Focus mode**: tap a plane and follow it. Shows its altitude, climb, speed, track, squawk and autopilot altitude, its type's engines, size, weight, landing speed and wake class, and its airline and route
- **Search** for a city, state or airport code, from a city list kept on the PC, or for a flight or tail number anywhere, or a plane type (C17, A380, Black Hawk) to list the nearest ones in the air
- **Quick menu** that fans up the right edge of the scope, so you can change anything and watch it happen
- **Menu on the scope** to turn each of these on or off: rings, sweep, land and sea, rivers, highways, city names, state lines, airports, runways and approach paths, US airspace (classes B, C and D), rain, airport weather, planes on the ground, military markers, labels, trails, course lines, close-call warnings, a height filter
- **Radar or color map**: the glowing scope with its sweep, or a flat map with blue water, green land and orange highways
- **Planes as little planes or as radar bars.** Nine shapes, from jumbo jets to helicopters, and they can be colored by height
- **Center on** your plane or on the nearest big airport, like a tower's scope. Or drag the map anywhere, and RECENTER brings it back
- **6 to 250 miles** across the scope: zoomed out past 60, real planes come from 250 miles round instead of 90
- **Seven colors**: green, yellow, amber, red, blue, purple, white
- **Power button** that blanks the scope, and an amber lamp that shows through the console
- **Military planes** marked with a diamond, or shown on their own (real planes only)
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
| `npm run build:mac` | make `dist/Flight Sim Radar for Mac.zip`, on any computer. The [Mac version](.github/workflows/mac.yml) workflow also tries it on a real Mac |
| `npm run build:pi` | make `dist/flight-sim-radar-pi.tar.gz`, on any computer. The [Raspberry Pi version](.github/workflows/pi.yml) workflow also installs it on ARM Linux |

`sources.js` gets the planes, `planes.js` knows about them, `places.js` does the search, `map.js` cuts out the piece of map to show, `server.js` serves them, `public/index.html` is the whole radar page. The visible circle is 76 mm in radius, which is 395 points on a 10.2" iPad, to match the console.

## Where the data comes from

Looked up over the internet while it runs:

| What | From | License |
|---|---|---|
| Real planes, wherever you're looking | [adsb.fi](https://adsb.fi), volunteers with antennas. Asked every 5 seconds | Free for personal, non-commercial use |
| The same, when adsb.fi can't answer | [adsb.lol](https://adsb.lol), more volunteers with antennas. Asked every 20 seconds | ODbL |
| People flying and controlling online, when VATSIM is turned on | [VATSIM](https://vatsim.net)'s public list. Asked every 15 seconds | [VATSIM's user agreement](https://vatsim.net/docs/policy/user-agreement) |
| Rain, in the lower 48 states | US weather radars, drawn by the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu) | Public domain |
| Weather at the nearest big airport | [Aviation Weather Center](https://aviationweather.gov), US government | Public domain |
| Where an airline flight is going, when you focus on it | [VRS standing data](https://github.com/vradarserver/standing-data), through adsb.lol | CC0 |
| Whether a newer version is out, shown in the program's window | GitHub's release list for this project. Asked at start and every 6 hours | |

With a simulator running, the planes come from the simulator instead.

Everything else is built in, so the map works with no internet:

| What | From | License |
|---|---|---|
| Land, coastlines, lakes, rivers, highways, country borders | [Natural Earth](https://www.naturalearthdata.com) | Public domain |
| State lines | US Census Bureau, through [us-atlas](https://github.com/topojson/us-atlas) | Public domain |
| US airspace (classes B, C and D) | [FAA](https://adds-faa.opendata.arcgis.com) | Public domain |
| Runways | [OurAirports](https://ourairports.com/data/) | Public domain |
| Airports | [airport-data-js](https://github.com/aashishvanand/airport-data-js) | CC BY 4.0 |
| City names and the city search | [GeoNames](https://www.geonames.org), through [all-the-cities](https://github.com/zeke/all-the-cities) | CC BY 4.0 |
| Plane sizes, weights, engines, landing speeds | [FAA Aircraft Characteristics Database](https://www.faa.gov/airports/engineering/aircraft_char_database) | Public domain |
| Plane type and airline names | [VRS standing data](https://github.com/vradarserver/standing-data) | CC0 |

The plane icons are drawn for this program. SimConnect, the link to Microsoft's simulator, is [node-simconnect](https://github.com/EvenAR/node-simconnect) (LGPL 3.0).

Not for real navigation: volunteers' antennas miss planes, and the map is simplified.

## License

[MIT](LICENSE), for the code and the console's 3D files. The map and plane data keep their own terms, listed above: real planes from adsb.fi are for personal, non-commercial use.
