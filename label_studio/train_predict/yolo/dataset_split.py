"""
Split a flat or standard YOLO export into train/val[/test] folders for Ultralytics training.
"""
from __future__ import annotations

import logging
import random
import shutil
from pathlib import Path
from typing import Any

import yaml

logger = logging.getLogger(__name__)

_IMG_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'}
_YAML_NAMES = frozenset({'dataset.yaml', 'dataset.yml', 'data.yaml', 'data.yml'})


def resolve_training_yaml(path: Path) -> Path:
    """Resolve a directory or .yaml path to an existing Ultralytics dataset YAML."""
    path = path.resolve()
    if path.suffix.lower() in {'.yaml', '.yml'}:
        if not path.is_file():
            raise FileNotFoundError(path)
        return path
    for name in ('dataset.yaml', 'dataset.yml', 'data.yaml', 'data.yml'):
        p = path / name
        if p.is_file():
            return p
    found = find_yolo_yaml(path)
    if found is not None:
        return found
    raise FileNotFoundError(f'No dataset YAML found under {path}')


def find_yolo_yaml(root: Path) -> Path | None:
    import os

    root = root.resolve()
    for dirpath, _, files in os.walk(root):
        for fn in files:
            if fn.lower() in _YAML_NAMES:
                return Path(dirpath) / fn
    return None


def load_class_names(data_root: Path) -> dict[int, str]:
    """Load YOLO class index -> name from dataset yaml or classes.txt."""
    data_root = data_root.resolve()
    yaml_path = find_yolo_yaml(data_root)
    if yaml_path and yaml_path.is_file():
        with open(yaml_path, 'r', encoding='utf-8') as fp:
            data: dict[str, Any] = yaml.safe_load(fp) or {}
        raw = data.get('names')
        if isinstance(raw, list):
            return {i: str(x) for i, x in enumerate(raw)}
        if isinstance(raw, dict):
            out: dict[int, str] = {}
            for k, v in raw.items():
                try:
                    out[int(k)] = str(v)
                except (TypeError, ValueError):
                    continue
            if out:
                return out

    classes_txt = None
    for p in data_root.rglob('classes.txt'):
        if p.is_file():
            classes_txt = p
            break
    if classes_txt:
        names: dict[int, str] = {}
        with open(classes_txt, 'r', encoding='utf-8') as fp:
            for i, line in enumerate(fp):
                text = (line or '').strip()
                if not text:
                    continue
                names[i] = text
        if names:
            return names

    raise FileNotFoundError(
        f'No class names found under {data_root}: need dataset.yaml/data.yaml or classes.txt'
    )


def collect_image_label_pairs(data_root: Path) -> list[tuple[Path, Path | None]]:
    """
    Return (image_path, label_path_or_none) for each image.
    Label None means empty annotation file will be created after split.
    """
    data_root = data_root.resolve()
    img_dir = data_root / 'images'
    lbl_dir = data_root / 'labels'
    pairs: list[tuple[Path, Path | None]] = []

    if img_dir.is_dir() and lbl_dir.is_dir():
        for img in sorted(img_dir.iterdir()):
            if not img.is_file() or img.suffix.lower() not in _IMG_EXTS:
                continue
            stem = img.stem
            lbl = lbl_dir / f'{stem}.txt'
            if lbl.is_file():
                pairs.append((img, lbl))
            else:
                pairs.append((img, None))
        return pairs

    by_stem_img: dict[str, Path] = {}
    by_stem_lbl: dict[str, Path] = {}
    for p in data_root.rglob('*'):
        if not p.is_file():
            continue
        rel = p.relative_to(data_root)
        if any(part.startswith('.') for part in rel.parts):
            continue
        if p.name.lower() == 'classes.txt':
            continue
        if p.suffix.lower() == '.txt' and p.name.lower() not in _YAML_NAMES:
            stem = p.stem.lower()
            if stem in by_stem_lbl:
                logger.warning('Duplicate label stem %s: keeping %s', stem, by_stem_lbl[stem])
            else:
                by_stem_lbl[stem] = p
        elif p.suffix.lower() in _IMG_EXTS:
            stem = p.stem.lower()
            if stem not in by_stem_img:
                by_stem_img[stem] = p
            else:
                logger.warning('Duplicate image stem %s: keeping %s', stem, by_stem_img[stem])

    stems = sorted(set(by_stem_img) | set(by_stem_lbl))
    for s in stems:
        img = by_stem_img.get(s)
        lbl = by_stem_lbl.get(s)
        if img is None:
            if lbl is not None:
                logger.warning('Label without image, skipped: %s', lbl)
            continue
        if lbl is not None and lbl.is_file():
            pairs.append((img, lbl))
        else:
            pairs.append((img, None))

    pairs.sort(key=lambda x: x[0].name.lower())
    return pairs


