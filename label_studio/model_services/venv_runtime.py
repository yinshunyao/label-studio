"""
Local 模式模型服务：按服务实例创建 venv 并安装 ML Backend + 模板依赖。
"""
from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ML_BACKEND_EXAMPLES_ROOT = (
    Path(__file__).resolve().parent.parent / 'ml_backend' / 'label_studio_ml' / 'examples'
)

# 内置 ml_backend 框架依赖（不 pip 安装 label-studio-ml，代码已在仓库内）
BASE_ML_BACKEND_REQUIREMENTS = (
    'flask>=2.3.0,<4.0.0',
)

# 与 examples/yolo/requirements.txt 对齐；模板 requirements 缺失时兜底
YOLO_MODEL_REQUIREMENTS = (
    'ultralytics~=8.4.1',
    'tqdm',
    'torchmetrics<1.8.0',
    'numpy<2',
    'lap==0.5.12',
)

MODEL_TYPE_FALLBACK_REQUIREMENTS: dict[str, tuple[str, ...]] = {
    'yolo': YOLO_MODEL_REQUIREMENTS,
}

# 安装后 import 校验；失败则清除指纹并重新 pip install
MODEL_TYPE_IMPORT_CHECKS: dict[str, str] = {
    'yolo': 'import flask; import torchmetrics; import ultralytics',
    'pdf2md': 'import flask; import opendataloader_pdf',
}

# 变更此版本可强制所有服务 venv 重新安装依赖
DEPS_FINGERPRINT_VERSION = '20260625-yolo-deps'

PRESERVED_RUNTIME_DIR_NAMES = frozenset({'models', 'venv'})


def is_auto_venv_enabled() -> bool:
    raw = os.environ.get('MODEL_SERVICE_AUTO_VENV', '1').strip().lower()
    return raw not in {'0', 'false', 'no', 'off'}


def get_service_venv_dir(service) -> Path:
    return service.get_runtime_dir() / 'venv'


def resolve_service_python_executable(service, *, runtime_mode: str | None = None) -> Path:
    mode = (runtime_mode or getattr(service, 'runtime_mode', None) or 'local').strip().lower()
    if mode != 'local' or not is_auto_venv_enabled():
        return Path(sys.executable)
    venv_python = get_service_venv_dir(service) / 'bin' / 'python'
    if venv_python.is_file():
        return venv_python
    return Path(sys.executable)


def _parse_requirements_file(path: Path) -> list[str]:
    if not path.is_file():
        return []
    lines: list[str] = []
    for raw in path.read_text(encoding='utf-8').splitlines():
        stripped = raw.strip()
        if not stripped or stripped.startswith('#'):
            continue
        lines.append(stripped)
    return lines


def _collect_requirement_lines(service, service_dir: Path) -> list[str]:
    merged: list[str] = list(BASE_ML_BACKEND_REQUIREMENTS)
    seen: set[str] = set()

    def add_lines(items: list[str]) -> None:
        for item in items:
            key = item.lower().split(';')[0].strip()
            if key in seen:
                continue
            seen.add(key)
            merged.append(item)

    add_lines(_parse_requirements_file(service_dir / 'requirements.txt'))

    model_type = (getattr(service, 'model_type', None) or '').strip()
    if model_type:
        builtin_req = ML_BACKEND_EXAMPLES_ROOT / model_type / 'requirements.txt'
        add_lines(_parse_requirements_file(builtin_req))
        add_lines(list(MODEL_TYPE_FALLBACK_REQUIREMENTS.get(model_type, ())))

    return merged


def _requirements_fingerprint(service, service_dir: Path) -> str:
    lines = _collect_requirement_lines(service, service_dir)
    model_type = (getattr(service, 'model_type', None) or '').strip()
    normalized = '\n'.join([DEPS_FINGERPRINT_VERSION, model_type, *sorted(lines)])
    return hashlib.sha256(normalized.encode('utf-8')).hexdigest()


def _append_log(log_path: Path | None, message: str) -> None:
    if log_path is None:
        return
    from .lifecycle import _append_service_log

    _append_service_log(log_path, message)


def _verify_venv_imports(service, venv_python: Path, log_path: Path | None) -> bool:
    model_type = (getattr(service, 'model_type', None) or '').strip()
    script = MODEL_TYPE_IMPORT_CHECKS.get(model_type)
    if not script:
        return True
    completed = subprocess.run(
        [str(venv_python), '-c', script],
        capture_output=True,
        text=True,
        check=False,
    )
    if completed.returncode == 0:
        return True
    detail = (completed.stderr or completed.stdout or '').strip()
    _append_log(log_path, f'依赖校验未通过（{model_type}），将重新安装: {detail[:500]}')
    return False


