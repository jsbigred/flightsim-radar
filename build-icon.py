# Draws the app icon: public/icon.png for the iPad and icon.ico for Windows. Needs Pillow. Run: python build-icon.py
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter
HERE = Path(__file__).parent; N = 2048; C = N / 2
def disc(r): 
    m = Image.new('L', (N, N)); ImageDraw.Draw(m).ellipse([C - r, C - r, C + r, C + r], fill=255); return m
def at(deg, r): return C + r * math.sin(math.radians(deg)), C - r * math.cos(math.radians(deg))
def vgrad(a, b):
    g = Image.new('RGB', (1, N))
    for y in range(N): g.putpixel((0, y), tuple(round(p + (q - p) * y / N) for p, q in zip(a, b)))
    return g.resize((N, N))
def rgrad(a, b, r):
    k = 256; g = Image.new('RGB', (k, k)); px = g.load()
    for y in range(k):
        for x in range(k):
            t = min(1, math.hypot(x - k / 2, y - k / 2) * N / k / r); px[x, y] = tuple(round(p + (q - p) * t) for p, q in zip(a, b))
    return g.resize((N, N), Image.BICUBIC)
def plane(size, fill):   # top view, nose up
    s = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(s); u = size / 100
    half = [(0, -50), (5, -42), (7, -30), (7, -13), (48, 14), (48, 23), (7, 10), (5, 34), (18, 44), (18, 50), (0, 45)]
    d.polygon([(C + x * u, C + y * u) for x, y in half + [(-x, y) for x, y in half[::-1]]], fill=fill); return s

def icon(small):
    im = vgrad((222, 204, 160), (184, 162, 116)).convert('RGBA')
    R_BEZ, R = (960, 800) if small else (900, 640)
    sh = disc(R_BEZ + 12).filter(ImageFilter.GaussianBlur(40)); sh = ImageChops.offset(sh, 0, 34)
    im.paste((0, 0, 0), (0, 0), sh.point(lambda v: v * 0.55))
    im.paste(vgrad((62, 62, 66), (14, 14, 16)), (0, 0), disc(R_BEZ)); im.paste(vgrad((20, 20, 22), (38, 38, 42)), (0, 0), disc(R_BEZ - 44))
    d = ImageDraw.Draw(im)
    if not small:
        for a in range(0, 360, 10):
            big = a % 30 == 0
            d.line([at(a, R + 34), at(a, R + (150 if big else 96))], fill=(246, 200, 40), width=26 if big else 13)
    im.paste((4, 4, 4), (0, 0), disc(R + 12)); im.paste(rgrad((12, 88, 40), (2, 26, 11), R), (0, 0), disc(R))
    scope = Image.new('RGBA', (N, N)); sd = ImageDraw.Draw(scope); G = (84, 255, 140)
    for k in ((1 / 3, 2 / 3) if not small else (.5,)):
        sd.ellipse([C - R * k, C - R * k, C + R * k, C + R * k], outline=G + (110,), width=11 if not small else 30)
    beam = 48; wedge = Image.new('RGBA', (N, N)); wd = ImageDraw.Draw(wedge); span = 100
    for i in range(span * 2):
        a = beam - 90 - i / 2; wd.pieslice([C - R, C - R, C + R, C + R], a - .6, a, fill=G + (int(175 * (1 - i / span / 2) ** 1.6),))
    scope.alpha_composite(wedge); sd = ImageDraw.Draw(scope); sd.line([(C, C), at(beam, R)], fill=(200, 255, 215, 255), width=20 if not small else 44)
    for deg, r, s in ((-72, .66, 1), (150, .60, 1), (218, .74, .8)) if not small else ((200, .55, 2.2),):
        x, y = at(deg, R * r); q = 34 * s; sd.ellipse([x - q, y - q, x + q, y + q], fill=G + (255,))
    if not small:
        p = plane(370, (236, 255, 242, 255)).rotate(38, Image.BICUBIC)
        scope.alpha_composite(p)
    glow = scope.filter(ImageFilter.GaussianBlur(26)); full = Image.new('RGBA', (N, N)); full.alpha_composite(glow); full.alpha_composite(scope)
    full.putalpha(ImageChops.multiply(full.getchannel('A'), disc(R))); im.alpha_composite(full)
    hi = Image.new('L', (N, N)); ImageDraw.Draw(hi).ellipse([C - R * .82, C - R * .97, C + R * .82, C + R * .25], fill=46)   # glass
    hi = ImageChops.multiply(hi, vgrad((255,) * 3, (0,) * 3).convert('L').point(lambda v: max(0, v * 2 - 255))); im.paste((255, 255, 255), (0, 0), hi)
    return im
big, small = icon(False), icon(True)
mask = Image.new('L', (N, N)); ImageDraw.Draw(mask).rounded_rectangle([0, 0, N - 1, N - 1], N * .2, fill=255)
def win(src, s): q = src.copy(); q.putalpha(mask); return q.resize((s, s), Image.LANCZOS)
big.convert('RGB').resize((180, 180), Image.LANCZOS).save(HERE / 'public' / 'icon.png')
sizes = [256, 128, 64, 48, 40, 32, 24, 20, 16]; ims = [win(big if s >= 48 else small, s) for s in sizes]
ims[0].save(HERE / 'icon.ico', format='ICO', sizes=[(s, s) for s in sizes], append_images=ims[1:])
