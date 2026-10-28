#!/usr/bin/env python3
"""Extract Peliarena's own brand art from the approved review renders.

This is a development-only helper. It reads the approved, project-owned
reference PNGs from the main checkout (read-only) and writes only the four
cropped brand assets used by the web app. The review PNGs themselves are not
copied into this worktree and no full page / button / table crop is produced.

Usage:
    python3 scripts/extract-assets.py
    python3 scripts/extract-assets.py --source /path/to/handdrawn-full-v2
"""

from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

from PIL import Image

DEFAULT_SOURCE = Path(
    "/srv/data/projects/pelican-battle/docs/design/review-assets/handdrawn-full-v2"
)
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "web" / "assets" / "hand"

# (source page, crop box in source pixels, output file, role)
ASSETS = [
    (
        "desktop/01-首页-紧凑按钮.png",
        (48, 18, 350, 108),
        "logo.webp",
        "wordmark + pelican doodle",
    ),
    (
        "desktop/01-首页-紧凑按钮.png",
        (62, 118, 728, 393),
        "title.webp",
        "hand-lettered title + crown + brush underline",
    ),
    (
        "desktop/01-首页-紧凑按钮.png",
        (720, 108, 1555, 900),
        "hero.webp",
        "independent pelican-on-bicycle illustration",
    ),
    (
        "desktop/03-趣味加载.png",
        (280, 90, 1300, 630),
        "loading.webp",
        "independent two-pelican repair illustration",
    ),
]


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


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
    for rel, box, name, role in ASSETS:
        source = args.source / rel
        if not source.is_file():
            raise SystemExit(f"missing approved render: {source}")
        image = cache.get(source)
        if image is None:
            image = Image.open(source).convert("RGB")
            cache[source] = image
        crop = image.crop(box)
        target = args.out / name
        crop.save(target, "WEBP", quality=args.quality, method=6)
        data = target.read_bytes()
        print(
            f"{name:12} {crop.width:4}x{crop.height:<4} "
            f"{len(data):7} bytes  sha256:{digest(data)[:16]}  {role}"
        )

    paper = Image.open(args.source / ASSETS[0][0]).convert("RGB").getpixel((10, 10))
    print(f"paper colour sampled from row 0: #{paper[0]:02x}{paper[1]:02x}{paper[2]:02x}")
    print("done: only logo/title/hero/loading brand art was extracted")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
