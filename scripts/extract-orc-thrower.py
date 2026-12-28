"""Cut the axe-throwing orc from its approved concept, keeping the dark shoulder wrap.

Run: uv run --no-project --with pillow==12.0.0 --with numpy==2.3.4 python scripts/extract-orc-thrower.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
CROP, SIZE = (88, 57, 958, 964), (169, 176)
# The backdrop is one flat grey, so a tight distance cannot reach the dark teal cloth.
TOLERANCE = 16


def main() -> None:
    source = Image.open(ROOT / "output/imagegen/orc-thrower-concept-v1.png").convert("RGB")
    pixels = np.asarray(source).astype(int)
    backdrop = np.median(pixels[:20].reshape(-1, 3), axis=0)
    near = (np.abs(pixels - backdrop).max(axis=2) <= TOLERANCE) * 255
    padded = Image.new("L", (source.width + 2, source.height + 2), 255)
    padded.paste(Image.fromarray(near.astype(np.uint8)), (1, 1))
    ImageDraw.floodfill(padded, (0, 0), 128)
    solid = (np.asarray(padded)[1:-1, 1:-1] != 128) * 255
    cutout = Image.fromarray(np.dstack([pixels, solid]).astype(np.uint8), "RGBA")
    cutout.crop(CROP).resize(SIZE, Image.Resampling.NEAREST).save(ROOT / "src/assets/orc-thrower.png", optimize=True)


if __name__ == "__main__":
    main()
