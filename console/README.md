# The console

A radar display for a bare 9th-gen iPad (7th and 8th gen share the body), modelled on the FAA FA-8968 display from the ASR-7 airport radar.
248 mm wide, 235 mm deep with the shelf, 301 mm tall.

| File | What it is |
|---|---|
| [radar-console-3d-model.3mf](radar-console-3d-model.3mf) | The print file: a Bambu Studio project for the H2D, six plates |
| [radar-console-x2d.3mf](radar-console-x2d.3mf) | The same console for the X2D, seven plates. [What's different](#for-the-x2d) |
| [assembled-view.stl](assembled-view.stl) | Click it to spin the whole thing around in the browser. For looking only, not printing |
| [make_console.py](make_console.py) | The model itself, with every size in it. Run it to check the fit and rewrite the print file; `python make_console.py x2d` makes the X2D one |
| h2d-settings.json, x2d-settings.json | Printer settings that `make_console.py` puts in the print files |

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

## For the X2D

The finished console has the same size and look. Only two parts change, to fit a 256 mm bed:
- The hood comes in two halves. The seam is at scope height, mostly hidden behind the bezel.
- The back wall stops at 250 mm, which leaves an opening at the top of the back.

![The X2D version, and its hood in two halves seen from behind](../pictures/console-x2d.png)

| Plate | Colors | What's on it | Time | Filament |
|---|---|---|---|---|
| 1 | tan, a little black | Bottom half of the hood | 3.9 h | 162 g |
| 2 | tan, a little black | Top half of the hood | 4.4 h | 218 g |
| 3 | tan | Base: shelf, back and iPad stand | 8.8 h | 368 g |
| 4 to 7 | as plates 3 to 6 above | The small parts | 5.7 h | 81 g |

It needs fourteen M3x12 screws instead of eight. Before step 1 below, join the halves: set the top on the bottom so the cones inside line them up, then drive six M3x12 screws up through the bottom half's inside edge. A screwdriver with a long shaft helps.

It slices cleanly for the X2D, but hasn't been printed yet.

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
