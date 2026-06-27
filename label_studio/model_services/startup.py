"""
模型服务异步启动与启动阶段状态（供任务启动、预标注 worker 轮询）。
"""
from __future__ import annotations

import logging
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Optional

from django.db import close_old_connections

logger = logging.getLogger(__name__)

# 启动阶段（细粒度，与 service_status 配合：starting/running/error/stopped）
PHASE_IDLE = ''
PHASE_PREPARING_RUNTIME = 'preparing_runtime'
PHASE_INSTALLING_DEPS = 'installing_deps'
PHASE_WARMING_WEIGHTS = 'warming_weights'
PHASE_LAUNCHING_SERVER = 'launching_server'
PHASE_WAITING_HEALTH = 'waiting_health'
PHASE_READY = 'ready'
PHASE_FAILED = 'failed'

PHASE_LABELS = {
    PHASE_IDLE: '',
    PHASE_PREPARING_RUNTIME: '准备运行环境',
    PHASE_INSTALLING_DEPS: '安装运行依赖',
    PHASE_WARMING_WEIGHTS: '加载/下载模型权重',
    PHASE_LAUNCHING_SERVER: '启动推理接口服务',
    PHASE_WAITING_HEALTH: '等待接口就绪',
    PHASE_READY: '服务已就绪',
    PHASE_FAILED: '启动失败',
}

_startup_lock = threading.Lock()
_startup_threads: dict[int, threading.Thread] = {}


def _get_startup_wait_timeout_sec() -> float:
    raw = os.environ.get('MODEL_SERVICE_STARTUP_WAIT_TIMEOUT_SEC', '600')
    try:
        value = float(raw)
    except (TypeError, ValueError):
        value = 600.0
    return min(max(value, 30.0), 3600.0)


def _get_startup_poll_interval_sec() -> float:
    raw = os.environ.get('MODEL_SERVICE_STARTUP_POLL_INTERVAL_SEC', '2')
    try:
        value = float(raw)
    except (TypeError, ValueError):
        value = 2.0
    return min(max(value, 0.5), 30.0)


def set_startup_phase(service, phase: str, message: str = '') -> None:
    from .models import ModelService

    if not isinstance(service, ModelService):
        return
    service.startup_phase = (phase or '')[:32]
    service.startup_message = (message or '')[:4000] or None
    service.save(update_fields=['startup_phase', 'startup_message', 'updated_at'])


def build_startup_status_payload(service) -> dict[str, Any]:
    from .api import _is_service_healthy, _read_log_tail
    from .models import ModelServiceStatus
    from .runtime_reconcile import reconcile_service_runtime_state

    reconcile_service_runtime_state(service)
    api_url = (service.api_url or '').strip()
    health_ready = False
    if api_url and service.service_status in {
        ModelServiceStatus.RUNNING,
        ModelServiceStatus.STARTING,
    }:
        health_ready = _is_service_healthy(api_url)

    log_path = service.get_runtime_dir() / 'service.log'
    phase = service.startup_phase or ''
    if service.service_status == ModelServiceStatus.RUNNING and health_ready:
        phase = PHASE_READY
    elif service.service_status == ModelServiceStatus.ERROR:
        phase = PHASE_FAILED

    return {
        'id': service.id,
        'service_status': service.service_status,
        'startup_phase': phase,
        'startup_phase_label': PHASE_LABELS.get(phase, phase) or service.service_status,
        'startup_message': service.startup_message or '',
        'api_url': api_url,
        'health_ready': health_ready,
        'process_alive': service.is_process_alive(),
        'last_error': service.last_error,
        'log_tail': _read_log_tail(log_path),
    }


def _is_startup_terminal_failure(service) -> bool:
    from .models import ModelServiceStatus

    if service.service_status == ModelServiceStatus.ERROR:
        return True
    if service.service_status == ModelServiceStatus.STOPPED and service.startup_phase == PHASE_FAILED:
        return True
    if service.startup_phase == PHASE_FAILED:
        return True
    if service.service_status in {ModelServiceStatus.STARTING, ModelServiceStatus.RUNNING}:
        if not service.is_process_alive() and service.process_pid:
            return True
    return False


