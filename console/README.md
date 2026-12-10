# The console

A radar display for a bare 9th-gen iPad (7th and 8th gen share the body), modelled on the FAA FA-8968 display from the ASR-7 airport radar.
248 mm wide, 235 mm deep with the shelf, 301 mm tall.

| File | What it is |
|---|---|
| [radar-console-3d-model.3mf](radar-console-3d-model.3mf) | The print file: a Bambu Studio project for the H2D, six plates |
| [assembled-view.stl](assembled-view.stl) | Click it to spin the whole thing around in the browser. For looking only, not printing |
| [make_console.py](make_console.py) | The model itself, with every size in it. Run it to check the fit and rewrite the print file |
| h2d-settings.json | Printer settings that `make_console.py` puts in the print file |

## Print

| Plate | Colors | What's on it | Time | Filament |
|---|---|---|---|---|
| 1 | tan, a little black | Hood: face, sides and top | 6.9 h | 349 g |
| 2 | tan | Base: shelf, back and iPad stand | 9.4 h | 380 g |
| 3 | black and yellow | Bezel, compass rose, range and gate knobs | 1.8 h | 39 g |
| 4 | black and white | Handles, nameplate, Home knob, dimmers, focus, intensity, fuse | 1.5 h | 29 g |
| 5 | black and red | Switches, video buttons, lamp collar | 0.9 h | 10 g |
| 6 | clear PETG | Lamp lens | 0.2 h | 1 g |

![The six plates](../pictures/print-plates.png)

Colors: tan, black, yellow, red, white, and clear PETG for the lamp. No supports. Also needed: eight M3x12 screws and eight 7 x 2 mm round magnets. It takes about 730 g of tan, so one 1 kg roll is enough: the back, floor and iPad stand are mostly open to save filament. Times and weights are Bambu Studio's estimates.

## Assemble

1. Screw the four handles on from inside the hood with eight M3x12 screws.
2. Magnets, so the hood snaps onto the base: glue one into each of the four pockets in the base's floor. Stick a second magnet on top of each one (it picks the right way round by itself), put a dot of glue on top, and lower the hood onto the base. Lift it off once the glue has set: the second magnets stay in the hood's pockets, facing their partners. They sit at the back corners, well away from the iPad's sleep sensor.
3. Glue the compass rose and the bezel to the face. Their pegs only fit one way, with 0 at the top.
4. Glue the knobs, switches and nameplate on. The lamp's black collar goes in the face, then the clear lens goes in the collar.
5. **Don't glue the big knob at the top.** It covers the iPad's Home button: push it in, then a quarter turn locks it.
6. Run the charging cable in through the slot in the back. Stand the iPad in the base upside down, plug it in, and lower the hood over it.

## How real it is

The layout, labels and compass rose follow photos of a real FA-8968: [one](https://en.wikipedia.org/wiki/File:ASR-7_PPI_CRT_Display_Front_View.jpg), [two](https://commons.wikimedia.org/wiki/File:ASR-7_PPI_CRT_Display_Front_View_2.jpg).

Not like the real one:
- The 6 and 10 on RANGE SELECT are a guess; the photos hide them.
- The Home knob, speaker slots and keyboard shelf are additions.
- The power lamp moved so it sits over the iPad's screen, which lights it.
- The knobs and switches are for looks. The controls are on the touchscreen.
