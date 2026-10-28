#!/usr/bin/env python3
"""Extract Peliarena's own brand art from the approved review renders.

This is a development-only helper. It reads the approved, project-owned
reference PNGs from the main checkout (read-only) and writes only the cropped
brand assets used by the web app. The review PNGs themselves are not copied
into this worktree and no full page / button / table / number crop is produced.
The P3 title assets are independent brush-lettering crops with their paper
background removed so they can sit on the app paper without a pasted rectangle.

Usage:
    python3 scripts/extract-assets.py
    python3 scripts/extract-assets.py --source /path/to/handdrawn-full-v2
"""

from __future__ import annotations

import argparse
import hashlib
import math
from pathlib import Path

from PIL import Image

DEFAULT_SOURCE = Path(
    "/srv/data/projects/pelican-battle/docs/design/review-assets/handdrawn-full-v2"
)
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "web" / "assets" / "hand"

# (source page, crop box in source pixels, output file, role, cut-paper alpha)
# The last six entries are the P3 bounded art-title set from PLAN v1.2/v1.4.
# They contain only brush lettering / brush underline / small sparks, never a
# table, button, number, full-page or full-pelican crop.
ASSETS = [
    (
        "desktop/01-首页-紧凑按钮.png",
        (48, 18, 350, 108),
        "logo.webp",
        "wordmark + pelican doodle",
        False,
    ),
    (
        "desktop/01-首页-紧凑按钮.png",
        (62, 118, 728, 393),
        "title.webp",
        "hand-lettered title + crown + brush underline",
        False,
    ),
    (
        "desktop/01-首页-紧凑按钮.png",
        (720, 108, 1555, 900),
        "hero.webp",
        "independent pelican-on-bicycle illustration",
        False,
    ),
    (
        "desktop/03-趣味加载.png",
        (280, 90, 1300, 630),
        "loading.webp",
        "independent two-pelican repair illustration",
        False,
    ),
    (
        "desktop/07-完赛结果.png",
        (450, 78, 1140, 190),
        "result-title.webp",
        "result page brush title",
        True,
    ),
    (
        "desktop/09-鹈鹕榜单.png",
        (75, 90, 560, 208),
        "ranking-title.webp",
        "leaderboard brush title + trophy",
        True,
    ),
    (
        "desktop/08-分享预览.png",
        (850, 105, 1535, 375),
        "share-title.webp",
        "desktop share brush title",
        True,
    ),
    (
        "phone/06-手机分享保存.png",
        (140, 155, 740, 445),
        "phone-share-title.webp",
        "phone share brush title",
        True,
    ),
    (
        "desktop/10-鹈鹕详情.png",
        (320, 165, 665, 275),
        "detail-title.webp",
        "entry detail brush title",
        True,
    ),
    (
        "desktop/11-统一提示词.png",
        (310, 170, 1215, 335),
        "prompt-title.webp",
        "prompt dialog brush title",
        True,
    ),
]


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def remove_paper(image: Image.Image, low: int = 8, high: int = 40) -> Image.Image:
    """Turn the flat render paper into transparency while keeping the ink edge.

    The approved renders sit on a very light, almost uniform paper. Sampling the
    border gives a local background colour; pixels within `low` distance become
    fully transparent, and the next `high - low` levels feather the brush edge.
    Yellow marks and dark ink are far outside that range and stay opaque.
    """
    border = []
    for x in range(image.width):
        border.append(image.getpixel((x, 0)))
        border.append(image.getpixel((x, image.height - 1)))
    for y in range(image.height):
        border.append(image.getpixel((0, y)))
        border.append(image.getpixel((image.width - 1, y)))
    background = tuple(
        sorted(pixel[channel] for pixel in border)[len(border) // 2] for channel in range(3)
    )
    out = Image.new("RGBA", image.size)
    for y in range(image.height):
        for x in range(image.width):
            pixel = image.getpixel((x, y))
            distance = math.sqrt(
                sum((pixel[channel] - background[channel]) ** 2 for channel in range(3))
            )
            alpha = max(0.0, min(1.0, (distance - low) / (high - low)))
            out.putpixel((x, y), (*pixel, round(alpha * 255)))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--quality", type=int, default=92)
    args = parser.parse_args()

    if not args.source.is_dir():
        raise SystemExit(f"source directory not found: {args.source}")
    args.out.mkdir(parents=True, exist_ok=True)

    cache: dict[Path, Image.Image] = {}
    for rel, box, name, role, cut_paper in ASSETS:
        source = args.source / rel
        if not source.is_file():
            raise SystemExit(f"missing approved render: {source}")
        image = cache.get(source)
        if image is None:
            image = Image.open(source).convert("RGB")
            cache[source] = image
        crop = image.crop(box).convert("RGB")
        if cut_paper:
            crop = remove_paper(crop)
        target = args.out / name
        crop.save(target, "WEBP", quality=args.quality, method=6)
        data = target.read_bytes()
        print(
            f"{name:12} {crop.width:4}x{crop.height:<4} "
            f"{len(data):7} bytes  sha256:{digest(data)[:16]}  {role}"
        )

    paper = Image.open(args.source / ASSETS[0][0]).convert("RGB").getpixel((10, 10))
    print(f"paper colour sampled from row 0: #{paper[0]:02x}{paper[1]:02x}{paper[2]:02x}")
    print("done: brand art and the bounded P3 brush titles were extracted")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
