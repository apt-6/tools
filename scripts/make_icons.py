#!/usr/bin/env python3
"""Generate the Onionvuln-Ai icon set from hand-authored geometry.

Everything here is drawn with code (Pillow primitives and cubic Bezier
sampling). No generative model, no traced bitmap, no stock art. The same
shield/keyhole mark that appears in ``docs/assets/logo.svg`` is rebuilt here
so the raster and vector icons stay visually identical.

Run from the repository root::

    python3 scripts/make_icons.py

Outputs (all PNG, written to ``docs/assets``):

    icon-512.png          organization / store icon
    icon-192.png          PWA icon
    apple-touch-icon.png  iOS home screen
    favicon-32.png        browser tab fallback
    og.png                1200x630 social preview card
"""

from __future__ import annotations

import os
from typing import Iterable, List, Sequence, Tuple

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "docs", "assets"))

# Brand palette (kept in sync with docs/assets/style.css).
INK = (11, 16, 32)
INK_2 = (21, 29, 56)
LINE = (28, 37, 66)
TEXT = (230, 237, 243)
MUTED = (147, 161, 184)
MINT = (84, 227, 161)
BLUE = (74, 168, 255)

Point = Tuple[float, float]


# --------------------------------------------------------------------------
# geometry helpers
# --------------------------------------------------------------------------
def cubic(p0: Point, c1: Point, c2: Point, p3: Point, steps: int = 96) -> List[Point]:
    """Sample a cubic Bezier curve (inclusive of both endpoints)."""
    out: List[Point] = []
    for i in range(steps + 1):
        t = i / steps
        u = 1.0 - t
        x = u**3 * p0[0] + 3 * u**2 * t * c1[0] + 3 * u * t**2 * c2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u**2 * t * c1[1] + 3 * u * t**2 * c2[1] + t**3 * p3[1]
        out.append((x, y))
    return out


def shield(scale: float = 1.0, center: Point = (256.0, 262.0)) -> List[Point]:
    """The shield outline used by the logo, optionally scaled about a center."""
    segments = [
        ((160, 156), (160, 140), (200, 128), (256, 128)),
        ((256, 128), (312, 128), (352, 140), (352, 156)),
        ((352, 156), (352, 260), (320, 352), (256, 408)),
        ((256, 408), (192, 352), (160, 260), (160, 156)),
    ]
    raw: List[Point] = []
    for p0, c1, c2, p3 in segments:
        pts = cubic(p0, c1, c2, p3)
        raw.extend(pts[:-1] if raw else pts)
    if scale == 1.0:
        return raw
    cx, cy = center
    return [(cx + (x - cx) * scale, cy + (y - cy) * scale) for x, y in raw]


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=radius, fill=255
    )
    return mask


def vertical_gradient(size: int, top: Sequence[int], bottom: Sequence[int]) -> Image.Image:
    """A smooth vertical gradient, built small and upscaled."""
    strip = Image.new("RGB", (1, 256))
    px = strip.load()
    for y in range(256):
        t = y / 255.0
        px[0, y] = tuple(round(a + (b - a) * t) for a, b in zip(top, bottom))
    return strip.resize((size, size), Image.BICUBIC)


def diagonal_gradient(size: int, a: Sequence[int], b: Sequence[int]) -> Image.Image:
    """Corner-to-corner gradient, approximated by a rotated linear ramp."""
    big = vertical_gradient(size * 2, a, b)
    big = big.rotate(-45, resample=Image.BICUBIC, expand=False)
    offset = size // 2
    return big.crop((offset, offset, offset + size, offset + size))


def draw_path(draw: ImageDraw.ImageDraw, points: Iterable[Point], width: int) -> None:
    pts = [(round(x), round(y)) for x, y in points]
    pts.append(pts[0])
    draw.line(pts, fill=255, width=width, joint="curve")


