"""
Restaurant showcase assets (public/showcase/*.webp) from the uploaded photos (IMG_20261123_*.jpg, white background).
Run after replacing an image:  python3 scripts/build-showcase.py
 - characters (chef, waitress, waiter, courier): the white background connected to the edges becomes
   transparent, with a 1-px feathered edge (white clothes inside the figure stay white);
 - pizzas and the plate: a clean circular cut (anti-aliased), so they can spin;
 - fork and knife: cut from the plate photo, the plate itself removed from their boxes;
 - the hanging lamp: "white to alpha", so its warm light cone becomes a translucent glow on a dark page.
"""
import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from collections import deque

SRC = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(SRC, 'public', 'showcase')
os.makedirs(OUT, exist_ok=True)
src = lambda n: Image.open(os.path.join(SRC, f'IMG_20261123_{n}.jpg')).convert('RGB')


def flood_alpha(im, tol=232):
    a = np.asarray(im).astype(np.int16)
    h, w, _ = a.shape
    light = a.min(axis=2) >= tol
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert('RGBA')
    out.putalpha(alpha)
    return out


def trim(im, pad=6):
    box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    l, t, r, b = box
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def fit(im, h=None, w=None):
    if h and im.height > h:
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    return im


def circle(im, cx, cy, r, size=520):
    crop = im.crop((cx - r, cy - r, cx + r, cy + r)).resize((size, size), Image.LANCZOS)
    big = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(big).ellipse((4, 4, size * 4 - 4, size * 4 - 4), fill=255)
    mask = big.resize((size, size), Image.LANCZOS)
    out = crop.convert('RGBA')
    out.putalpha(mask)
    return out


def bbox_circle(im, tol=232):
    a = np.asarray(im).astype(int)
    m = a.min(axis=2) < tol
    ys, xs = np.where(m)
    cx, cy = (xs.min() + xs.max()) // 2, (ys.min() + ys.max()) // 2
    r = min(xs.max() - xs.min(), ys.max() - ys.min()) // 2 - 3
    return cx, cy, r


def save(im, name):
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=84, method=6)
    print(name, im.size)


# Characters
for n, name in (('171247_203', 'chef'), ('171248_012', 'waitress'), ('171247_352', 'waiter'), ('171247_523', 'courier')):
    save(fit(trim(flood_alpha(src(n))), h=440), name)

# Pizzas (round)
for n, name in (('171247_708', 'pizza-veggie'), ('171247_818', 'pizza-pepperoni'), ('171248_051', 'pizza-pepperoni-2')):
    im = src(n)
    save(circle(im, *bbox_circle(im)), name)

# Plate, fork, knife (one photo)
plate = src('171247_719')
PC = (667, 361, 260)
save(circle(plate, *PC), 'plate')
cut = flood_alpha(plate)
yy, xx = np.mgrid[0:plate.height, 0:plate.width]
inside = (xx - PC[0]) ** 2 + (yy - PC[1]) ** 2 <= (PC[2] + 16) ** 2
alpha = np.asarray(cut.getchannel('A')).copy()
alpha[inside] = 0
cut.putalpha(Image.fromarray(alpha))
save(fit(trim(cut.crop((250, 60, PC[0] - PC[2] + 60, 660))), h=440), 'fork')
save(fit(trim(cut.crop((PC[0] + PC[2] - 40, 60, 1080, 660))), h=440), 'knife')

# Lamp: only the shade and the bulb (the warm light cone is drawn by CSS, so it can dim and flicker)
lamp = src('171247_304')
a = np.asarray(lamp).astype(int)
ys, xs = np.where(a.max(axis=2) < 120)  # the dark shade
shade = lamp.crop((xs.min() - 12, 0, xs.max() + 12, ys.max() + 8))
lamp_cut = flood_alpha(shade, tol=238)
lamp_cut.putalpha(lamp_cut.getchannel('A').filter(ImageFilter.MinFilter(3)))  # no white fringe on the dark page
save(fit(trim(lamp_cut), w=520), 'lamp')