def wait_for_model_service_ready(
    service_id: int,
    organization_id: int,
    *,
    timeout_sec: Optional[float] = None,
    poll_interval_sec: Optional[float] = None,
    kickoff_if_stopped: bool = True,
) -> Optional[str]:
    """
    阻塞等待模型服务就绪。返回 None 表示可继续预标注；返回字符串为失败原因。
    """
    from .models import ModelService, ModelServiceStatus

    timeout_sec = timeout_sec if timeout_sec is not None else _get_startup_wait_timeout_sec()
    poll_interval_sec = poll_interval_sec if poll_interval_sec is not None else _get_startup_poll_interval_sec()
    deadline = time.time() + timeout_sec

    service = ModelService.objects.filter(id=service_id, organization_id=organization_id).first()
    if not service:
        return '已选择的小模型服务不存在或不属于当前组织'

    if kickoff_if_stopped and service.service_status == ModelServiceStatus.STOPPED:
        kickoff_model_service_start(service, skip_preload=True)

    while time.time() < deadline:
        close_old_connections()
        service = ModelService.objects.filter(id=service_id, organization_id=organization_id).first()
        if not service:
            return '已选择的小模型服务不存在或不属于当前组织'

        from .runtime_reconcile import reconcile_service_runtime_state

        reconcile_service_runtime_state(service)
        payload = build_startup_status_payload(service)
        if payload.get('health_ready') and (service.api_url or '').strip():
            if service.service_status != ModelServiceStatus.RUNNING:
                from .api import _is_service_healthy

                if _is_service_healthy(service.api_url):
                    service.mark_running(
                        pid=service.process_pid,
                        port=service.process_port,
                        api_url=service.api_url,
                    )
                    set_startup_phase(service, PHASE_READY, '服务已就绪')
            return None

        if _is_startup_terminal_failure(service):
            return service.last_error or service.startup_message or '小模型服务启动失败'

        if service.service_status == ModelServiceStatus.STOPPED and service.startup_phase != PHASE_FAILED:
            if kickoff_if_stopped:
                kickoff_model_service_start(service, skip_preload=True)
            else:
                return '小模型服务已停止'

        time.sleep(poll_interval_sec)

    service.refresh_from_db()
    if build_startup_status_payload(service).get('health_ready'):
        return None
    return (
        service.startup_message
        or service.last_error
        or f'小模型服务启动超时（{int(timeout_sec)}s），请稍后重试'
    )


def kickoff_model_service_start(service, *, skip_preload: bool = True) -> dict[str, Any]:
    """
    异步启动：尽快拉起 _wsgi 并返回当前阶段；健康检查在后台线程完成。
    """
    from .models import ModelService, ModelServiceStatus

    from .runtime_reconcile import reconcile_service_runtime_state

    reconcile_service_runtime_state(service)
    if service.service_status == ModelServiceStatus.RUNNING and (service.api_url or '').strip():
        payload = build_startup_status_payload(service)
        if payload.get('health_ready'):
            set_startup_phase(service, PHASE_READY, '服务已在运行')
            return payload

    with _startup_lock:
        existing = _startup_threads.get(service.id)
        if existing and existing.is_alive():
            return build_startup_status_payload(service)
        if service.service_status == ModelServiceStatus.STARTING and service.is_process_alive():
            return build_startup_status_payload(service)

    try:
        _launch_server_process(service.id, skip_preload=skip_preload)
    except Exception as exc:
        logger.exception('模型服务同步启动阶段失败: id=%s', service.id)
        close_old_connections()
        service = ModelService.objects.filter(id=service.id).first()
        if service:
            service.mark_error(str(exc))
            set_startup_phase(service, PHASE_FAILED, str(exc))
        return build_startup_status_payload(service) if service else {'error': str(exc)}

    thread = threading.Thread(
        target=_run_health_wait_worker,
        args=(service.id,),
        name=f'model-service-health-{service.id}',
        daemon=True,
    )
    with _startup_lock:
        _startup_threads[service.id] = thread
    thread.start()

    close_old_connections()
    service = ModelService.objects.filter(id=service.id).first()
    return build_startup_status_payload(service) if service else {}


def _run_health_wait_worker(service_id: int) -> None:
    close_old_connections()
    try:
        _wait_health_and_finalize(service_id)
    except Exception:
        logger.exception('模型服务健康检查线程异常: id=%s', service_id)
    finally:
        with _startup_lock:
            _startup_threads.pop(service_id, None)
        close_old_connections()