# --------------------------------------------------------------------------
# icon
# --------------------------------------------------------------------------
def make_icon(size: int = 1024) -> Image.Image:
    """Render the square app icon at an arbitrary size (supersampled)."""
    s = size * 2  # draw large, then downscale for clean edges
    k = s / 512.0

    bg = diagonal_gradient(s, (13, 20, 36), (21, 29, 56))
    icon = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    icon.paste(bg, (0, 0), rounded_mask(s, round(112 * k)))

    # thin inner ring, classic framing
    ring = Image.new("L", (s, s), 0)
    ImageDraw.Draw(ring).ellipse(
        (round(68 * k), round(68 * k), round(444 * k), round(444 * k)),
        outline=90,
        width=max(1, round(2 * k)),
    )
    icon.paste(Image.new("RGBA", (s, s), LINE + (255,)), (0, 0), ring)

    # gradient used for the mark
    grad = vertical_gradient(s, MINT, BLUE)

    # inner shield: quieter echo of the outline
    inner = Image.new("L", (s, s), 0)
    draw_path(
        ImageDraw.Draw(inner),
        [(x * k, y * k) for x, y in shield(0.66)],
        max(1, round(7 * k)),
    )
    inner = inner.point(lambda v: round(v * 0.45))
    icon.paste(grad, (0, 0), inner)

    # main shield outline + keyhole, one mask so the gradient is continuous
    mark = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mark)
    draw_path(md, [(x * k, y * k) for x, y in shield()], max(2, round(12 * k)))

    cx, cy, r = 256 * k, 238 * k, 30 * k
    md.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    md.polygon(
        [
            (round(244 * k), round(cy)),
            (round(268 * k), round(cy)),
            (round(260 * k), round(300 * k)),
            (round(252 * k), round(300 * k)),
        ],
        fill=255,
    )
    icon.paste(grad, (0, 0), mark)

    return icon.resize((size, size), Image.LANCZOS)


# --------------------------------------------------------------------------
# social card
# --------------------------------------------------------------------------
def _font(name: str, size: int) -> ImageFont.FreeTypeFont:
    path = os.path.join("/usr/share/fonts/truetype/dejavu", name)
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def make_og(width: int = 1200, height: int = 630) -> Image.Image:
    card = Image.new("RGB", (width, height), INK)

    # soft radial glow in the upper right, mirroring the site background
    gw, gh = width // 4, height // 4
    glow = Image.new("L", (gw, gh), 0)
    gpx = glow.load()
    gcx, gcy = gw * 0.82, -gh * 0.05
    gr = gw * 0.72
    for y in range(gh):
        for x in range(gw):
            d = (((x - gcx) ** 2 + (y - gcy) ** 2) ** 0.5) / gr
            if d < 1.0:
                gpx[x, y] = round(96 * (1.0 - d) ** 2)
    glow = glow.resize((width, height), Image.BICUBIC)
    card.paste(Image.new("RGB", (width, height), (22, 34, 74)), (0, 0), glow)

    d = ImageDraw.Draw(card)
    d.rounded_rectangle((64, 56, 1136, 574), radius=26, outline=LINE, width=2)

    icon = make_icon(150).convert("RGBA")
    card.paste(icon, (104, 100), icon)

    d.text((280, 104), "Onionvuln-Ai", font=_font("DejaVuSans-Bold.ttf", 58), fill=TEXT)
    d.text((282, 172), "T O O L S", font=_font("DejaVuSans.ttf", 22), fill=MINT)

    d.text(
        (104, 300),
        "Privacy tools that run in your browser.",
        font=_font("DejaVuSans-Bold.ttf", 44),
        fill=TEXT,
    )
    d.text(
        (104, 362),
        "Paste a log or a URL. Nothing is uploaded, stored or tracked.",
        font=_font("DejaVuSans.ttf", 26),
        fill=MUTED,
    )

    chips = ["masklog · redact logs", "linkclean · clean URLs"]
    x = 104
    for label in chips:
        f = _font("DejaVuSansMono.ttf", 22)
        w = d.textlength(label, font=f)
        d.rounded_rectangle((x, 444, x + w + 40, 502), radius=29, fill=(15, 23, 40), outline=LINE)
        d.text((x + 20, 460), label, font=f, fill=(200, 214, 232))
        x += w + 60

    d.line((104, 528, 1096, 528), fill=LINE, width=2)
    d.text(
        (104, 546),
        "apt-6.github.io/tools",
        font=_font("DejaVuSansMono.ttf", 22),
        fill=BLUE,
    )
    d.text(
        (900, 546),
        "no uploads · no accounts",
        font=_font("DejaVuSans.ttf", 20),
        fill=MUTED,
    )
    return card


def main() -> None:
    os.makedirs(OUT, exist_ok=True)

    master = make_icon(1024)
    for name, size in (
        ("icon-512.png", 512),
        ("icon-192.png", 192),
        ("apple-touch-icon.png", 180),
        ("favicon-32.png", 32),
    ):
        master.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
        print("wrote", os.path.join(OUT, name))

    make_og().save(os.path.join(OUT, "og.png"), optimize=True)
    print("wrote", os.path.join(OUT, "og.png"))


if __name__ == "__main__":
    main()
