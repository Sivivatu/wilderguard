"""Cut the generated isometric artwork into transparent, crisp-edged game sprites.

Run: uv run --no-project --with pillow==12.0.0 --with numpy==2.3.4 python scripts/extract-iso-sprites.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "output" / "imagegen"
TARGET = ROOT / "src" / "assets" / "iso"
MAGENTA = np.array([255.0, 0.0, 255.0])
# Bundled pixels per battlefield unit; matches the renderer's maximum tablet density.
DENSITY = 1.5
KEY_START, KEY_END = 95.0, 215.0
FRINGE_PIXELS = 9

# sheet: (columns, rows, [(name, height in battlefield units) or None, ...])
SHEETS = {
    "iso-towers-v1.jpg": (2, 2, [("tower-archer", 98), ("tower-cannon", 80), ("tower-frost", 94), None]),
    "iso-castle-v1.jpg": (1, 1, [("castle", 152)]),
    "iso-soldiers-v1.jpg": (2, 2, [("soldier-1", 48), ("soldier-2", 49), ("soldier-3", 54), None]),
    "iso-props-green-v1.jpg": (3, 3, [
        ("pad", 35), ("oak", 62), ("boulder", 32), ("crate", 28), ("fence", 30),
        ("stump", 28), ("pine", 66), ("teal-tree", 64), ("lantern", 46)]),
    "iso-props-regions-v1.jpg": (3, 3, [
        ("snow-pine", 66), ("ice", 40), ("snow-rock", 32), ("sandstone", 58), ("cactus", 42),
        ("dry-bush", 30), ("column", 52), ("dead-tree", 58), ("brazier", 34)]),
    "iso-icons-v1.jpg": (2, 2, [("icon-gem", 32), ("icon-meteor", 32), ("icon-freeze", 32), ("icon-heal", 32)]),
    "iso-kingdom-map-v1.jpg": (1, 1, [("kingdom-map", 220)]),
}


def key_out_magenta(image: Image.Image) -> np.ndarray:
    """Return premultiplied RGBA floats with background spill removed."""
    rgb = np.asarray(image.convert("RGB"), dtype=float)
    magenta = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    alpha = 1 - np.clip((magenta - KEY_START) / (KEY_END - KEY_START), 0, 1)
    premultiplied = np.clip(rgb - (1 - alpha)[..., None] * MAGENTA, 0, 255) * (alpha > 0)[..., None]
    # Neutralise the pink rim the source JPEG leaves next to the background only,
    # so genuinely purple or red artwork away from the edge keeps its colour.
    background = Image.fromarray(((alpha < 1) * 255).astype(np.uint8))
    fringe = np.asarray(background.filter(ImageFilter.MaxFilter(FRINGE_PIXELS))) > 0
    spill = np.maximum(np.minimum(premultiplied[..., 0], premultiplied[..., 2]) - premultiplied[..., 1], 0) * fringe
    premultiplied = premultiplied - np.dstack([spill, np.zeros_like(spill), spill])
    return np.dstack([premultiplied, alpha * 255])


def crop(cell: np.ndarray) -> np.ndarray:
    solid = cell[..., 3] > 128
    rows, columns = np.flatnonzero(solid.sum(1) > 1), np.flatnonzero(solid.sum(0) > 1)
    if not rows.size or not columns.size:
        raise ValueError("No artwork found in sheet cell")
    return cell[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]


def downsample(cell: np.ndarray, height: int) -> Image.Image:
    size = (max(1, round(cell.shape[1] * height / cell.shape[0])), height)
    channels = [np.asarray(Image.fromarray(cell[..., i].astype(np.float32), "F").resize(size, Image.Resampling.BOX)) for i in range(4)]
    coverage = np.maximum(channels[3] / 255, 1e-6)
    solid = channels[3] >= 110
    colour = [np.where(solid, np.clip(channel / coverage, 0, 255), 0) for channel in channels[:3]]
    # A hard silhouette keeps the same square-pixel edge as the orc sprites.
    return Image.fromarray(np.dstack([*colour, solid * 255]).astype(np.uint8), "RGBA")


def main() -> None:
    TARGET.mkdir(parents=True, exist_ok=True)
    for sheet, (columns, rows, sprites) in SHEETS.items():
        pixels = key_out_magenta(Image.open(SOURCE / sheet))
        height, width = pixels.shape[0] // rows, pixels.shape[1] // columns
        for index, sprite in enumerate(sprites):
            if sprite is None:
                continue
            name, units = sprite
            y, x = index // columns * height, index % columns * width
            result = downsample(crop(pixels[y:y + height, x:x + width]), round(units * DENSITY))
            result.save(TARGET / f"{name}.png", optimize=True)
            print(name, result.size)


if __name__ == "__main__":
    main()
