# Security

For whoever has to decide whether to run this. Checked 2026-12-08 for version 1.3.

## What it does on the computer

| | |
|---|---|
| Listens on | Windows and Raspberry Pi: TCP 8080, IPv4 only, plain HTTP, no login. Mac: TCP 8765 on 127.0.0.1 only, so nobody else on the network can reach it unless you change `onlyThisComputer` in `config.json` |
| Talks to | `opendata.adsb.fi`, or `api.adsb.lol` when that can't answer, over HTTPS for real planes (it sends the map position you picked, the flight you searched for or are following, or the plane type you searched for), `mesonet.agron.iastate.edu` for rain (it sends which map squares are in view), `aviationweather.gov` for airport weather (it sends the airport's code), `data.vatsim.net` only while VATSIM is turned on (it sends nothing about you), all over HTTPS, `vrs-standing-data.adsb.lol` over HTTPS for an airline flight's route when you focus on a real plane (it sends the flight number), `api.github.com` over HTTPS to see whether a newer version is out (it sends nothing about you, and never downloads or installs anything), and the sim on the same PC. Nothing else: no accounts, no tracking |
| Writes | `config.json` next to the exe, and nothing else |
| Needs | No admin rights, no installer, no service. Nothing starts with Windows unless you set that up |
| Sim access | Reads plane positions only. It never sends the sim commands |

## What protects it

- **House only.** It hangs up on any address that isn't a private one, so a port forwarded to it by mistake gets nothing.
- **Other websites can't reach it through your browser.** It checks the Host header (DNS rebinding) and the Origin of changes (CSRF), and sends no CORS headers.
- **Strict page.** The content security policy runs only the one script shipped with it, by hash. No outside scripts, fonts or images. Text from the network is drawn as text, never as HTML.
- **Fixed file list.** It serves the page, the icon and its own data. It never turns a web address into a file path.
- **Limits** on request size, header size, time, connections (64), screens (8), and the size of the plane feed's answers.
- **Locked-down exe.** Node's permission model is on, so it can't start other programs or load native add-ons. `NODE_OPTIONS` is ignored. ASLR and DEP are on.
- **The Mac version** is the official Node program, signed and notarized, running one readable script. The same permission model limits it to reading and writing its own folder.
- **The Raspberry Pi version** is the official Node program too. Its [installer](pi/install.sh) needs `sudo`, but the radar then runs as its own user with no login and no privileges, and the only file it can change is its own `config.json`.
- **Supply chain.** One runtime dependency, [node-simconnect](https://github.com/EvenAR/node-simconnect), which brings in three small packages. Versions are locked. `npm audit` found 0 known vulnerabilities. The Node runtime inside is the official one, checked against its published SHA-256.

## How it was checked

`npm test` includes attack tests: spoofed Host and Origin, path tricks, oversized and broken requests, and poisoned plane data. The built exe also took 3,000 random requests, a 300-connection flood and a `NODE_OPTIONS` injection attempt. The review found one real bug, since fixed: a malformed web address could crash the program.

This was a review by its author (an AI), not an independent test.

## What it doesn't protect against

- **People on your Wi-Fi.** Without a login or encryption, anyone on the same network can watch the radar and change the city. There is nothing private in it: plane positions and a city name.
- **A flood from inside the house.** It can block the radar for about 15 seconds at a time. The sim isn't affected.
- **The exe isn't signed,** so Windows warns about it. Check the fingerprint against the one on the [release page](https://github.com/jsbigred/flightsim-radar/releases/latest):

  ```powershell
  Get-FileHash "Flight.Sim.Radar.zip"
  ```

  Or don't trust it at all and build it yourself: `npm ci`, `npm test`, `npm run build`.

The Mac's start script isn't signed either, which is why the Mac asks you to approve it the first time.

When Windows Firewall asks, allow **Private networks** only.
