"""Radar console for a bare 9th-gen iPad (7th and 8th gen share the body), styled after the FAA FA-8968 PPI display
from the ASR-7 airport radar: its control panel, legends, bezel and compass rose. Face leans back 10 degrees.

Two big parts for a Bambu H2D: a base (shelf, floor, back, iPad cradle) and a hood (face, sides, top) that lifts straight
off. The iPad leans in the base's cradle UPSIDE DOWN so Lightning and the Home button are at the top. The big knob
covers the Home button: quarter turn and pull. The power lamp is clear and sits over the iPad's screen, which lights it.
Four pairs of 7 x 2 mm magnets hold the hood down, at the back corners, far from the iPad's smart-cover sleep sensor.

Needs:  python -m pip install manifold3d matplotlib
Run:    python make_console.py       -> checks every clearance, then writes radar-console-3d-model.3mf for the H2D
        python make_console.py x2d   -> the same console for a 256 mm printer (X2D), as radar-console-x2d.3mf: the hood in two
                                        halves that bolt together behind the bezel, and a back wall that stops at 250 mm

Front parts are modelled in their print frame: x = viewer's LEFT, y = up the face (v), z = into the console (n), face on
the bed. World frame: x = viewer's right, y = back, z = up.
"""
import math
import sys
import zipfile
from pathlib import Path

import numpy as np
from manifold3d import CrossSection, FillRule, Manifold, OpType, set_circular_segments
from matplotlib.font_manager import FontProperties
from matplotlib.textpath import TextPath

HERE = Path(__file__).resolve().parent
set_circular_segments(160)

TAN, BLACK, YELLOW, RED, WHITE, CLEAR = 1, 2, 3, 4, 5, 6      # filament slots

# --- sizes (mm) ---
IPAD_W, IPAD_H, IPAD_T = 174.1, 250.6, 7.5          # Apple's published size
HOME_UP = 10.7                                      # Home button centre from the iPad's edge (middle of the bezel)
X2D = "x2d" in sys.argv[1:]
SIDE_FIT = 0.7                                      # iPad clearance per side
LEAN = math.radians(10)
W, D, WALL, FACE, FL = 248, 130, 2.4, 4, 4          # console width, box depth, walls, face and floor thickness
HALF = W / 2
IPAD_V0, PLUG_ROOM = 20, 33                         # iPad bottom up the face; room for the Lightning plug above it
VT = IPAD_V0 + IPAD_H + PLUG_ROOM + WALL            # top of the hood, measured up the face
CV = IPAD_V0 + IPAD_H / 2                           # scope centre up the face
HOME_V = IPAD_V0 + IPAD_H - HOME_UP
GLASS = 8.2                                         # iPad glass behind the face
BACK_N = GLASS + IPAD_T                             # where the cradle holds the iPad's back
CH = IPAD_W / 2 + SIDE_FIT                          # cradle half width
SCREEN_W, SCREEN_H = 155.9, 207.8                   # lit area
VIEW_R = 76                                         # visible radius
ROSE_R, ROSE_T = 84.8, 2.4                          # compass rose outer radius, thickness
BEZ_IN, BEZ_OUT, BEZ_H = 86, 96, 6                  # bezel
HOLE_R = 78                                         # opening in the face
PILOT, CLEAR_D = 2.6, 3.4                           # M3 self-tapping pilot / clearance diameters
SHELF_D, DECK, RIM = 105, 8, 14                      # keyboard shelf
HANDLE_X, HANDLE_V, HANDLE_POST = 109.5, (62, 208), 24   # handle centres and post offset
HOME_R, HOME_CB, HOME_T = 11.25, 14.2, 5            # finger hole radius; recess radius; face thickness there
INK = 0.6                                           # depth of coloured legends
RECESS = 1.2                                        # how deep knobs sit below the face
MAG_R, MAG_D, MAG_Y = 3.625, 2.1, (60, 112)          # 7 x 2 mm disc magnets: pocket radius and depth; spots along each side
BOSS = 11                                          # how far the hood's magnet blocks reach in from its walls
SEAM = CV                                           # X2D: where the hood splits, up the face; the bezel hides most of it
SEAM_SCREWS = [(s * x, n) for s in (-1, 1) for x, n in ((99, 11), (113.5, 30), (113.5, 80))]      # X2D: M3x12 screws through the seam: x, depth
DOWEL = [(s * 113.5, n) for s in (-1, 1) for n in (14, 55)]                                  # X2D: cones that line the halves up
BACK_TOP = 250 if X2D else 400                      # how high the base's back wall goes
T, S, C = math.tan(LEAN), math.sin(LEAN), math.cos(LEAN)
# Controls: name -> (kind, x, v) with x to the viewer's right. Same set, order and legends as the real panel.
KNOBS = {
    "COMPASS ROSE DIMMER": ("dimmer", -91, 222), "FILTER DIMMER": ("dimmer", 91, 222),
    "lamp": ("lamp", -70.5, 63), "fuse": ("fuse", -94, 42), "RANGE GATE": ("gate", -58, 29.5),
    "RANGE SELECT": ("range", 84, 59), "FOCUS": ("small", 70, 30), "INTENSITY": ("small", 91, 30),
    **{n: ("video", -15.5 + 13.6 * i, 31) for i, n in enumerate(["NORMAL", "MTI", "BEACON", "MAP", "TEST", "RANGE MARK"])},
}
TOGGLES = {"POWER": (-94, 72, 1), "OPERATE": (-73.5, 42, 1), "GATE ON": (-38, 29.5, 1)}   # x, v, +1 = lever up
KNOB_D = {"dimmer": 18, "lamp": 15, "fuse": 14, "gate": 12, "range": 18, "small": 13, "video": 10.5}
KNOB_H = {"dimmer": 12, "lamp": 3, "fuse": 8, "gate": 11, "range": 12, "small": 12, "video": 13}
TOG_D = 12
RANGES = (6, 10, 20, 30, 60)


# --- helpers ---
def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def cyl(x, y, r, z0, z1, r2=None):
    return Manifold.cylinder(z1 - z0, r, r if r2 is None else r2).translate((x, y, z0))


def union(ms):
    return Manifold.batch_boolean(list(ms), OpType.Add)


def side(pts, x0, x1):
    """Extrude a (back, up) outline across the width."""
    cs = pts if isinstance(pts, CrossSection) else CrossSection([pts])
    return Manifold.extrude(cs, x1 - x0).transform([[0, 0, 1, x0], [1, 0, 0, 0], [0, 1, 0, 0]])


def to_world(m):
    """Front-part print frame -> world (and back: it's its own inverse)."""
    return m.transform([[-1, 0, 0, 0], [0, S, C, 0], [0, C, -S, 0]])


