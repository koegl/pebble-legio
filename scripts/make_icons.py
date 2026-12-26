"""Draw the Pebble Legion app icons (no external assets).

Run: uv run --no-project --with pillow scripts/make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
SS = 4  # supersampling factor
BASE = 512


def pebble(
    d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, body: str, dark: str
) -> None:
    """One round pebble soldier: shadow, body, belly shine, eyes and a headband."""
    d.ellipse(
        (cx - r * 1.05, cy + r * 0.72, cx + r * 1.05, cy + r * 1.12), fill="#1f5a40"
    )
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=dark)
    d.ellipse((cx - r * 0.93, cy - r * 1.0, cx + r * 0.93, cy + r * 0.8), fill=body)
    d.rectangle(
        (cx - r * 0.92, cy - r * 0.62, cx + r * 0.92, cy - r * 0.42), fill="#e2463b"
    )
    for side in (-1, 1):
        ex = cx + side * r * 0.32
        ey = cy - r * 0.08
        d.ellipse(
            (ex - r * 0.17, ey - r * 0.22, ex + r * 0.17, ey + r * 0.22), fill="white"
        )
        d.ellipse(
            (ex - r * 0.08, ey - r * 0.08, ex + r * 0.1, ey + r * 0.16), fill="#20283a"
        )


def draw(size: int) -> Image.Image:
    s = BASE * SS
    img = Image.new("RGB", (s, s), "#3f9b6e")
    d = ImageDraw.Draw(img)
    k = SS
    d.rectangle((0, 0, s, 150 * k), fill="#8fd3f0")
    d.polygon(
        [(200 * k, 150 * k), (312 * k, 150 * k), (470 * k, s), (42 * k, s)],
        fill="#e9b97a",
    )
    d.polygon(
        [(200 * k, 150 * k), (212 * k, 150 * k), (70 * k, s), (42 * k, s)],
        fill="#c98d52",
    )
    d.polygon(
        [(300 * k, 150 * k), (312 * k, 150 * k), (470 * k, s), (442 * k, s)],
        fill="#c98d52",
    )
    # gate
    d.rounded_rectangle(
        (150 * k, 170 * k, 362 * k, 240 * k), radius=14 * k, fill="#4aa3ff"
    )
    bar = 12 * k
    d.rectangle((246 * k, 186 * k, 266 * k, 186 * k + 40 * k), fill="white")
    d.rectangle(
        (236 * k, 206 * k - bar // 2, 276 * k, 206 * k + bar // 2), fill="white"
    )
    for cx, cy, r in [
        (170, 330, 34),
        (342, 330, 34),
        (215, 300, 28),
        (297, 300, 28),
        (256, 285, 24),
    ]:
        pebble(d, cx * k, cy * k, r * k, "#ffd54a", "#d39a1c")
    pebble(d, 256 * k, 390 * k, 70 * k, "#ffd54a", "#d39a1c")
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for name, size in [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]:
        draw(size).save(OUT / name)
        print(f"wrote {OUT / name}")


if __name__ == "__main__":
    main()
