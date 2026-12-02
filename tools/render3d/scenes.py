import numpy as np, sys, math
from PIL import Image
sys.path.insert(0, "tools/render3d")
from render import *

# palette: 0 navy, 1 paper, 2 gold, 3 magenta, 4 earth(tex), 5 grey, 6 moon, 7 sky, 8 ink
PAL = C("#2B4677", "#F4F7FA", "#F2B429", "#C0167A", "#3C7FD0", "#9AAABB", "#FFD66B", "#62B6F0", "#16294A")

earth = np.asarray(Image.open("earth.jpg").convert("RGB")).astype(float) / 255
def tex_earth(base, mat, q, n, c=np.zeros(3)):
    m = mat == 4
    if m.any():
        r = q[m] - c; r = r / np.linalg.norm(r, axis=-1, keepdims=True)
        lon = np.arctan2(r[:, 0], r[:, 2]); lat = np.arcsin(np.clip(r[:, 1], -1, 1))
        H, W, _ = earth.shape
        x = ((lon / (2 * np.pi) + 0.5 + 0.12) % 1 * (W - 1)).astype(int)
        y = ((0.5 - lat / np.pi) * (H - 1)).astype(int)
        base = base.copy(); base[m] = earth[y, x] * 1.15
    return base

A = lambda *v: np.array(v, float)
out = "tools/render3d/out/"

def clock():
    P = []
    P += [(lambda p: cyl_z(p, A(0, -.05, 0), 1.0, .3, .14), 0)]
    P += [(lambda p: cyl_z(p, A(0, -.05, .24), .78, .1, .05), 1)]
    P += [(lambda p: rbox(p, A(0, .2, .36), (.07, .3, .04), .03), 8)]
    P += [(lambda p: rbox(p, A(.24, -.05, .36), (.32, .06, .04), .03), 8)]
    P += [(lambda p: sphere(p, A(0, -.05, .38), .1), 3)]
    P += [(lambda p: sphere(p, A(-.66, .86, -.05), .32), 2), (lambda p: sphere(p, A(.66, .86, -.05), .32), 2)]
    P += [(lambda p: capsule(p, (-.55, -.9, 0), (-.75, -1.15, 0), .09), 0), (lambda p: capsule(p, (.55, -.9, 0), (.75, -1.15, 0), .09), 0)]
    for k in range(12):
        a = k * math.pi / 6; r = .62
        P += [(lambda p, a=a: sphere(p, A(r * math.sin(a), -.05 + r * math.cos(a), .34), .045 if k % 3 else .07), 0 if k % 3 else 3)]
    return Scene(P, (12, -24, 0), PAL)

def globe():
    P = [(lambda p: sphere(p, A(0, .12, 0), .92), 4),
         (lambda p: torus_xy(p, A(0, .12, 0), 1.08, .06), 2),
         (lambda p: capsule(p, (0, -1.0, 0), (0, -1.25, 0), .09), 2),
         (lambda p: cyl_y(p, A(0, -1.3, 0), .5, .08, .05), 0)]
    s = Scene(P, (14, -30, 0), PAL)
    s.tex = lambda b, m, q, n: tex_earth(b, m, q, n, A(0, .12, 0)); return s

def crew():
    P = [(lambda p: sphere(p, A(-.42, .5, -.15), .33), 0),
         (lambda p: rcone(p, (-.42, -.85, -.15), (-.42, -.2, -.15), .55, .32), 0),
         (lambda p: sphere(p, A(.45, .3, .25), .3), 2),
         (lambda p: rcone(p, (.45, -.95, .25), (.45, -.35, .25), .5, .28), 2),
         (lambda p: sphere(p, A(.85, .75, -.2), .12), 3)]
    return Scene(P, (10, -22, 0), PAL)

def news():
    P = [(lambda p: rbox(p, A(.12, .08, -.18), (.8, 1.0, .05), .04), 5),
         (lambda p: rbox(p, A(0, 0, 0), (.82, 1.05, .07), .05), 1),
         (lambda p: rbox(p, A(0, .74, .07), (.62, .12, .03), .02), 8)]
    for y in (.38, .18, -.02):
        P += [(lambda p, y=y: rbox(p, A(0, y, .07), (.62, .045, .02), .02), 5)]
    P += [(lambda p: rbox(p, A(-.32, -.56, .07), (.3, .26, .03), .03), 3)]
    for y in (-.38, -.56, -.74):
        P += [(lambda p, y=y: rbox(p, A(.33, y, .07), (.27, .04, .02), .02), 5)]
    return Scene(P, (14, -26, 4), PAL)

def moon():
    P = [(lambda p: np.maximum(cyl_z(p, A(0, 0, 0), 1.0, .32, .3), -cyl_z(p, A(.5, .32, 0), .82, 1.0, 0)) - .02, 6),
         (lambda p: sphere(p, A(.75, .7, .1), .12), 2),
         (lambda p: sphere(p, A(1.0, .2, 0), .08), 1),
         (lambda p: sphere(p, A(.55, 1.05, -.1), .07), 3)]
    return Scene(P, (10, -26, -8), PAL)

