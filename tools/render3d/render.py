# Tiny SDF ray-marcher: renders glossy "clay" 3D icons for the Layover Logbook website.
import numpy as np, sys, math
from PIL import Image, ImageFilter

S = 600          # render size (downsampled 2x for antialiasing)
OUT = 300

def norm(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def length(a): return np.sqrt((a * a).sum(-1))

# ---------- primitives (p: (N,3)) ----------
def sphere(p, c, r): return length(p - c) - r
def rbox(p, c, b, r):
    q = np.abs(p - c) - (np.array(b) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def torus_xy(p, c, R, r):  # ring lying in the xy plane (faces camera)
    q = p - c
    a = np.sqrt(q[:, 0]**2 + q[:, 1]**2) - R
    return np.sqrt(a**2 + q[:, 2]**2) - r
def torus_xz(p, c, R, r):
    q = p - c
    a = np.sqrt(q[:, 0]**2 + q[:, 2]**2) - R
    return np.sqrt(a**2 + q[:, 1]**2) - r
def cyl_z(p, c, r, h, rr=0.0):  # disc facing camera (axis z)
    q = p - c
    d = np.stack([np.sqrt(q[:, 0]**2 + q[:, 1]**2) - r + rr, np.abs(q[:, 2]) - h + rr], -1)
    return np.minimum(d.max(-1), 0) + length(np.maximum(d, 0)) - rr
def cyl_y(p, c, r, h, rr=0.0):
    q = p - c
    d = np.stack([np.sqrt(q[:, 0]**2 + q[:, 2]**2) - r + rr, np.abs(q[:, 1]) - h + rr], -1)
    return np.minimum(d.max(-1), 0) + length(np.maximum(d, 0)) - rr
def capsule(p, a, b, r):
    a = np.array(a, float); b = np.array(b, float)
    pa = p - a; ba = b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return length(pa - h[:, None] * ba) - r
def rcone(p, a, b, ra, rb):  # rounded cone between a(ra) and b(rb)
    a = np.array(a, float); b = np.array(b, float)
    ba = b - a; l2 = ba @ ba; rr = ra - rb; a2 = l2 - rr * rr; il2 = 1 / l2
    pa = p - a; y = pa @ ba; z = y - l2
    xv = pa * l2 - y[:, None] * ba; x2 = (xv * xv).sum(-1); y2 = y * y * l2; z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d = np.where(np.sign(z) * a2 * z2 > k, np.sqrt(x2 + z2) * il2 - rb,
        np.where(np.sign(y) * a2 * y2 < k, np.sqrt(x2 + y2) * il2 - ra,
                 (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - ra))
    return d
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

def rot(ax, ay, az=0):
    ax, ay, az = map(math.radians, (ax, ay, az))
    Rx = np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
    Ry = np.array([[math.cos(ay), 0, math.sin(ay)], [0, 1, 0], [-math.sin(ay), 0, math.cos(ay)]])
    Rz = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx

class Scene:
    def __init__(self, parts, tilt=(18, -28, 0), colors=None, tex=None, scale=1.0):
        self.parts = parts          # list of (fn(p)->d, material_id)
        self.R = rot(*tilt); self.colors = colors; self.tex = tex; self.scale = scale
    def eval(self, p):
        q = (p / self.scale) @ self.R  # world -> object
        ds = np.stack([f(q) for f, _ in self.parts], -1)
        i = ds.argmin(-1)
        return ds.min(-1) * self.scale, np.array([m for _, m in self.parts])[i], q

def render(scene, path):
    ys, xs = np.mgrid[0:S, 0:S]
    u = (xs + 0.5) / S * 2 - 1; v = 1 - (ys + 0.5) / S * 2
    ro = np.array([0, 0, 6.0]); fov = 0.38
    rd = norm(np.stack([u * fov, v * fov, -np.ones_like(u)], -1).reshape(-1, 3))
    N = rd.shape[0]
    t = np.full(N, 3.5); hit = np.zeros(N, bool); alive = np.ones(N, bool)
    for _ in range(140):
        idx = np.where(alive)[0]
        if not len(idx): break
        p = ro + rd[idx] * t[idx, None]
        d, _, _ = scene.eval(p)
        h = d < 0.0015
        hit[idx[h]] = True; alive[idx[h]] = False
        t[idx] += np.where(h, 0, d * 0.9)
        far = t[idx] > 9; alive[idx[far]] = False
    img = np.zeros((N, 4))
    hi = np.where(hit)[0]
    p = ro + rd[hi] * t[hi, None]
    d0, mat, q = scene.eval(p)
    e = 0.0015
    n = np.stack([scene.eval(p + np.array(o))[0] - scene.eval(p - np.array(o))[0]
                  for o in ([e, 0, 0], [0, e, 0], [0, 0, e])], -1)
    n = norm(n)
    L = norm(np.array([-0.55, 0.85, 0.75]))
    # soft shadow
    sh = np.ones(len(hi)); ts = np.full(len(hi), 0.02)
    for _ in range(36):
        dd, _, _ = scene.eval(p + n * 0.003 + L * ts[:, None])
        sh = np.minimum(sh, np.clip(10 * dd / ts, 0, 1)); ts += np.clip(dd, 0.02, 0.25)
    # ambient occlusion
    ao = np.zeros(len(hi))
    for k in range(1, 6):
        hk = 0.04 * k
        dd, _, _ = scene.eval(p + n * hk)
        ao += (hk - dd) / (2 ** k)
    ao = np.clip(1 - 3.0 * ao, 0, 1)
    base = scene.colors[mat]
    if scene.tex: base = scene.tex(base, mat, q, n)
    V = -rd[hi]
    diff = np.clip((n * L).sum(-1), 0, 1) * sh
    hemi = 0.55 + 0.45 * n[:, 1]
    Rf = 2 * (n * L).sum(-1)[:, None] * n - L
    spec = np.clip((Rf * V).sum(-1), 0, 1) ** 36 * sh
    fres = (1 - np.clip((n * V).sum(-1), 0, 1)) ** 3
    gloss = np.where(scene.gloss_mask(mat) if hasattr(scene, 'gloss_mask') else True, 1.0, 0.25)
    col = base * (0.42 * hemi * ao + 0.85 * diff)[:, None] + (0.55 * spec * gloss)[:, None] \
          + (0.18 * fres * ao)[:, None] * np.array([0.85, 0.9, 1.0])
    col = col / (1 + col * 0.35) * 1.25          # gentle tonemap
    col = np.clip(col, 0, 1) ** (1 / 1.15)
    img[hi, :3] = col; img[hi, 3] = 1
    im = (img.reshape(S, S, 4) * 255).astype(np.uint8)
    obj = Image.fromarray(im, "RGBA")
    # contact shadow under the object
    a = np.array(obj.split()[3]).astype(float)
    cols = np.where(a.any(0))[0]; rows = np.where(a.any(1))[0]
    sh_img = Image.new("L", (S, S), 0)
    if len(cols):
        from PIL import ImageDraw
        dr = ImageDraw.Draw(sh_img)
        cx = (cols[0] + cols[-1]) / 2; w = (cols[-1] - cols[0]) * 0.42; y = rows[-1] + S * 0.012
        dr.ellipse([cx - w, y - S * 0.03, cx + w, y + S * 0.03], fill=95)
        sh_img = sh_img.filter(ImageFilter.GaussianBlur(S * 0.025))
    bg = Image.new("RGBA", (S, S), (19, 35, 63, 0)); bg.putalpha(sh_img)
    out = Image.alpha_composite(bg, obj).resize((OUT, OUT), Image.LANCZOS)
    out.save(path, "WEBP", quality=88, method=6)
    out.save(path.replace(".webp", ".png"))

C = lambda *h: np.array([[int(x[i:i + 2], 16) / 255 for i in (1, 3, 5)] for x in h])
