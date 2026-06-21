"""
CLI: split an exported YOLO detection dataset and train YOLO11 (Ultralytics).

Example::

    PYTHONPATH=. python -m label_studio.train_predict.yolo.train_yolo11_detect \
        --data "/Users/shunyaoyin/Downloads/=_utf-8_b_6YGT6Lev5Lqk6YCa5qCH6K+G5pWw5o2u6ZuG5oyR6YCJNzXlvKBfeW9sb193aXRoX2ltYWdlc18yMDI2LTA0LTA0LTAyLTU5LnppcA==_=" --split 0.8 0.2 0 \
        --model "/Users/shunyaoyin/Documents/code/ai-company/ls/data/road sign/yolo11n.pt" \
        --workspace "/Users/shunyaoyin/Documents/code/ai-company/ls/data//my_yolo_runs" --name roadsign_v1 \
        --epochs 20 --batch 8

    # Or fix the full run directory (parent = workspace, last segment = run name):
    # --output-dir /data/my_yolo_runs/roadsign_v1

Requires optional deps: ``pip install 'label-studio[train-yolo]'`` (or ``ultralytics``).

On **macOS**, multiple OpenMP runtimes (e.g. PyTorch + conda) can abort with
``OMP: Error #15``. This CLI sets ``KMP_DUPLICATE_LIB_OK=TRUE`` when unset, before
loading PyTorch (see Intel/OpenMP notes).
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from pathlib import Path

from label_studio.train_predict.yolo.dataset_split import (
    resolve_training_yaml,
    split_yolo_detect_dataset,
)

logger = logging.getLogger(__name__)

_WEIGHT_SUFFIXES = frozenset({'.pt', '.pth'})

_DARWIN_OPENMP_ENV = 'KMP_DUPLICATE_LIB_OK'


def _configure_environment_before_torch() -> None:
    """
    macOS: PyTorch and other wheels may each link libomp; duplicate init aborts the process.
    Setting KMP_DUPLICATE_LIB_OK=TRUE before importing torch is the usual workaround (conda/Mac).
    """
    if sys.platform != 'darwin':
        return
    if os.environ.get(_DARWIN_OPENMP_ENV, '').strip().upper() in ('1', 'TRUE', 'YES'):
        return
    os.environ[_DARWIN_OPENMP_ENV] = 'TRUE'
    logger.info(
        'macOS: set %s=TRUE before loading PyTorch (duplicate libomp). '
        'Export it yourself in the shell to override.',
        _DARWIN_OPENMP_ENV,
    )


def resolve_training_device(device_arg: str) -> str:
    """
    Default device when ``--device`` is omitted:

    - **macOS**: ``mps`` if available, else ``cpu``.
    - **Other**: ``cuda:0`` if CUDA is available, else ``cpu``.
    """
    d = (device_arg or '').strip()
    if d:
        return d
    import torch

    if sys.platform == 'darwin':
        if torch.backends.mps.is_available():
            return 'mps'
        return 'cpu'
    if torch.cuda.is_available():
        return 'cuda:0'
    return 'cpu'


def resolve_pretrained_model(model: str) -> str:
    """
    Resolve pretrained weights for Ultralytics YOLO.

    - If ``model`` points to an existing ``.pt`` / ``.pth`` file (relative or absolute), use its
      resolved absolute path (offline-friendly, no hub download for that case).
    - If the string looks like a filesystem path but the file is missing, raise FileNotFoundError.
    - Otherwise return the string as-is (e.g. ``yolo11n.pt`` for Ultralytics hub / cache behaviour).
    """
    raw = (model or '').strip()
    if not raw:
        raise ValueError('--model must be non-empty')
    p = Path(raw).expanduser()
    if p.suffix.lower() in _WEIGHT_SUFFIXES and p.is_file():
        resolved = str(p.resolve())
        logger.info('Using local pretrained weights: %s', resolved)
        return resolved
    looks_like_path = '/' in raw or '\\' in raw or raw.startswith('.')
    if looks_like_path:
        if not p.is_file():
            raise FileNotFoundError(
                f'Pretrained weights file not found: {p}. '
                'Use a path to an existing local .pt/.pth file for offline training.'
            )
        resolved = str(p.resolve())
        logger.info('Using local pretrained weights: %s', resolved)
        return resolved
    return raw


def resolve_train_project_and_name(
    *,
    output_dir: Path | None,
    workspace: Path | None,
    project: str,
    name: str,
) -> tuple[str, str]:
    """
    Map CLI args to Ultralytics ``train(project=..., name=...)`` (save dir = ``project/name``).

    ``--output-dir`` wins over ``--workspace`` / ``--project`` if more than one is set (with a warning).
    """
    run_name = (name or 'train').strip() or 'train'
    if output_dir is not None:
        od = Path(output_dir).expanduser().resolve()
        if od.parent == od:
            raise ValueError('--output-dir must not be a filesystem root')
        return str(od.parent), od.name
    if workspace is not None:
        root = Path(workspace).expanduser().resolve()
        return str(root), run_name
    proj = (project or '').strip()
    if proj:
        return str(Path(proj).expanduser().resolve()), run_name
    return '', run_name


def _build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description='YOLO11 object detection training on exported YOLO datasets.')
    p.add_argument(
        '--data',
        type=Path,
        required=True,
        help='Exported YOLO dataset root (un-split), or dataset.yaml when --skip-split',
    )
    p.add_argument(
        '--split',
        type=float,
        nargs=3,
        metavar=('TRAIN', 'VAL', 'TEST'),
        default=None,
        help='Split ratios, e.g. 0.8 0.2 0 (must sum to 1). Ignored with --skip-split.',
    )
    p.add_argument(
        '--split-out',
        type=Path,
        default=None,
        help='Output directory for split images/labels (default: <data>/_yolo_split)',
    )
    p.add_argument('--split-seed', type=int, default=42, help='RNG seed for shuffling before split')
    p.add_argument(
        '--skip-split',
        action='store_true',
        help='Use --data as prepared dataset.yaml or a folder that already contains it',
    )
    p.add_argument(
        '--model',
        type=str,
        default='yolo11n.pt',
        help=(
            'Pretrained weights: Ultralytics hub name (e.g. yolo11n.pt, may download) '
            'or path to a local .pt/.pth file (recommended for offline machines)'
        ),
    )
    p.add_argument('--epochs', type=int, default=100)
    p.add_argument('--batch', type=int, default=16)
    p.add_argument('--imgsz', type=int, default=640)
    p.add_argument(
        '--device',
        type=str,
        default='',
        help='Device for training (default: cuda:0 if CUDA available; on macOS use mps if available, else cpu)',
    )
    p.add_argument('--workers', type=int, default=4)
    p.add_argument(
        '--workspace',
        type=Path,
        default=None,
        help='Training workspace root (Ultralytics project). Artifacts go to <workspace>/<name>/',
    )
    p.add_argument(
        '--output-dir',
        type=Path,
        default=None,
        help='Full run output directory: parent becomes workspace, last path segment becomes run name',
    )
    p.add_argument(
        '--project',
        type=str,
        default='',
        help='Same as --workspace (string path). Ignored if --workspace or --output-dir is set',
    )
    p.add_argument(
        '--name',
        type=str,
        default='train',
        help='Run name under workspace (Ultralytics name). Ignored if --output-dir is set',
    )
    p.add_argument('--lr0', type=float, default=0.01)
    p.add_argument('--lrf', type=float, default=0.01)
    p.add_argument('--save-period', type=int, default=1, dest='save_period')
    p.add_argument('--cache', action='store_true', help='Pass cache=True to Ultralytics train()')
    p.add_argument('--no-augment', action='store_true', help='Set augment=False')
    return p


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(message)s')
    args = _build_parser().parse_args(argv)

    _configure_environment_before_torch()

    try:
        from ultralytics import YOLO
    except ImportError:
        logger.error(
            'ultralytics is not installed. Install with: pip install "label-studio[train-yolo]" or pip install ultralytics'
        )
        return 1

    data_yaml: Path
    if args.skip_split:
        data_yaml = resolve_training_yaml(args.data)
        logger.info('Using dataset YAML: %s', data_yaml)
    else:
        if args.split is None:
            logger.error('--split is required unless --skip-split')
            return 1
        r_train, r_val, r_test = args.split
        data_root = args.data.resolve()
        split_out = args.split_out or (data_root / '_yolo_split')
        data_yaml = split_yolo_detect_dataset(
            data_root,
            split_out,
            r_train,
            r_val,
            r_test,
            seed=args.split_seed,
        )

    if args.output_dir is not None and (args.workspace is not None or (args.project or '').strip()):
        logger.warning('--output-dir takes precedence over --workspace / --project')
    if args.workspace is not None and (args.project or '').strip():
        logger.warning('Both --workspace and --project set; using --workspace')

    try:
        train_project, train_name = resolve_train_project_and_name(
            output_dir=args.output_dir,
            workspace=args.workspace,
            project=args.project,
            name=args.name,
        )
    except (OSError, ValueError) as e:
        logger.error('%s', e)
        return 1

    train_kw: dict = {
        'data': str(data_yaml),
        'epochs': args.epochs,
        'batch': args.batch,
        'imgsz': args.imgsz,
        'lr0': args.lr0,
        'lrf': args.lrf,
        'augment': not args.no_augment,
        'workers': args.workers,
        'save_period': args.save_period,
        'cache': args.cache,
        'name': train_name,
    }
    if train_project:
        train_kw['project'] = train_project

    out_display = Path(train_project) / train_name if train_project else Path.cwd() / 'runs/detect' / train_name
    logger.info('Training run output directory: %s', out_display)

    try:
        model_path = resolve_pretrained_model(args.model)
    except (OSError, ValueError) as e:
        logger.error('%s', e)
        return 1

    device = resolve_training_device(args.device)
    train_kw['device'] = device
    logger.info('Using device: %s', device)

    model = YOLO(model_path, task='detect')
    model.train(**train_kw)
    return 0


if __name__ == '__main__':
    sys.exit(main())
