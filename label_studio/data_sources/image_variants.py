"""Utilities for large-image derived variants."""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

IMAGE_MODE_ORIGINAL = "original"
IMAGE_MODE_PREVIEW = "preview"
IMAGE_MODE_MINIMAL = "minimal"
IMAGE_MODE_SET = {IMAGE_MODE_ORIGINAL, IMAGE_MODE_PREVIEW, IMAGE_MODE_MINIMAL}

LARGE_IMAGE_THRESHOLD_BYTES = 2 * 1024 * 1024
LARGE_IMAGE_THRESHOLD_WIDTH = 1920
LARGE_IMAGE_THRESHOLD_HEIGHT = 1280
_VARIANT_DIRNAME = ".image-variants"
_JPEG_QUALITY = 85

_IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".bmp",
    ".webp",
    ".tiff",
    ".tif",
    ".heic",
    ".heif",
}

_MODE_SCALE = {
    IMAGE_MODE_PREVIEW: 0.25,
    IMAGE_MODE_MINIMAL: 0.0625,
}


def normalize_image_mode(mode: str | None) -> str:
    value = (mode or IMAGE_MODE_ORIGINAL).strip().lower()
    if value not in IMAGE_MODE_SET:
        return IMAGE_MODE_ORIGINAL
    return value


def is_image_file(path: Path) -> bool:
    return path.suffix.lower() in _IMAGE_EXTENSIONS


def should_generate_variant(path: Path) -> bool:
    if not path.exists() or not path.is_file():
        return False
    if not is_image_file(path):
        return False
    try:
        stat_result = path.stat()
        if stat_result.st_size > LARGE_IMAGE_THRESHOLD_BYTES:
            return True
        return _is_large_by_dimensions(path)
    except OSError:
        return False


def _is_large_by_dimensions(path: Path) -> bool:
    try:
        from PIL import Image
    except Exception:
        return False

    try:
        with Image.open(path) as img:
            width = int(getattr(img, "width", 0) or 0)
            height = int(getattr(img, "height", 0) or 0)
        return width > LARGE_IMAGE_THRESHOLD_WIDTH or height > LARGE_IMAGE_THRESHOLD_HEIGHT
    except Exception:
        return False


def _scale_for_mode(mode: str) -> float:
    return _MODE_SCALE.get(mode, 1.0)


def _build_variant_path(original_path: Path, mode: str) -> Path:
    from .local_storage_access import get_data_root_dir

    data_root = get_data_root_dir()
    try:
        rel = original_path.resolve().relative_to(data_root)
    except Exception:
        # Fallback for non-standard paths.
        rel = Path(original_path.name)

    stat_result = original_path.stat()
    key = f"{rel.as_posix()}|{mode}|{stat_result.st_mtime_ns}|{stat_result.st_size}"
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return data_root / _VARIANT_DIRNAME / mode / f"{digest}.jpg"


def _ensure_variant(original_path: Path, variant_path: Path, scale: float) -> Path:
    if variant_path.exists() and variant_path.is_file():
        return variant_path

    try:
        import cv2
    except Exception as exc:
        logger.warning("OpenCV unavailable, fallback original image: %s", exc)
        return original_path

    variant_path.parent.mkdir(parents=True, exist_ok=True)

    image = cv2.imread(str(original_path), cv2.IMREAD_COLOR)
    if image is None:
        return original_path

    height, width = image.shape[:2]
    if height <= 0 or width <= 0:
        return original_path

    target_w = max(1, int(round(width * scale)))
    target_h = max(1, int(round(height * scale)))
    resized = cv2.resize(image, (target_w, target_h), interpolation=cv2.INTER_AREA)

    tmp_path = variant_path.with_suffix(".tmp.jpg")
    ok = cv2.imwrite(str(tmp_path), resized, [int(cv2.IMWRITE_JPEG_QUALITY), _JPEG_QUALITY])
    if not ok:
        return original_path
    tmp_path.replace(variant_path)
    return variant_path


def read_image_pixel_size(path: Path) -> tuple[int, int] | None:
    """Return (width, height) in pixels for an image file, or None if unreadable."""
    if not path.exists() or not path.is_file() or not is_image_file(path):
        return None
    try:
        from PIL import Image

        with Image.open(path) as img:
            width = int(getattr(img, "width", 0) or 0)
            height = int(getattr(img, "height", 0) or 0)
        if width > 0 and height > 0:
            return width, height
    except Exception:
        logger.debug("Failed to read image pixel size: %s", path, exc_info=True)
    return None


def resolve_image_path_for_mode(path: Path, image_mode: str) -> Path:
    mode = normalize_image_mode(image_mode)
    if mode == IMAGE_MODE_ORIGINAL:
        return path

    if not should_generate_variant(path):
        return path

    try:
        resolved_paths: dict[str, Path] = {}
        for variant_mode, scale in _MODE_SCALE.items():
            if scale >= 1.0:
                continue
            variant_path = _build_variant_path(path, variant_mode)
            resolved_paths[variant_mode] = _ensure_variant(path, variant_path, scale)
        return resolved_paths.get(mode, path)
    except Exception as exc:
        logger.warning("Generate image variant failed, fallback original: %s", exc)
        return path