def _check_immediate_process_exit(process, log_path: Path, service) -> None:
    """子进程若秒退（如缺依赖），立即标记失败。"""
    from .api import _read_log_tail
    from .lifecycle import _append_service_log
    from .runtime_reconcile import format_startup_failure_message

    time.sleep(0.6)
    exit_code = process.poll()
    if exit_code is None:
        return
    log_tail = _read_log_tail(log_path)
    message = format_startup_failure_message(
        log_tail,
        model_type=service.model_type,
        runtime_mode=getattr(service, 'runtime_mode', 'local') or 'local',
    )
    if exit_code is not None:
        message = f'{message}（退出码 {exit_code}）'
    if log_tail:
        message = f'{message}；日志: {log_tail[:1200]}'
    _append_service_log(log_path, message)
    service.mark_error(message)
    set_startup_phase(service, PHASE_FAILED, message)
    raise RuntimeError(message)


def _launch_server_process(service_id: int, *, skip_preload: bool) -> None:
    """准备运行目录并启动子进程或 Docker（不阻塞等待健康检查）。"""
    from .api import (
        ML_BACKEND_ROOT,
        _find_available_port,
        _inject_model_env,
        _prepare_service_runtime_files,
        _preload_model_for_start,
        _warmup_model_cache_for_start,
        merge_runtime_env_into_process_env,
    )
    from .lifecycle import _append_service_log
    from .models import ModelService, ModelServiceStatus

    service = ModelService.objects.filter(id=service_id).first()
    if not service:
        return

    log_path = service.get_runtime_dir() / 'service.log'
    set_startup_phase(service, PHASE_PREPARING_RUNTIME, '准备内置模板与模型目录')

    if service.service_status == ModelServiceStatus.RUNNING:
        return
    if service.service_status == ModelServiceStatus.STARTING and service.is_process_alive():
        set_startup_phase(service, PHASE_WAITING_HEALTH, '推理进程已启动，等待健康检查')
        return

    runtime_mode = (service.runtime_mode or 'local').strip().lower()
    _append_service_log(
        log_path,
        f'异步启动: id={service.id}, mode={runtime_mode}, skip_preload={skip_preload}',
    )
    _prepare_service_runtime_files(service)
    service.refresh_from_db()

    port = _find_available_port(service.organization_id, preferred_port=service.process_port)
    api_url = f'http://127.0.0.1:{port}'
    model_dir = service.get_runtime_dir() / 'models'

    if runtime_mode == 'docker':
        from .docker_runtime import launch_docker_model_service

        set_startup_phase(service, PHASE_LAUNCHING_SERVER, f'Docker 启动，宿主机端口 {port}')
        container_id, _host_port = launch_docker_model_service(service, host_port=port, log_path=log_path)
        service.mark_starting(
            pid=os.getpid(),
            port=port,
            api_url=api_url,
            message='Docker 容器已拉起，等待 /health',
        )
        service.docker_container_id = container_id
        service.save(update_fields=['docker_container_id', 'updated_at'])
        set_startup_phase(service, PHASE_WAITING_HEALTH, '等待 /health 就绪')
        return

    service_dir = Path(service.service_dir)
    wsgi_path = service_dir / '_wsgi.py'
    if not wsgi_path.exists():
        raise FileNotFoundError('模型目录缺少 _wsgi.py，无法启动')

    env = os.environ.copy()
    env['MODEL_DIR'] = str(model_dir)
    env['MODEL_ROOT'] = str(model_dir)
    _warmup_model_cache_for_start(service, model_dir, log_path)
    _inject_model_env(service, env)
    merge_runtime_env_into_process_env(service, env)
    env['PYTHONPATH'] = (
        f'{ML_BACKEND_ROOT}:{env.get("PYTHONPATH", "")}'.rstrip(':')
        if env.get('PYTHONPATH')
        else str(ML_BACKEND_ROOT)
    )

    from .venv_runtime import ensure_service_venv

    set_startup_phase(service, PHASE_INSTALLING_DEPS, '创建虚拟环境并安装依赖')
    try:
        python_executable = ensure_service_venv(service, service_dir, log_path)
    except RuntimeError as exc:
        message = str(exc)
        _append_service_log(log_path, f'依赖环境准备失败: {message}')
        service.mark_error(message)
        set_startup_phase(service, PHASE_FAILED, message)
        raise

    if not skip_preload:
        set_startup_phase(service, PHASE_WARMING_WEIGHTS, '预加载预训练权重（可选）')
        _preload_model_for_start(service, model_dir, env, log_path, python_executable=python_executable)

    set_startup_phase(service, PHASE_LAUNCHING_SERVER, f'启动推理服务进程，端口 {port}')
    cmd = [str(python_executable), str(wsgi_path), '-p', str(port)]
    with open(log_path, 'ab') as logf:
        process = subprocess.Popen(
            cmd,
            stdout=logf,
            stderr=logf,
            start_new_session=True,
            cwd=str(service_dir),
            env=env,
        )
    service.mark_starting(pid=process.pid, port=port, api_url=api_url, message='推理接口已拉起，等待健康检查')
    set_startup_phase(service, PHASE_WAITING_HEALTH, '等待 /health 就绪')
    _check_immediate_process_exit(process, log_path, service)