def front(z, n=0.0):
    """World depth of the plane n mm behind the face, at height z."""
    return n / C + z * T


def stadium(length, r, angle=0.0):
    c = CrossSection.circle(r, 48)
    return CrossSection.batch_hull([c.translate((-length / 2 + r, 0)), c.translate((length / 2 - r, 0))]).rotate(angle)


def prism(pts, x0, x1):
    """Extrude an outline given as (v up the face, n behind it) across the width. World frame."""
    return side(CrossSection([[(S * v + C * n, C * v - S * n) for v, n in pts]], FillRule.NonZero), x0, x1)


def lattice(area, w, h, strut):
    """Staggered diamond openings filling an (across, up) area, leaving out any whose peak would be cut flat."""
    x0, z0, x1, z1 = area.bounds()
    sky = CrossSection.batch_boolean([area.translate((0, 4 * k)) for k in range(h // 4)], OpType.Add)
    cell = CrossSection([[(w / 2, 0), (0, h / 2), (-w / 2, 0), (0, -h / 2)]]).offset(-strut / 2 - 1.5).offset(1.5, circular_segments=32)
    out = []
    for j in range(int((z1 - z0) / (h / 2)) + 2):
        for i in range(-8, 9):
            c = cell.translate(((i + (j % 2) / 2) * w, z0 + (j - 0.5) * h / 2))
            q = c ^ area
            if q.area() > 0.15 * cell.area() and (c ^ sky).area() - q.area() < 0.5:
                out.append(q.offset(-1).offset(1, circular_segments=32))
    return CrossSection.batch_boolean(out, OpType.Add)


# --- lettering ---
FONT = FontProperties(fname="C:/Windows/Fonts/arialbd.ttf")
CAP_H = TextPath((0, 0), "H", size=100, prop=FONT).get_extents().height


def txt(s, h, x=0.0, v=0.0, align="c", turn=0.0):
    """Lettering with capitals h mm tall, centred on (x, v) (or starting/ending there), as the viewer sees it."""
    polys = [p[:-1] if np.allclose(p[0], p[-1]) else p for p in TextPath((0, 0), s, size=100, prop=FONT).to_polygons(closed_only=True)]
    cs = CrossSection([np.asarray(p) for p in polys], FillRule.EvenOdd)
    x0, _, x1, _ = cs.bounds()
    ax = {"c": (x0 + x1) / 2, "l": x0, "r": x1}[align]
    return cs.translate((-ax, -CAP_H / 2)).scale((h / CAP_H, h / CAP_H)).rotate(turn).translate((x, v))


def line(*pts, w=0.6):
    """Thin printed line through viewer points (horizontal and vertical runs, or single segments)."""
    out = CrossSection()
    for a, b in zip(pts, pts[1:]):
        out += CrossSection.batch_hull([CrossSection.circle(w / 2, 16).translate(p) for p in (a, b)])
    return out


def ink(cs, depth=INK):
    """Viewer-side artwork -> solid in the print frame, on the bed."""
    return Manifold.extrude(cs.mirror((1, 0)), depth)


def legends():
    h = 2.7
    c = txt("COMPASS ROSE", h, -90, 235.6) + txt("DIMMER", h, -91, 208.6)
    c += txt("FILTER", h, 91, 235.6) + txt("DIMMER", h, 91, 208.6)
    # power group
    c += txt("POWER", h, -93.5, 92) + txt("ON", h, -94, 81.6) + txt("OFF", h, -94, 62.4) + txt("3 AMP", h, -94, 31.6)
    c += line((-86.5, 92), (-83.5, 92), (-83.5, 42), (-86.0, 42)) + line((-86.4, 72), (-83.5, 72)) + line((-83.5, 63), (-78.8, 63))
    c += txt("OPERATE", h, -73.2, 52) + txt("STANDBY", h, -73.7, 32.4)
    # range gate
    c += txt("RANGE GATE", 2.4, -48, 38.8)
    c += line((-62, 36.2), (-62, 38.8), (-59.5, 38.8)) + line((-36.5, 38.8), (-34, 38.8), (-34, 37))
    c += txt("ON", h, -28, 33) + txt("OFF", h, -28, 26)
    # video group
    for n, (kind, x, v) in KNOBS.items():
        if kind == "video":
            c += txt("RANGE", 2.4, x, 43) + txt("MARK", 2.4, x, 39.4) if n == "RANGE MARK" else txt(n, 2.4, x, 39.4)
    c += line((-21.5, 25), (-21.5, 22.6), (11, 22.6)) + txt("VIDEO", h, 18.5, 22.6) + line((26, 22.6), (58.5, 22.6), (58.5, 25))
    # range select
    _, rx, rv = KNOBS["RANGE SELECT"]
    for mi, a in zip(RANGES, (-72, -36, 0, 36, 72)):
        sx, cx = math.sin(math.radians(a)), math.cos(math.radians(a))
        c += line((rx + 11.2 * sx, rv + 11.2 * cx), (rx + 14.4 * sx, rv + 14.4 * cx)) + txt(str(mi), 2.7, rx + 17.4 * sx, rv + 17.4 * cx)
    c += txt("RANGE SELECT", h, rx, 44.6) + txt("FOCUS", h, 70, 39.4) + txt("INTENSITY", h, 91, 39.4)
    return c


def rose_art():
    c = []
    for a in range(360):
        length, w = (3.4, 0.75) if a % 10 == 0 else (2.5, 0.65) if a % 5 == 0 else (1.6, 0.5)
        c.append(CrossSection.square((w, length)).translate((-w / 2, VIEW_R + 0.7)).rotate(-a))
        if a % 10 == 0:
            c.append(txt(str(a), 2.9, 0, VIEW_R + 6.3).rotate(-a))
    return CrossSection.batch_boolean(c, OpType.Add)


# --- front panel ---
def socket(d):
    """Recess a knob of diameter d glues into: straight rim, then a 45 degree seat, so it prints face down cleanly."""
    r = d / 2 + 0.2
    return cyl(0, 0, r, -0.01, RECESS) + cyl(0, 0, r, RECESS - 0.001, FACE + 0.01, r - (FACE + 0.01 - RECESS))


def magnet_spots():
    """World x, y of each magnet pair: in the floor, under a block inside the hood's side wall."""
    return [(s * (HALF - WALL - 4), y) for s in (-1, 1) for y in MAG_Y]   # clear of the floor's long slots


def boss(x, y):
    """World: the hood's block over one floor magnet, its front sloped at 45 degrees to print without supports."""
    s = 1 if x > 0 else -1
    xs = sorted((s * (HALF - WALL + 1), s * (HALF - WALL - BOSS)))
    blk = box(*xs, y - 6.5, y + 6.5, FL, FL + 8)
    wall = box(*sorted((s * (HALF - WALL + 1), s * (HALF - WALL))), y - 6.5, y + 6.5, FL, FL + 8).translate((0, -BOSS * C, BOSS * S))
    return Manifold.batch_hull([blk, wall]) - cyl(x, y, MAG_R, FL - 1, FL + MAG_D)


def outline(inset):
    """The face seen from the front, top corners rounded, running off the bottom."""
    r, x, v = max(1, 10 - inset), HALF - inset, VT - inset
    return CrossSection.batch_hull([CrossSection.circle(r, 96).translate((s * (x - r), v - r)) for s in (-1, 1)]
                                   + [CrossSection.square((2 * x, 1)).translate((-x, -60))])


def hood():
    """Face, sides and top in one piece, face on the bed, open at the back and bottom."""
    k = 1.8                                                               # softened front edge
    m = Manifold.batch_hull([Manifold.extrude(outline(k), 0.01), Manifold.extrude(outline(0), 0.01).translate((0, 0, k))])
    m += Manifold.extrude(outline(0), 150).translate((0, 0, k))
    fil = 5                                                               # 45 degree fillet where the walls meet the face
    m -= Manifold.extrude(outline(WALL), 160).translate((0, 0, FACE + fil)) + Manifold.batch_hull(
        [Manifold.extrude(outline(WALL + fil), 0.01).translate((0, 0, FACE)), Manifold.extrude(outline(WALL), 0.01).translate((0, 0, FACE + fil))])
    m ^= to_world(prism([(FL / C, 0), (VT, 0), (VT, (D - S * VT) / C), (S * D + C * FL, C * D - S * FL)], -HALF, HALF))
    m += cyl(0, HOME_V, 19, FACE - 0.1, HOME_T)
    cut = [cyl(0, CV, HOLE_R, -1, FACE + 1) + cyl(0, CV, HOLE_R, FACE - 1.5, FACE + 0.01, HOLE_R + 1.51)]
    cut += [socket(KNOB_D[k]).translate((-x, v, 0)) for k, x, v in KNOBS.values()]
    cut += [socket(TOG_D).translate((-x, v, 0)) for x, v, _ in TOGGLES.values()]
    cut += [cyl(s * HANDLE_X, v + o, CLEAR_D / 2, -1, FACE + 9) for s in (-1, 1) for v in HANDLE_V for o in (-HANDLE_POST, HANDLE_POST)]
    cut += [cyl(s * HANDLE_X, v + o, 3.6, FACE, FACE + 9) for s in (-1, 1) for v in HANDLE_V for o in (-HANDLE_POST, HANDLE_POST)]
    cut += [cyl(*q, 1.6, -1, FACE + 1) for q in rose_pins() + bezel_pins()]
    cut.append(home_hole().translate((0, HOME_V, 0)))
    cut += [Manifold.extrude(stadium(22, 1.5, 90).translate((s * (44 + 5.2 * i), 284)), FACE + 1).translate((0, 0, -0.5)) for s in (-1, 1) for i in range(12)]   # speaker grilles
    cut.append(Manifold.extrude(CrossSection.square((61, 17), True).offset(1.5, circular_segments=32), 1.4).translate((0, 290, -1)))                            # data plate, glued on
    cut.append(box(-114.5, -99, -5, 24, -1, FACE + fil + 1))              # keyboard USB plug, viewer's right
    cut += [to_world(side(stadium(42, 2.5, 34).translate((95, z)), sx - 8, sx + 8)) for z in range(40, 221, 20) for sx in (-HALF, HALF) if not (X2D and z in (120, 140))]
    cut.append(to_world(side(stadium(45, 8).translate((95, 258)), -HALF - 1, HALF + 1)))                                                                       # finger slots
    m -= union(cut)
    m += to_world(union(boss(x, y) for x, y in magnet_spots()))   # magnet blocks; to_world is its own inverse
    art = ink(legends()) ^ m
    return {TAN: m - art, BLACK: art}


def halves(h):
    """X2D: the hood cut across at SEAM into (bottom, top), each with a flange inside, screwed together from below."""
    def along(x, n, r, v0, v1, r2=None):                                  # a round hole or peg running up the face
        return cyl(0, 0, r, 0, v1 - v0, r2).rotate((-90, 0, 0)).translate((x, v0, n))
    groove = union([box(-HALF - 1, HALF + 1, -0.4, 0.4, -0.4, 0.4).rotate((45, 0, 0))]
                   + [box(-0.4, 0.4, -0.4, 0.4, -1, 160).rotate((0, 0, 45)).translate((q * HALF, 0, 0)) for q in (-1, 1)]).translate((0, SEAM, 0))
    hole = cyl(0, CV, HOLE_R + 2, -1, FACE + 1)
    out = []
    for top in (False, True):
        v0, v1 = (SEAM, SEAM + 10) if top else (SEAM - 4, SEAM)
        fl = union(box(*sorted((q * a, q * (HALF - 1))), v0, v1, FACE - 0.5, n) for q in (-1, 1) for a, n in ((93, 17), (106.5, 92)))
        cut = [along(x, n, PILOT / 2 if top else CLEAR_D / 2, v0 - 1, v1 - (1 if top else -1)) for x, n in SEAM_SCREWS] + [groove, hole]
        part = {}
        for c, m in h.items():
            m = m.trim_by_plane((0, 1, 0), SEAM) if top else m.trim_by_plane((0, -1, 0), -SEAM)
            part[c] = (m + fl - union(cut) if c == TAN else m)
        for x, n in DOWEL:
            if top:
                part[TAN] += along(x, n, 0.8, SEAM - 2.4, SEAM + 0.01, 3.2)
            else:
                part[TAN] -= along(x, n, 1.0, SEAM - 2.6, SEAM + 0.01, 3.4)
        out.append(part)
    return out


def rose_pins():
    """Two pegs that fix the rose with 0 at the top (print frame x, v)."""
    return [(0, CV + 81), (-81 * math.sin(math.radians(120)), CV + 81 * math.cos(math.radians(120)))]


def bezel_pins():
    return [(91 * math.sin(math.radians(a)), CV + 91 * math.cos(math.radians(a))) for a in (20, 140, 260)]


def rose():
    """Compass rose, face on the bed: yellow on black, a mark every degree."""
    r = Manifold.revolve(CrossSection([[(VIEW_R, 0), (ROSE_R, 0), (ROSE_R, ROSE_T), (VIEW_R, ROSE_T)]]))
    r += union(cyl(x, v - CV, 1.4, ROSE_T - 0.1, ROSE_T + 3) for x, v in rose_pins())
    art = ink(rose_art()) ^ r
    return {BLACK: r - art, YELLOW: art}


def bezel():
    b = Manifold.revolve(CrossSection([[(BEZ_IN + 1.4, 0), (BEZ_OUT - 1.6, 0), (BEZ_OUT, 1.6), (BEZ_OUT, BEZ_H), (BEZ_IN, BEZ_H), (BEZ_IN, 1.4)]]))

    def stud(a):
        x, y = 91 * math.sin(math.radians(a)), 91 * math.cos(math.radians(a))
        return cyl(x, y, 2.9, -1, 0.9) - cyl(x, y, 2.0, -2, 2)

    def screw(a):
        x, y = 91 * math.sin(math.radians(a)), 91 * math.cos(math.radians(a))
        cross = box(-1.2, 1.2, -0.3, 0.3, -1, 0.7) + box(-0.3, 0.3, -1.2, 1.2, -1, 0.7)
        return (cyl(x, y, 2.3, -1, 0.6) - cyl(x, y, 1.75, -2, 2)) + cross.rotate((0, 0, a * 7)).translate((x, y, 0))

    cut = []
    for a in (30, 60, 120, 150, 210, 240, 300, 330):                      # the real one's stud, screw, stud groups
        cut += [stud(a - 4.6), screw(a), stud(a + 4.6)]
    for a in (0, 90, 180, 270):
        cut += [stud(a - 5), stud(a + 5)]
    return {BLACK: b - union(cut) + union(cyl(x, v - CV, 1.4, BEZ_H - 0.1, BEZ_H + 3) for x, v in bezel_pins())}


# --- knobs (top on the bed; the face plane is at z = height) ---
def fluted(d, h, n=None, cham=0.8):
    r, n = d / 2, n or max(14, int(d * 1.5))
    k = cyl(0, 0, r - cham, 0, cham, r) + cyl(0, 0, r, cham - 0.001, h)
    g = [cyl((r + 0.25) * math.cos(a), (r + 0.25) * math.sin(a), 0.75, -1, h - 1.6) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    return k - union(g)


def foot(d, h):
    r = d / 2
    return cyl(0, 0, r, h - 0.01, h + RECESS) + cyl(0, 0, r, h + RECESS - 0.001, h + 3.5, r - (3.5 - RECESS))


def two_tone(m, colour, z=2.0):
    return {BLACK: m.trim_by_plane((0, 0, 1), z), colour: m.trim_by_plane((0, 0, -1), -z)}


def pointer(m, d, w=1.1):
    """White pointer line from near the middle to the rim, towards the top of the face."""
    ln = box(-w / 2, w / 2, d * 0.08, d, -0.01, INK) ^ m
    return {BLACK: m - ln, WHITE: ln}


def bar_top(d, h):
    """Round knob with a light top and a dark finger groove either side of the bar, like the real dimmers."""
    m = fluted(d, h) - union(box(s * d * 0.16 - 0.5, s * d * 0.16 + 0.5, -d, d, -1, 1.0) for s in (-1, 1))
    return m


LENS_R, LENS_H = 4.2, 2.6


def lens():
    """Clear jewel and light pipe, jewel on the bed. z = LENS_H sits on the collar; the pipe stops 1.5 mm off the glass."""
    pipe = LENS_H + KNOB_H["lamp"] + GLASS - 1.5
    return {CLEAR: Manifold.cylinder(LENS_H, 3.0, 5.4, 10) + cyl(0, 0, LENS_R, 2.0, pipe)}


def knob(kind):
    d, h = KNOB_D[kind], KNOB_H[kind]
    if kind in ("dimmer", "fuse"):
        return two_tone(bar_top(d, h) + foot(d, h), WHITE)
    if kind == "gate":
        return two_tone(fluted(d, h) - box(-0.6, 0.6, -d, d, -1, 1.2) + foot(d, h), YELLOW)
    if kind == "video":                                                   # narrower coloured tip on a wider fluted skirt
        tip = fluted(d - 2, h, 14)
        skirt = cyl(0, 0, d / 2 - 1, 5.5, 6.5, d / 2) + cyl(0, 0, d / 2, 6.499, h)
        skirt -= union(cyl((d / 2 + 0.25) * math.cos(a), (d / 2 + 0.25) * math.sin(a), 0.7, 5, h - 1.6) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False))
        return two_tone(tip + skirt + foot(d, h), RED, 3.0)
    if kind == "range":                                                   # teardrop pointer
        def tear(r, tip):
            return CrossSection.batch_hull([CrossSection.circle(r, 96), CrossSection.circle(1.0, 24).translate((0, tip))])
        m = Manifold.batch_hull([Manifold.extrude(tear(8.2, 11.4), 0.01), Manifold.extrude(tear(9, 12.2), 0.01).translate((0, 0, 0.8))])
        m += Manifold.extrude(tear(9, 12.2), h - 0.5 - 0.8).translate((0, 0, 0.8))
        m -= cyl(0, 0, 5.2, -1, 0.8) - cyl(0, 0, 4.4, -2, 2)
        return two_tone(m + cyl(0, 0, d / 2, h - 1, h) + foot(d, h), YELLOW)
    if kind == "lamp":                                                    # collar; the clear lens glues into it
        m = cyl(0, 0, d / 2 - 0.9, 0, 0.9, d / 2) + cyl(0, 0, d / 2, 0.89, h) + foot(d, h)
        return {BLACK: m - cyl(0, 0, LENS_R + 0.2, -1, 20)}
    return pointer(fluted(d, h) + foot(d, h), d)


def toggle():
    """Bat-handle switch, printed standing. z = 0 is the face plane and up is out of the panel."""
    r = TOG_D / 2
    t = cyl(0, 0, r - 2.3, -3.5, -RECESS, r) + cyl(0, 0, r, -RECESS - 0.001, 0.01) + Manifold.cylinder(2.0, 6.6, 6.6, 6)
    t += cyl(0, 0, 5.7, 1.99, 2.4, 5.3)
    collar = cyl(0, 0, 3.8, 2.4, 4.6) - cyl(0, 0, 1.2, 2, 5)
    lever = Manifold.batch_hull([cyl(0, 0, 1.5, 0, 0.1), Manifold.sphere(2.2, 48).translate((0, 0, 9.5))]).rotate((-18, 0, 0)).translate((0, 0, 3.6))
    lever += cyl(0, 0, 1.2, 2, 5)
    return {BLACK: t + lever, RED: collar - lever - t}


def handle():
    """Bar with two posts, face on the bed; screwed on from behind the panel."""
    L, w, bar, post = 60, 8, 5, 12
    prof = CrossSection([[(-w / 2 + 1, 0), (w / 2 - 1, 0), (w / 2, 1), (w / 2, bar), (-w / 2, bar), (-w / 2, 1)]])
    h = Manifold.extrude(prof, L).transform([[1, 0, 0, 0], [0, 0, -1, L / 2], [0, 1, 0, 0]])
    h ^= Manifold.extrude(CrossSection.square((w, L - 6), True).offset(3, circular_segments=32) ^ CrossSection.square((w, L), True), bar + 1)
    for s in (-1, 1):
        y = s * HANDLE_POST
        h += cyl(0, y, 4, bar - 0.1, bar + post) - cyl(0, y, PILOT / 2, bar + post - 11, bar + post + 1)
    trim = union(box(s * 2.1 - 0.45, s * 2.1 + 0.45, -L / 2 + 2.5, L / 2 - 2.5, -0.01, INK) for s in (-1, 1)) ^ h   # bright edges
    return {BLACK: h - trim, WHITE: trim}


# --- removable Home knob: quarter-turn bayonet ---
LUG_R, LUG_W = 13.3, 6.0


def home_hole():
    """Finger hole in the hood (print frame, centred on 0,0): funnel-edged recess, hole, and notches at 3 and 9 o'clock."""
    notch = box(-LUG_R - 0.5, LUG_R + 0.5, -LUG_W / 2 - 0.5, LUG_W / 2 + 0.5, -1, 9) ^ cyl(0, 0, LUG_R + 0.5, -2, 9)
    return cyl(0, 0, HOME_CB, -1, 1.2) + cyl(0, 0, HOME_CB, 1.199, 3.6, HOME_R) + cyl(0, 0, HOME_R, -1, 9) + notch


def home_knob():
    """Print frame with the pointer up (locked). z = 14 is the face plane. The lugs sit top and bottom when locked."""
    h, d, end = 14, 2 * (HOME_CB - 0.35), 14 + GLASS - 1.0
    k = bar_top(d, h) + cyl(0, 0, d / 2, h - 0.01, h + 1.1) + cyl(0, 0, HOME_R - 0.3, h, end)
    k -= cyl(0, 0, HOME_R - 2.8, h + 1.2, end + 1)                        # hollow plug
    z = h + HOME_T + 0.05                                                 # lugs, sloped 45 degrees underneath so they print clean
    lug = cyl(0, 0, HOME_R - 0.3, z, z + LUG_R - HOME_R + 0.3, LUG_R) ^ box(-LUG_W / 2, LUG_W / 2, -20, 20, 0, end)
    lug -= cyl(0, 0, HOME_R - 2.8, 0, 40)
    return two_tone(k + lug, WHITE)


def dataplate():
    w, t = 63.5, 1.6
    p = Manifold.extrude(CrossSection.square((w - 3, 16.5), True).offset(1.5, circular_segments=32), t)
    a = txt("PPI DISPLAY   FA-8968", 3.2, 0, 5.2) + line((-28, 2.2), (28, 2.2), w=0.5)
    a += txt("AIRPORT SURVEILLANCE RADAR  ASR-7", 2.2, 0, -1.2) + txt("NSN 6625-01-022-3203", 2.2, 0, -5.8)
    art = ink(a) ^ p
    return {BLACK: p - art, WHITE: art}


# --- box ---
def cheek():
    """The right-hand side of the cradle: an upright web beside the iPad and a flange behind its edge."""
    vt, f = 216, GLASS + 1
    web = side([(front(0, BACK_N), 0), (D - 1, 0), (D - 1, 190), (front(vt * C, BACK_N), vt * C)], CH, CH + 3)
    room = CrossSection([[(front(0, BACK_N), 0), (D - 1, 0), (D - 1, 190), (front(vt * C, BACK_N), vt * C)]], FillRule.NonZero).offset(-9)
    web -= side(lattice(room.translate((-74, 0)), 46, 54, 7).translate((74, 0)), CH - 1, CH + 4)
    web += prism([(5, f), (38, f), (38, BACK_N + 1), (5, BACK_N + 1)], CH, CH + 3)                  # guards; the gap clears the volume buttons
    web += prism([(106, BACK_N + 1), (117, f), (vt - 2, f), (vt, BACK_N + 1)], CH, CH + 3)
    web += prism([(5, BACK_N), (vt, BACK_N), (vt, BACK_N + 3), (5, BACK_N + 3)], CH - 12, CH + 1)
    flare = Manifold.extrude(CrossSection([[(CH - 1, vt - 8), (CH + 2, vt + 1), (CH - 1, vt + 1)]]), BACK_N - f + 2).translate((0, 0, f - 2))
    return web - to_world(flare.mirror((1, 0, 0)))                          # easy way in for the iPad


def base():
    """Keyboard shelf, floor, back wall and iPad cradle in one piece, printed standing as it's used."""
    x, sy = HALF - WALL - 0.5, front(FL) - 0.5                            # inside the hood; the shelf's back edge
    prof = CrossSection([[(-SHELF_D + 2, 0), (sy, 0), (sy, RIM), (-SHELF_D + 2.5, RIM), (-SHELF_D, RIM - 2.5), (-SHELF_D, 2)]])
    sh = side(prof, -HALF, HALF) ^ Manifold.extrude(CrossSection.batch_hull(
        [CrossSection.circle(12, 96).translate((q * (HALF - 12), -SHELF_D + 12)) for q in (-1, 1)] + [CrossSection.square((W, 1)).translate((-HALF, 20))]), 60)

    def tray(i):
        return CrossSection.batch_hull([CrossSection.circle(max(1, 12 - i), 96).translate((q * (HALF - 12), -SHELF_D + 12)) for q in (-1, 1)] + [CrossSection.square((W - 2 * i, 1)).translate((-HALF + i, 20))])
    sh -= Manifold.batch_hull([Manifold.extrude(tray(8), 0.01).translate((0, 0, DECK)), Manifold.extrude(tray(8 - (RIM + 1 - DECK) / 2), 0.01).translate((0, 0, RIM + 1))])
    b = sh + box(-HALF, HALF, sy - 1, D, 0, FL)
    b += to_world(Manifold.extrude(outline(WALL + 0.6), 300)) ^ box(-x, x, D - WALL, D, 0, BACK_TOP)      # back wall, following the hood's top corners
    for s in (-1, 1):                                                     # locates the hood's sides
        b += side(CrossSection([[(24, FL - 1), (D - 1, FL - 1), (D - 1, FL + 12), (36, FL + 12)]]), *sorted((s * x, s * (x - 4))))
        b -= side([(0, FL + 6), (D, FL + 6), (D, FL + 14), (0, FL + 14)], *sorted((s * x, s * (x - 1)))) ^ box(-HALF, HALF, 0, D - WALL, 0, 40)
        b += prism([(2, FACE + 0.5), (15, FACE + 0.5), (15, 14), (2, 14)], *sorted((s * 70, s * 92))).trim_by_plane((0, 0, 1), 1)
    b += prism([(2, FACE + 0.5), (IPAD_V0 + 3.5, FACE + 0.5), (IPAD_V0 + 3.5, GLASS - 0.6), (IPAD_V0, GLASS - 0.6),
                (IPAD_V0, BACK_N + 3), (2, BACK_N + 3)], -40, 40).trim_by_plane((0, 0, 1), 1)   # ledge; its ends stay clear of the power button
    c = cheek()
    b += c + c.mirror((1, 0, 0))
    for mx, my in magnet_spots():                                         # room in the side rails for the hood's magnet blocks, and the floor magnets
        b -= box(*sorted((math.copysign(HALF - WALL - BOSS - 1, mx), math.copysign(HALF + 1, mx))), my - BOSS * C - 8, my + 8, FL, FL + 14)
        b -= cyl(mx, my, MAG_R, FL - MAG_D, FL + 1)
    # clip on the back wall: keeps the charge cable within reach when it's unplugged
    z0, y = 232, D - WALL - 7
    clip = Manifold.extrude(CrossSection.circle(4.4, 64) + CrossSection.square((8.8, 8)).translate((-4.4, 0)), 10)
    clip -= Manifold.extrude(CrossSection.circle(1.9, 48) + CrossSection.square((2.7, 8)).translate((-1.35, -8)), 12).translate((0, 0, -1))
    clip = clip.translate((0, y, z0)) + Manifold.batch_hull([box(-4.4, 4.4, D - WALL - 0.5, D - 1, z0 - 14, z0), box(-4.4, 4.4, y + 2.5, D - 1, z0 - 0.2, z0 + 1)])
    b += clip.trim_by_plane((0, -1, 0), -(D - 1))
    for s in (-1, 1):                                                     # stiffens the back wall above the cradle
        b += side([(D - 22, 180), (D - 1, 180), (D - 1, 274), (D - 5, 274), (D - 8, 200)], *sorted((s * CH, s * (CH + 3)))).trim_by_plane((0, 0, -1), -BACK_TOP)
    # Nobody sees the back or the floor, so they are mostly holes. Every opening in the wall has a steep roof, to print without supports.
    edge = CrossSection.square((2 * 82, (238 if X2D else 272) - 36)).translate((-82, 36))
    back = lattice(edge, 41, 56, 6.5) - CrossSection.square((17, 36)).translate((-8.5, 211)) + CrossSection.batch_boolean([stadium(l, 8.5, 90).translate((s * 104, z)) for s in (-1, 1) for z, l in ((50, 50), (109, 50), (168, 50), (219, 36) if X2D else (227, 50))], OpType.Add)
    cut = [Manifold.extrude(back, 12).rotate((90, 0, 0)).translate((0, D + 5, 0))]
    floor = [CrossSection.square((44, 78), True).offset(4, circular_segments=32).translate((u, 75)) for u in (-58, 0, 58)] + [stadium(80, 8, 90).translate((s * 104, 75)) for s in (-1, 1)]
    cut.append(Manifold.extrude(CrossSection.batch_boolean(floor, OpType.Add), FL + 2).translate((0, 0, -1)))
    cut.append(Manifold.extrude(stadium(26, 8).translate((0, 20)), 12).rotate((90, 0, 0)).translate((0, D + 5, 0)))       # cables out
    return {TAN: b - union(cut)}


# --- putting it together ---
def build():
    p = {f.__name__: f() for f in (hood, base, rose, bezel, toggle, handle, home_knob, dataplate, lens)}
    if X2D:
        p["hood_bottom"], p["hood_top"] = halves(p.pop("hood"))
    return p | {k: knob(k) for k in KNOB_D}


def world(p):
    """Every part where it ends up: name -> {colour: solid}."""
    def put(part, f):
        return {col: f(m) for col, m in part.items()}

    def face(part, x, v, height):
        return put(part, lambda m: to_world(m.translate((-x, v, -height))))
    hood = p.get("hood") or {c: p["hood_bottom"][c] + p["hood_top"][c] for c in p["hood_top"]}
    w = {"base": p["base"], "hood": put(hood, to_world), "rose": face(p["rose"], 0, CV, ROSE_T), "bezel": face(p["bezel"], 0, CV, BEZ_H)}
    for n, (kind, x, v) in KNOBS.items():
        w["knob " + n] = face(p[kind], x, v, KNOB_H[kind])
    for n, (x, v, up) in TOGGLES.items():
        w["toggle " + n] = put(p["toggle"], lambda m: to_world(m.rotate((0, 0, 0 if up > 0 else 180)).rotate((0, 180, 0)).translate((-x, v, 0))))
    for s in (-1, 1):
        for v in HANDLE_V:
            w[f"handle {s} {v}"] = face(p["handle"], s * HANDLE_X, v, 17)
    w["home knob"] = face(p["home_knob"], 0, HOME_V, 14)
    w["dataplate"] = face(p["dataplate"], 0, 290, 1.6 - 0.4)
    w["lens"] = face(p["lens"], *KNOBS["lamp"][1:], KNOB_H["lamp"] + LENS_H)
    return w


def check(w):
    """Assert nothing collides: parts, the hood coming off over the iPad, cable plug, Home knob, lamp, buttons, legends."""
    w = {n: union(c.values()) for n, c in w.items()}

    def hit(a, b):
        return (a ^ b).volume()
    half = IPAD_W / 2
    ipad = to_world(box(-half, half, IPAD_V0 + 0.01, IPAD_V0 + IPAD_H, GLASS, BACK_N - 0.01))
    plug = to_world(box(-6, 6, IPAD_V0 + IPAD_H, IPAD_V0 + IPAD_H + PLUG_ROOM - 1, GLASS, BACK_N))
    names = list(w)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            assert hit(w[a], w[b]) < 1.0, f"{a} hits {b}: {hit(w[a], w[b]):.1f} mm3"
        assert hit(w[a], ipad) < 0.01, f"iPad hits {a}"
        assert hit(w[a], plug) < 0.01, f"the Lightning plug hits {a}"
    off = union(w[n] for n in names if n != "base")                        # the hood with everything on it
    fixed = union([w["base"], ipad, plug])
    for h in (0.3, 1, 2, 4, 7, 12, 20, 35, 60, 100, 150, 200, 260, 300):
        assert hit(off.translate((0, 0, h)), fixed) < 0.01, f"hood snags {h} mm up: {hit(off.translate((0, 0, h)), fixed):.2f} mm3"
    for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -3)):
        assert hit(off.translate((dx, dy, 0)), w["base"]) > 1, f"hood isn't held against a shove of {dx},{dy}"
    for mx, my in magnet_spots():                                         # magnets: room for both, face to face, far from the iPad
        top, bottom = cyl(mx, my, 3.5, FL + 0.05, FL + 2), cyl(mx, my, 3.5, FL - 2, FL - 0.05)
        assert hit(top, w['hood']) < 0.01 and hit(bottom, w['base']) < 0.01, 'no room for a magnet'
        assert hit(cyl(mx, my, 5.5, FL, FL + 4), w['hood']) > 50 and hit(cyl(mx, my, 5.5, FL - 4, FL), w['base']) > 50, 'magnet pocket has no walls'
        assert hit(cyl(mx, my, 3.7, FL + MAG_D, FL + MAG_D + 1.5), w['hood']) > 30, 'hood magnet pocket has no back'
        assert ipad.min_gap(top, 60) > 45, 'a magnet is near the iPad'
        for dx in (-1, 1):                                                    # at least 1.8 mm of floor on each side
            assert hit(cyl(mx + dx * (MAG_R + 1.3), my, 0.5, FL - MAG_D, FL - 0.1), w['base']) > 1.4, 'floor too thin beside a magnet'
    out = to_world(box(-half, half, IPAD_V0 + 0.01, IPAD_V0 + IPAD_H + 300, GLASS, BACK_N - 0.01))
    assert hit(out, w["base"]) < 0.01, "iPad can't be lifted out"
    assert hit(ipad.translate((0, 0.3, 0)), w["base"]) > 1 and hit(ipad.translate((1.2, 0, 0)), w["base"]) > 1, "cradle doesn't hold the iPad"
    # Home knob: held when locked, free after a quarter turn, and a fingertip reaches the button through the hole
    hk = union(home_knob().values())

    def home(turn, pull):
        return to_world(hk.rotate((0, 0, turn)).translate((0, HOME_V, -14 - pull)))
    assert hit(home(0, 1.5), w["hood"]) > 5, "Home knob would fall out"
    for pull in (0, 1, 2, 4, 6, 8):
        assert hit(home(90, pull), w["hood"]) < 0.01, f"Home knob jams {pull} mm out"
    for turn in (15, 30, 45, 60, 75, 90):
        assert hit(home(turn, 0), w["hood"]) < 0.01, f"Home knob jams at {turn} degrees"
    assert hit(to_world(cyl(0, HOME_V, 10, -5, GLASS)), w["hood"]) < 0.01, "finger can't reach the Home button"
    for s in (-1, 1):
        assert hit(w["base"], to_world(box(*sorted((s * 45, s * 85)), IPAD_V0 - 4, IPAD_V0, GLASS, BACK_N - 0.1))) < 0.01, "power button blocked"
        assert hit(w["base"], to_world(box(*sorted((s * half, s * (half + 1.5))), IPAD_V0 + 22, IPAD_V0 + 86, GLASS + 1, BACK_N - 0.5))) < 0.01, "volume buttons blocked"
        for v in HANDLE_V:
            for o in (-HANDLE_POST, HANDLE_POST):
                head = to_world(cyl(s * HANDLE_X, v + o, 3.0, FACE + 0.05, FACE + 2.6))
                assert all(hit(w[n], head) < 0.01 for n in names), f"handle screw head at {v + o} has no room"
                driver = to_world(cyl(s * HANDLE_X, v + o, 3.0, FACE + 2, 200))
                assert hit(driver, w["hood"]) < 0.01, "no screwdriver access"
    # lamp: whole pipe over lit screen, outside the bezel
    _, lx, lv = KNOBS["lamp"]
    assert abs(lx) + LENS_R + 1.5 < SCREEN_W / 2 and abs(lv - CV) + LENS_R + 1.5 < SCREEN_H / 2, "lamp isn't over the screen"
    assert VIEW_R < SCREEN_W / 2 - 1.5
    # legends: on the face, clear of the bezel, knobs, handles and shelf
    art = legends()
    keep = [CrossSection.circle(BEZ_OUT + 0.6, 180).translate((0, CV)), CrossSection.square((W, 20.6)).translate((-HALF, 0))]
    keep += [CrossSection.circle(KNOB_D[k] / 2 + 0.4, 64).translate((x, v)) for k, x, v in KNOBS.values()]
    keep += [CrossSection.circle(6.9, 64).translate((x, v)) for x, v, _ in TOGGLES.values()]
    keep += [CrossSection.square((8.4, 61), True).translate((s * HANDLE_X, v)) for s in (-1, 1) for v in HANDLE_V]
    for q in keep:
        assert (art ^ q).area() < 0.01, f"a legend is covered near {(art ^ q).bounds()}"
    assert abs(art.area() - sum(a.area() for a in art.decompose())) < 0.01
    if X2D:
        a, b = (union(q.values()) for q in halves(hood()))
        assert hit(a, b) < 1.0 and a.min_gap(b, 5) < 0.01, f"the hood's halves don't meet: {hit(a, b):.1f}"
        for x, n in SEAM_SCREWS:                                               # seam screws: room for the head, and a straight way in for the screwdriver
            shaft = to_world(Manifold.cylinder(SEAM - 4.05, 3.0).rotate((-90, 0, 0)).translate((x, 0, n)))
            assert hit(shaft, off) < 0.01, f"no way in for the seam screw at {x},{n}: {hit(shaft, off):.1f}"
    bb = union(w.values()).bounding_box()
    assert bb[2] > -0.01, "something pokes below the desk"
    print(f"assembled {bb[3]-bb[0]:.0f} wide x {bb[4]-bb[1]:.0f} deep (with shelf) x {bb[5]:.0f} tall mm; all clearance checks pass")


# --- print file ---
BED = (256, 256) if X2D else (350, 320)
FILAMENTS = [("tan", "#CDB98C"), ("black", "#1C1C1E"), ("yellow", "#F4C20D"), ("red", "#C12E1F"), ("white", "#F2F2EE"), ("clear PETG", "#FFFFFF80")]
# No plate needs more than two colours: plate -> what's on it, and where from the middle
PLATES = {
    "black and yellow": [("bezel", 0, 0), ("rose", 0, 0), ("range", -14, 0), ("gate", 14, 0)],
    "black and white": [*[("handle", x, 22) for x in (-18, -6, 6, 18)], ("dataplate", 0, -24), ("home_knob", 0, -52), ("dimmer", -38, 38), ("dimmer", 38, 38),
                        ("small", -38, 14), ("small", 38, 14), ("fuse", -24, -50)],
    "black and red": [*[("toggle", x, 20) for x in (-20, 0, 20)], *[("video", x, y) for y in (0, -18) for x in (-18, 0, 18)], ("lamp", 0, -38)],
    "clear PETG": [("lens", 0, 0)],
}


def plates(p):
    """H2D plates, the two big ones first: {plate name: [(part name, {colour: solid} in bed coordinates)]}"""
    def put(name, x, y, turn=0):
        z = min(m.bounding_box()[2] for m in p[name].values())
        return name.replace("_", " "), {c: m.rotate((0, 0, turn)).translate((x, y, -z)) for c, m in p[name].items()}
    if X2D:                                                               # turned so both nozzles reach all of it: the second one misses the left 20 mm
        out = {"hood bottom": [put("hood_bottom", 186, 128, 90)], "hood top": [put("hood_top", 186 + SEAM, 128, 90)], "base": [put("base", 128, 128 - (D - SHELF_D) / 2)]}
    else:
        out = {"hood": [put("hood", 129, 1)], "base": [put("base", 175, 148)]}
    cx, cy = (138, 136) if X2D else (130, 165)
    for plate, stuff in PLATES.items():
        out[plate] = [put(n, cx + x, cy + y) for n, x, y in stuff]
        assert len({c for _, q in out[plate] for c in q}) <= 2, f"{plate} needs more than two colours"
        solid = [(n, union(q.values())) for n, q in out[plate]]
        for i, (a, m) in enumerate(solid):
            for b, o in solid[i + 1:]:
                assert m.min_gap(o, 5) > 1.1, f"{a} and {b} too close on the plate"
    made = [n for q in out.values() for n, _ in q]
    need = {"handle": 4, "toggle": len(TOGGLES), **{k: sum(q[0] == k for q in KNOBS.values()) for k in KNOB_D}}
    assert all(made.count(n.replace("_", " ")) == need.get(n, 1) for n in p), "wrong number of a part"
    return out


def write_project(pl, path):
    """Bambu Studio project: one object per part, one sub-part per colour."""
    def xml(m):
        mesh = m.to_mesh()
        v = "".join(f'<vertex x="{x:.4f}" y="{y:.4f}" z="{z:.4f}"/>' for x, y, z in np.asarray(mesh.vert_properties)[:, :3])
        return f"<mesh><vertices>{v}</vertices><triangles>" + "".join(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in np.asarray(mesh.tri_verts)) + "</triangles></mesh>"

    def meta(k, v):
        return f'<metadata key="{k}" value="{v}"/>'
    ns = ('unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" '
          'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"')
    cols, oid, k, files, objs, items, conf, plate_conf = math.ceil(math.sqrt(len(pl))), 0, 0, {}, "", "", "", ""
    for i, (plate, parts) in enumerate(pl.items()):
        ox, oy = (i % cols) * BED[0] * 1.2, -(i // cols) * BED[1] * 1.2
        plate_conf += "<plate>" + meta("plater_id", i + 1) + meta("plater_name", plate) + meta("locked", "false")
        for name, part in parts:
            lo, hi = np.min([m.bounding_box()[:3] for m in part.values()], 0), np.max([m.bounding_box()[3:] for m in part.values()], 0)
            mid = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0])
            assert lo[0] >= 1 and lo[1] >= 1 and hi[0] <= BED[0] - 1 and hi[1] <= BED[1] - 1, f"{name} is off the plate"
            k += 1
            comp = pconf = mesh = ""
            for c, m in part.items():
                oid += 1
                solid = Manifold.compose([q for q in m.decompose() if q.volume() > 0.005])
                mesh += f'<object id="{oid}" p:UUID="{k:04x}{oid:04x}-81cb-4c03-9d28-80fed5dfa1dc" type="model">{xml(solid.translate(tuple(-mid)))}</object>'
                comp += f'<component p:path="/3D/Objects/object_{k}.model" objectid="{oid}" p:UUID="{k:04x}{oid:04x}-b206-40ff-9872-83e8017abed1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>'
                pconf += f'<part id="{oid}" subtype="normal_part">' + meta("name", f"{name} {FILAMENTS[c - 1][0]}") + meta("matrix", "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1") + meta("extruder", c) + "</part>"
            oid += 1
            files[f"3D/Objects/object_{k}.model"] = mesh
            objs += f'<object id="{oid}" p:UUID="{oid:08x}-61cb-4c03-9d28-80fed5dfa1dc" type="model"><components>{comp}</components></object>'
            items += f'<item objectid="{oid}" p:UUID="{oid:08x}-b1ec-4553-aec9-835e5b724bb4" transform="1 0 0 0 1 0 0 0 1 {ox + mid[0]:.4f} {oy + mid[1]:.4f} 0" printable="1"/>'
            extra = {"lens": meta("sparse_infill_density", "100%"), "base": meta("sparse_infill_density", "10%")}.get(name, "")
            conf += f'<object id="{oid}">' + meta("name", name) + meta("extruder", min(part)) + extra + pconf + "</object>"
            plate_conf += "<model_instance>" + meta("object_id", oid) + meta("instance_id", 0) + meta("identify_id", 100 + oid) + "</model_instance>"
        plate_conf += "</plate>"
    head = '<?xml version="1.0" encoding="UTF-8"?>'
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr("_rels/.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr("3D/3dmodel.model", f'{head}<model {ns}><metadata name="Application">BambuStudio-02.09.02.62</metadata><metadata name="BambuStudio:3mfVersion">1</metadata>'
                   f'<resources>{objs}</resources><build p:UUID="2c7c17d8-22b5-4d84-8835-1976022ea369">{items}</build></model>')
        z.writestr("3D/_rels/3dmodel.model.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + "".join(
            f'<Relationship Target="/{n}" Id="rel-{q}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>' for q, n in enumerate(files, 1)) + "</Relationships>")
        for n, mesh in files.items():
            z.writestr(n, f'{head}<model {ns}><metadata name="BambuStudio:3mfVersion">1</metadata><resources>{mesh}</resources><build/></model>')
        z.writestr("Metadata/model_settings.config", f"{head}<config>{conf}{plate_conf}</config>")
        z.write(HERE / ("x2d-settings.json" if X2D else "h2d-settings.json"), "Metadata/project_settings.config")      # 0.2 mm Standard; Bambu Studio crashes on a project without one


if __name__ == "__main__":
    parts = build()
    for n, part in parts.items():
        for col, m in part.items():
            assert m.status().name == "NoError" and not m.is_empty(), f"bad mesh: {n} {col}"
        assert sum(q.volume() > 0.5 for q in union(part.values()).decompose()) == 1, f"{n} is in pieces"
    check(world(parts))
    write_project(plates(parts), HERE / ("radar-console-x2d.3mf" if X2D else "radar-console-3d-model.3mf"))