def compute_split_sizes(n: int, r_train: float, r_val: float, r_test: float) -> tuple[int, int, int]:
    total_r = r_train + r_val + r_test
    if abs(total_r - 1.0) > 1e-5:
        raise ValueError(f'Split ratios must sum to 1.0, got {total_r}')
    if n == 0:
        return 0, 0, 0
    rt = r_train / total_r
    rv = r_val / total_r
    rz = r_test / total_r
    if rz < 1e-12:
        n_train = int(n * rt)
        n_val = n - n_train
        return n_train, n_val, 0
    n_train = int(n * rt)
    n_val = int(n * rv)
    n_test = n - n_train - n_val
    if n_test < 0:
        n_val += n_test
        n_test = 0
    if n_val < 0:
        n_train += n_val
        n_val = 0
    return n_train, n_val, n_test


def split_yolo_detect_dataset(
    data_root: Path,
    split_out: Path,
    r_train: float,
    r_val: float,
    r_test: float,
    seed: int = 42,
) -> Path:
    """
    Copy images/labels into split_out with train/val/test subdirs and write dataset.yaml.
    Returns path to dataset.yaml.
    """
    data_root = data_root.resolve()
    split_out = split_out.resolve()
    names = load_class_names(data_root)
    pairs = collect_image_label_pairs(data_root)
    if not pairs:
        raise ValueError(f'No image/label pairs found under {data_root}')

    n_train, n_val, n_test = compute_split_sizes(len(pairs), r_train, r_val, r_test)
    indices = list(range(len(pairs)))
    rnd = random.Random(seed)
    rnd.shuffle(indices)

    train_idx = set(indices[:n_train])
    val_idx = set(indices[n_train : n_train + n_val])
    test_idx = set(indices[n_train + n_val :])

    for d in ('train', 'val'):
        (split_out / 'images' / d).mkdir(parents=True, exist_ok=True)
        (split_out / 'labels' / d).mkdir(parents=True, exist_ok=True)
    if n_test > 0:
        (split_out / 'images' / 'test').mkdir(parents=True, exist_ok=True)
        (split_out / 'labels' / 'test').mkdir(parents=True, exist_ok=True)

    def _copy_pair(i: int, subset: str) -> None:
        img, lbl = pairs[i]
        dst_img = split_out / 'images' / subset / img.name
        dst_lbl = split_out / 'labels' / subset / f'{img.stem}.txt'
        shutil.copy2(img, dst_img)
        if lbl is not None:
            shutil.copy2(lbl, dst_lbl)
        else:
            dst_lbl.write_text('', encoding='utf-8')

    for i in train_idx:
        _copy_pair(i, 'train')
    for i in val_idx:
        _copy_pair(i, 'val')
    for i in test_idx:
        _copy_pair(i, 'test')

    yaml_path = split_out / 'dataset.yaml'
    ds: dict[str, Any] = {
        'path': str(split_out),
        'train': 'images/train',
        'val': 'images/val',
        'names': names,
    }
    if n_test > 0:
        ds['test'] = 'images/test'

    with open(yaml_path, 'w', encoding='utf-8') as fp:
        yaml.safe_dump(ds, fp, allow_unicode=True, sort_keys=False)

    if n_val == 0 and len(pairs) > 1:
        logger.warning(
            'Validation split is empty (%s samples). YOLO training usually needs a non-empty val set; '
            'adjust --split or use more images.',
            len(pairs),
        )

    logger.info(
        'Split %s samples -> train=%s val=%s test=%s (out=%s)',
        len(pairs),
        n_train,
        n_val,
        n_test,
        split_out,
    )
    return yaml_path