def _wait_health_and_finalize(service_id: int) -> None:
    from .api import (
        _append_service_log,
        _get_model_health_startup_timeout_sec,
        _is_service_healthy,
        _read_log_tail,
        _sync_downloaded_weights_to_cache,
    )
    from .models import ModelService, ModelServiceStatus

    service = ModelService.objects.filter(id=service_id).first()
    if not service or not service.process_pid:
        return

    log_path = service.get_runtime_dir() / 'service.log'
    api_url = (service.api_url or '').strip()
    if not api_url:
        return

    startup_timeout_sec = _get_model_health_startup_timeout_sec()
    wait_timeout = _get_startup_wait_timeout_sec()
    deadline = time.time() + max(startup_timeout_sec, wait_timeout)
    check_interval_sec = 0.5
    progress_log_interval_sec = 5.0
    next_progress_log_ts = time.time() + progress_log_interval_sec

    set_startup_phase(service, PHASE_WAITING_HEALTH, '等待 /health 就绪')

    while time.time() < deadline:
        close_old_connections()
        service = ModelService.objects.filter(id=service_id).first()
        if not service:
            return

        if not service.is_process_alive():
            from .runtime_reconcile import format_startup_failure_message

            log_tail = _read_log_tail(log_path)
            message = format_startup_failure_message(
                log_tail,
                model_type=service.model_type,
                runtime_mode=getattr(service, 'runtime_mode', 'local') or 'local',
            )
            if log_tail:
                message = f'{message}；日志: {log_tail[:1200]}'
            _append_service_log(log_path, message)
            service.mark_error(message)
            set_startup_phase(service, PHASE_FAILED, message)
            return

        if _is_service_healthy(api_url):
            model_dir = service.get_runtime_dir() / 'models'
            service.mark_running(pid=service.process_pid, port=service.process_port, api_url=api_url)
            _sync_downloaded_weights_to_cache(service, model_dir, log_path)
            set_startup_phase(service, PHASE_READY, '服务已就绪')
            _append_service_log(log_path, f'启动成功: api_url={api_url}')
            return

        now_ts = time.time()
        if now_ts >= next_progress_log_ts:
            elapsed = max(0.0, now_ts - (deadline - max(startup_timeout_sec, wait_timeout)))
            msg = f'健康检查等待中: {elapsed:.0f}s'
            set_startup_phase(service, PHASE_WAITING_HEALTH, msg)
            _append_service_log(log_path, msg)
            next_progress_log_ts = now_ts + progress_log_interval_sec
        time.sleep(check_interval_sec)

    service.refresh_from_db()
    if service and service.is_process_alive():
        message = (
            f'接口进程已启动，/health 在 {int(max(startup_timeout_sec, wait_timeout))}s 内未就绪；'
            '预标注将继续等待或首次推理时加载权重'
        )
        set_startup_phase(service, PHASE_WAITING_HEALTH, message)
        _append_service_log(log_path, message)
        return

    log_tail = _read_log_tail(log_path)
    message = '模型服务启动失败：健康检查超时且进程已退出'
    if log_tail:
        message = f'{message}；日志: {log_tail}'
    service.mark_error(message)
    set_startup_phase(service, PHASE_FAILED, message)