def crown():
    def band(p):
        o = cyl_y(p, A(0, -.35, 0), .9, .32, .06)
        i = cyl_y(p, A(0, -.35, 0), .74, .6, 0)
        return np.maximum(o, -i)
    P = [(band, 2), (lambda p: torus_xz(p, A(0, -.68, 0), .86, .1), 2)]
    for k in range(5):
        a = math.radians(-90 + k * 45 - 0)  # spread round the front
        x, z = .82 * math.sin(math.radians(-80 + k * 40)), .82 * math.cos(math.radians(-80 + k * 40))
        top = .75 if k == 2 else .55
        P += [(lambda p, x=x, z=z, top=top: rcone(p, (x, -.1, z), (x, top, z), .22, .04), 2),
              (lambda p, x=x, z=z, top=top: sphere(p, A(x, top + .08, z), .11), 2 if k % 2 else 1)]
    for k in range(3):
        x, z = .9 * math.sin(math.radians(-40 + k * 40)), .9 * math.cos(math.radians(-40 + k * 40))
        P += [(lambda p, x=x, z=z: sphere(p, A(x, -.35, z), .13), 3)]
    return Scene(P, (22, -18, 0), PAL)

def notebook():
    P = [(lambda p: rbox(p, A(.04, 0, 0), (.76, 1.0, .11), .03), 1),
         (lambda p: rbox(p, A(0, 0, .14), (.82, 1.05, .035), .04), 3),
         (lambda p: rbox(p, A(0, 0, -.14), (.82, 1.05, .035), .04), 3),
         (lambda p: rbox(p, A(.52, 0, 0), (.05, 1.07, .2), .02), 2),
         (lambda p: rbox(p, A(-.1, .45, .18), (.4, .14, .01), .01), 1)]
    for y in np.linspace(-.8, .8, 6):
        P += [(lambda p, y=y: torus_xz(p, A(-.8, y, 0), .17, .04), 0)]
    return Scene(P, (12, -32, 0), PAL)

def phone():
    P = [(lambda p: rbox(p, A(0, 0, 0), (.62, 1.2, .1), .14), 8),
         (lambda p: rbox(p, A(0, 0, .09), (.54, 1.1, .02), .11), 7),
         (lambda p: rbox(p, A(-.2, .55, .12), (.2, .2, .03), .06), 2),
         (lambda p: rbox(p, A(.22, .55, .12), (.2, .2, .03), .06), 3),
         (lambda p: rbox(p, A(0, .05, .12), (.42, .14, .03), .06), 1),
         (lambda p: rbox(p, A(0, -.35, .12), (.42, .14, .03), .06), 1),
         (lambda p: rbox(p, A(0, -.9, .12), (.2, .04, .02), .02), 1)]
    return Scene(P, (10, -28, 6), PAL)

def pin():
    body = lambda p: smin(sphere(p, A(0, .4, 0), .62), rcone(p, (0, -.95, 0), (0, .2, 0), .04, .5), .1)
    P = [(body, 3), (lambda p: cyl_z(p, A(0, .42, .45), .24, .2, .08), 1),
         (lambda p: cyl_y(p, A(0, -1.05, 0), .55, .03, .02), 0)]
    return Scene(P, (16, -24, 0), PAL)

def roster():
    P = [(lambda p: rbox(p, A(0, -.1, 0), (.92, .9, .09), .1), 1),
         (lambda p: rbox(p, A(0, .62, .03), (.92, .2, .1), .1), 3),
         (lambda p: capsule(p, (-.45, .95, .05), (-.45, .7, .05), .07), 0),
         (lambda p: capsule(p, (.45, .95, .05), (.45, .7, .05), .07), 0)]
    for i in range(4):
        for j in range(3):
            m = 2 if (i, j) in ((1, 0), (3, 2)) else (3 if (i, j) == (2, 1) else 5)
            P += [(lambda p, i=i, j=j: rbox(p, A(-.6 + i * .4, .15 - j * .33, .1), (.13, .11, .03), .03), m)]
    P += [(lambda p: cyl_z(p, A(.72, -.72, .3), .36, .09, .06), 2),
          (lambda p: capsule(p, (.72, -.92, .42), (.72, -.55, .42), .05), 1),
          (lambda p: capsule(p, (.72, -.5, .42), (.58, -.66, .42), .05), 1),
          (lambda p: capsule(p, (.72, -.5, .42), (.86, -.66, .42), .05), 1)]
    return Scene(P, (12, -26, 0), PAL)

def suitcase():
    handle = lambda p: np.maximum(torus_xy(p, A(0, .72, 0), .3, .08), -(p[:, 1] - .72))
    P = [(lambda p: rbox(p, A(0, -.1, 0), (.95, .72, .38), .16), 2), (handle, 0),
         (lambda p: rbox(p, A(-.48, -.1, 0), (.07, .74, .4), .03), 0),
         (lambda p: rbox(p, A(.48, -.1, 0), (.07, .74, .4), .03), 0),
         (lambda p: cyl_z(p, A(.05, -.05, .39), .18, .03, .02), 3),
         (lambda p: sphere(p, A(-.7, -.92, .25), .1), 8), (lambda p: sphere(p, A(.7, -.92, .25), .1), 8)]
    return Scene(P, (14, -30, 0), PAL)

def coins():
    P = []
    for i in range(4):
        P += [(lambda p, i=i: cyl_y(p, A(-.3 + .03 * i, -.85 + i * .2, 0), .62, .09, .04), 2)]
    P += [(lambda p: cyl_z(p, A(.45, -.05, .35), .62, .1, .05), 2),
          (lambda p: cyl_z(p, A(.45, -.05, .44), .42, .04, .02), 6),
          (lambda p: rbox(p, A(.45, -.05, .48), (.07, .26, .03), .03), 3)]
    return Scene(P, (16, -26, 0), PAL)

if __name__ == "__main__":
    import os, time; os.makedirs(out, exist_ok=True)
    names = sys.argv[1:] or ["coins", "clock", "globe", "crew", "news", "moon", "crown", "notebook", "phone", "pin", "roster", "suitcase"]
    for nm in names:
        t = time.time(); render(globals()[nm](), out + nm + ".webp"); print(nm, round(time.time() - t, 1))