def _clear_deps_stamp(venv_dir: Path) -> None:
    stamp = venv_dir / '.deps-fingerprint'
    try:
        stamp.unlink(missing_ok=True)
    except OSError:
        pass


def ensure_service_venv(
    service,
    service_dir: Path,
    log_path: Path | None = None,
) -> Path:
    """
    确保服务实例 venv 存在且依赖已安装；返回用于启动子进程的 python 路径。
    venv 使用 --system-site-packages，以便复用 Django 环境已装的 ultralytics、opendataloader-pdf 等。
    """
    runtime_mode = (getattr(service, 'runtime_mode', None) or 'local').strip().lower()
    if runtime_mode != 'local' or not is_auto_venv_enabled():
        return Path(sys.executable)

    venv_dir = get_service_venv_dir(service)
    venv_python = venv_dir / 'bin' / 'python'
    req_lines = _collect_requirement_lines(service, Path(service_dir))
    fingerprint = _requirements_fingerprint(service, Path(service_dir))
    stamp = venv_dir / '.deps-fingerprint'

    needs_install = True
    if venv_python.is_file() and stamp.is_file() and stamp.read_text(encoding='utf-8').strip() == fingerprint:
        if _verify_venv_imports(service, venv_python, log_path):
            _append_log(log_path, f'虚拟环境已就绪，跳过依赖安装: {venv_dir}')
            needs_install = False

    if not needs_install:
        return venv_python

    if venv_python.is_file() and stamp.is_file():
        _clear_deps_stamp(venv_dir)

    venv_dir.parent.mkdir(parents=True, exist_ok=True)
    if not venv_python.is_file():
        _append_log(log_path, f'创建模型服务虚拟环境（system-site-packages）: {venv_dir}')
        completed = subprocess.run(
            [sys.executable, '-m', 'venv', '--system-site-packages', str(venv_dir)],
            capture_output=True,
            text=True,
            check=False,
        )
        if completed.returncode != 0:
            detail = (completed.stderr or completed.stdout or '').strip()
            raise RuntimeError(
                f'创建虚拟环境失败（退出码 {completed.returncode}）: '
                f'{detail or "无输出"}。请确认已安装 python3-venv（如 apt install python3-venv）'
            )
        if not venv_python.is_file():
            raise RuntimeError(f'虚拟环境创建后未找到解释器: {venv_python}')

    _append_log(log_path, f'安装模型服务依赖（{len(req_lines)} 项）到 {venv_dir}: {", ".join(req_lines)}')
    pip_index = os.environ.get('MODEL_SERVICE_PIP_INDEX_URL', '').strip()
    with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as tmp:
        tmp.write('\n'.join(req_lines) + '\n')
        req_path = tmp.name

    try:
        upgrade = subprocess.run(
            [str(venv_python), '-m', 'pip', 'install', '-U', 'pip'],
            capture_output=True,
            text=True,
            check=False,
        )
        if upgrade.returncode != 0:
            _append_log(log_path, f'pip 升级警告: {(upgrade.stderr or upgrade.stdout or "")[:500]}')

        install_cmd = [str(venv_python), '-m', 'pip', 'install', '-r', req_path]
        if pip_index:
            install_cmd.extend(['-i', pip_index])

        if log_path is not None:
            with open(log_path, 'ab') as logf:
                completed = subprocess.run(
                    install_cmd,
                    stdout=logf,
                    stderr=subprocess.STDOUT,
                    check=False,
                )
        else:
            completed = subprocess.run(install_cmd, capture_output=True, text=True, check=False)

        if completed.returncode != 0:
            tail = ''
            if log_path and log_path.is_file():
                tail = log_path.read_text(encoding='utf-8', errors='replace')[-800:]
            raise RuntimeError(
                f'依赖安装失败（退出码 {completed.returncode}）。'
                f'请查看启动日志；可设置 MODEL_SERVICE_PIP_INDEX_URL 指定 PyPI 镜像'
                + (f'；日志尾部: {tail}' if tail else '')
            )

        if not _verify_venv_imports(service, venv_python, log_path):
            raise RuntimeError(
                f'依赖安装后校验仍失败（model_type={getattr(service, "model_type", "")}）。'
                f'请查看启动日志中的 pip 输出，或删除 {venv_dir} 后重试'
            )
    finally:
        try:
            os.unlink(req_path)
        except OSError:
            pass

    stamp.write_text(fingerprint, encoding='utf-8')
    _append_log(log_path, f'模型服务依赖安装完成: {venv_dir}')
    return venv_python
