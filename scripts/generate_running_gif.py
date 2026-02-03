#!/usr/bin/env python3
"""
Generate Running-64.gif from favicon.png - a spinning loading animation
matching the favicon branding (64x64 and 128x128 @2x).
"""
from pathlib import Path

from PIL import Image

# Paths relative to label-studio repo root
REPO_ROOT = Path(__file__).resolve().parent.parent
FAVICON_PATH = REPO_ROOT / "label_studio/core/static/images/favicon.png"
OUTPUT_64 = REPO_ROOT / "web/libs/datamanager/src/assets/Running-64.gif"
OUTPUT_128 = REPO_ROOT / "web/libs/datamanager/src/assets/Running-64@2x.gif"

SIZE_64 = 64
SIZE_128 = 128
NUM_FRAMES = 12  # frames per full rotation
DURATION_MS = 80  # ms per frame (~750ms per rotation)


def load_and_prepare_favicon(size: int) -> Image.Image:
    """Load favicon, ensure RGBA, resize to size x size with high-quality resampling."""
    img = Image.open(FAVICON_PATH)
    if img.mode != "RGBA":
        img = img.convert("RGBA")
    img = img.resize((size, size), Image.Resampling.LANCZOS)
    return img


def rotate_frame(img: Image.Image, angle_deg: float) -> Image.Image:
    """Rotate image by angle_deg, expand=False to keep size, fill transparent."""
    return img.rotate(-angle_deg, resample=Image.Resampling.BICUBIC, expand=False)


def create_spinning_gif(size: int, output_path: Path) -> None:
    """Create animated GIF of favicon spinning."""
    base = load_and_prepare_favicon(size)
    frames = []
    for i in range(NUM_FRAMES):
        angle = 360.0 * i / NUM_FRAMES
        frame = rotate_frame(base.copy(), angle)
        frames.append(frame)

    # Save as GIF - Pillow converts RGBA to palette GIF with transparency
    first = frames[0]
    rest = frames[1:]
    first.save(
        output_path,
        save_all=True,
        append_images=rest,
        duration=DURATION_MS,
        loop=0,
        disposal=2,
    )
    print(f"Wrote {output_path} ({size}x{size}, {NUM_FRAMES} frames)")


def main() -> None:
    if not FAVICON_PATH.exists():
        raise SystemExit(f"Favicon not found: {FAVICON_PATH}")
    OUTPUT_64.parent.mkdir(parents=True, exist_ok=True)
    create_spinning_gif(SIZE_64, OUTPUT_64)
    create_spinning_gif(SIZE_128, OUTPUT_128)


if __name__ == "__main__":
    main()
