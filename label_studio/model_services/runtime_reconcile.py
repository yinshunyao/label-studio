"""
模型服务运行状态对齐：进程/容器退出时标记 error，避免 refresh 误置为 stopped。
"""
from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Optional

from .models import ModelServiceStatus

FAILURE_LOG_PATTERNS = (
    re.compile(r'ModuleNotFoundError:\s*No module named [\'"]([^\'"]+)[\'"]', re.I),
    re.compile(r'ImportError:\s*(.+)', re.I),
    re.compile(r'Traceback \(most recent call last\):', re.I),
)


def format_startup_failure_message(log_tail: str, *, model_type: str = '', runtime_mode: str = 'local') -> str:
    text = (log_tail or '').strip()
    if not text:
        return '模型服务进程已退出，请查看启动日志'

    for pattern in FAILURE_LOG_PATTERNS:
        match = pattern.search(text)
        if pattern.pattern.startswith('ModuleNotFoundError'):
            if match:
                pkg = match.group(1)
                hint = (
                    f'缺少 Python 依赖: {pkg}。'
                    f'local 模式默认会在启动时自动创建 venv 并安装依赖；'
                    f'若仍失败请查看启动日志，或检查 python3-venv 与网络/PyPI 镜像（MODEL_SERVICE_PIP_INDEX_URL）。'
                    f'也可手动安装 ml_backend/examples/{model_type or "<model>"}/requirements.txt；'
                    f'或改用 Docker 启动。'
                )
                return f'模型服务启动失败：{hint}'
            break

    tail_line = ''
    for line in reversed(text.splitlines()):
        stripped = line.strip()
        if stripped and not stripped.startswith('['):
            tail_line = stripped[:500]
            break
    if tail_line:
        return f'模型服务启动失败：{tail_line}'
    return f'模型服务启动失败（{runtime_mode}）；详见启动日志'


def _pid_alive(pid: Optional[int]) -> bool:
    if not pid:
        return False
    try:
        os.kill(int(pid), 0)
        return True
    except OSError:
        return False


def reconcile_service_runtime_state(service, *, log_path: Optional[Path] = None) -> None:
    """
    根据进程/容器实际存活情况更新 DB 状态。
    - 启动中/运行中但已退出 → error（保留 startup_phase=failed）
    - 启动中且 /health 已通 → running
    """
    from .lifecycle import _append_service_log
    from .api import _is_service_healthy, _read_log_tail

    if log_path is None:
        log_path = service.get_runtime_dir() / 'service.log'

    runtime_mode = (getattr(service, 'runtime_mode', None) or 'local').strip().lower()
    if runtime_mode == 'docker':
        from .docker_runtime import is_docker_service_running

        alive = is_docker_service_running(service)
    else:
        alive = _pid_alive(service.process_pid)

    status = service.service_status
    api_url = (service.api_url or '').strip()

    if status in {ModelServiceStatus.STARTING, ModelServiceStatus.RUNNING}:
        if not alive:
            log_tail = _read_log_tail(log_path)
            message = format_startup_failure_message(
                log_tail,
                model_type=service.model_type,
                runtime_mode=runtime_mode,
            )
            if log_tail:
                message = f'{message}；日志: {log_tail[:1200]}'
            _append_service_log(log_path, message)
            service.mark_error(message)
            return

        if status == ModelServiceStatus.STARTING and api_url and _is_service_healthy(api_url):
            service.mark_running(
                pid=service.process_pid,
                port=service.process_port,
                api_url=api_url,
            )
            from .startup import PHASE_READY, set_startup_phase

            set_startup_phase(service, PHASE_READY, '服务已就绪')
