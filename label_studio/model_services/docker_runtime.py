"""
按官方 label-studio-ml-backend 示例的 docker-compose 启动模型服务。
"""
from __future__ import annotations

import os
import re
import subprocess
import time
from pathlib import Path
from typing import Optional

from django.conf import settings

logger = __import__('logging').getLogger(__name__)

DEFAULT_CONTAINER_PORT = 9090
COMPOSE_PROJECT_PREFIX = 'labelstudio-ms'


def get_builtin_example_dir(model_type: str) -> Optional[Path]:
    from .api import ML_BACKEND_EXAMPLES_ROOT

    model_type = (model_type or '').strip()
    if not model_type:
        return None
    path = ML_BACKEND_EXAMPLES_ROOT / model_type
    if path.is_dir() and (path / 'docker-compose.yml').exists():
        return path
    return None


def supports_docker_compose(model_type: str) -> bool:
    return get_builtin_example_dir(model_type) is not None


def parse_official_compose_metadata(compose_path: Path) -> dict:
    """
    解析官方 docker-compose.yml：服务名、容器内端口、MODEL_DIR 挂载点。
    """
    text = compose_path.read_text(encoding='utf-8', errors='replace')
    service_name = 'model'
    service_match = re.search(r'^services:\s*\n\s+([A-Za-z0-9_.-]+)\s*:', text, re.M)
    if service_match:
        service_name = service_match.group(1)

    container_port = DEFAULT_CONTAINER_PORT
    port_match = re.search(r'^\s*-\s*["\']?(\d+)\s*:\s*(\d+)', text, re.M)
    if port_match:
        container_port = int(port_match.group(2))

    model_dir_in_container = '/data/models'
    for pattern in (
        r'MODEL_DIR\s*=\s*([/\w.-]+)',
        r'MODEL_ROOT\s*=\s*([/\w.-]+)',
    ):
        env_match = re.search(pattern, text)
        if env_match:
            model_dir_in_container = env_match.group(1).strip()
            break

    return {
        'service_name': service_name,
        'container_port': container_port,
        'model_dir_in_container': model_dir_in_container,
    }


def compose_project_name(service_id: int) -> str:
    return f'{COMPOSE_PROJECT_PREFIX}-{service_id}'


def write_compose_override(
    *,
    override_path: Path,
    service_name: str,
    host_port: int,
    container_port: int,
    host_models_dir: Path,
    model_dir_in_container: str,
    extra_env: Optional[dict] = None,
) -> None:
    host_models = str(host_models_dir.resolve())
    lines = [
        'services:',
        f'  {service_name}:',
        '    ports:',
        f'      - "{host_port}:{container_port}"',
        '    volumes:',
        f'      - "{host_models}:{model_dir_in_container}"',
    ]
    if extra_env:
        lines.append('    environment:')
        for key, value in extra_env.items():
            if value is not None and str(value).strip():
                lines.append(f'      - {key}={value}')
    override_path.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def _run_compose(cmd: list[str], *, cwd: Path, log_path: Path, timeout_sec: float = 600) -> subprocess.CompletedProcess:
    from .lifecycle import _append_service_log

    _append_service_log(log_path, f'docker compose: {" ".join(cmd)}')
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        timeout=timeout_sec,
        check=False,
    )


def is_docker_service_running(service) -> bool:
    container_id = (getattr(service, 'docker_container_id', None) or '').strip()
    if container_id:
        proc = subprocess.run(
            ['docker', 'inspect', '-f', '{{.State.Running}}', container_id],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        return proc.returncode == 0 and proc.stdout.strip().lower() == 'true'

    project = (getattr(service, 'docker_compose_project', None) or '').strip()
    if not project:
        return False
    proc = subprocess.run(
        ['docker', 'compose', '-p', project, 'ps', '-q'],
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    return bool((proc.stdout or '').strip())


def resolve_docker_container_id(project: str, example_dir: Path) -> str:
    proc = subprocess.run(
        [
            'docker',
            'compose',
            '-f',
            str(example_dir / 'docker-compose.yml'),
            '-p',
            project,
            'ps',
            '-q',
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
        cwd=str(example_dir),
    )
    lines = [line.strip() for line in (proc.stdout or '').splitlines() if line.strip()]
    return lines[0] if lines else ''


def stop_docker_model_service(service, *, log_path: Optional[Path] = None) -> bool:
    from .lifecycle import _append_service_log

    if log_path is None:
        log_path = service.get_runtime_dir() / 'service.log'

    example_dir = get_builtin_example_dir(service.model_type)
    project = (service.docker_compose_project or compose_project_name(service.id)).strip()
    if not example_dir or not project:
        return True

    override_path = service.get_runtime_dir() / 'docker-compose.override.yml'
    files = ['-f', str(example_dir / 'docker-compose.yml')]
    if override_path.exists():
        files.extend(['-f', str(override_path)])

    proc = _run_compose(
        ['docker', 'compose', *files, '-p', project, 'down', '--remove-orphans'],
        cwd=example_dir,
        log_path=log_path,
        timeout_sec=120,
    )
    if proc.returncode != 0:
        _append_service_log(log_path, f'docker compose down 非零退出: {proc.stderr or proc.stdout}')
    service.docker_container_id = None
    service.save(update_fields=['docker_container_id', 'updated_at'])
    return proc.returncode == 0


def launch_docker_model_service(
    service,
    *,
    host_port: int,
    log_path: Path,
    label_studio_host: Optional[str] = None,
) -> tuple[str, int]:
    """
    启动 Docker 服务。返回 (container_id, host_port)。
    """
    from .lifecycle import _append_service_log

    example_dir = get_builtin_example_dir(service.model_type)
    if not example_dir:
        raise FileNotFoundError(f'模型类型 {service.model_type} 无官方 docker-compose.yml，无法使用 Docker 模式')

    meta = parse_official_compose_metadata(example_dir / 'docker-compose.yml')
    container_port = meta['container_port']
    runtime_dir = service.get_runtime_dir()
    model_dir = runtime_dir / 'models'
    model_dir.mkdir(parents=True, exist_ok=True)

    override_path = runtime_dir / 'docker-compose.override.yml'
    ls_host = label_studio_host or os.environ.get(
        'LABEL_STUDIO_HOST',
        getattr(settings, 'LABEL_STUDIO_HOST', None) or 'http://host.docker.internal:8080',
    )
    extra_env = {
        'LABEL_STUDIO_HOST': ls_host,
        'LABEL_STUDIO_URL': ls_host,
        'MODEL_DIR': meta['model_dir_in_container'],
        'MODEL_ROOT': meta['model_dir_in_container'],
        'ALLOW_CUSTOM_MODEL_PATH': 'true',
    }
    write_compose_override(
        override_path=override_path,
        service_name=meta['service_name'],
        host_port=host_port,
        container_port=container_port,
        host_models_dir=model_dir,
        model_dir_in_container=meta['model_dir_in_container'],
        extra_env=extra_env,
    )

    project = compose_project_name(service.id)
    service.docker_compose_project = project
    service.save(update_fields=['docker_compose_project', 'updated_at'])

    compose_files = ['-f', str(example_dir / 'docker-compose.yml'), '-f', str(override_path)]
    down_proc = _run_compose(
        ['docker', 'compose', *compose_files, '-p', project, 'down', '--remove-orphans'],
        cwd=example_dir,
        log_path=log_path,
        timeout_sec=120,
    )
    if down_proc.returncode != 0:
        _append_service_log(log_path, f'清理旧容器: {down_proc.stderr or down_proc.stdout}')

    up_proc = _run_compose(
        ['docker', 'compose', *compose_files, '-p', project, 'up', '-d', '--build'],
        cwd=example_dir,
        log_path=log_path,
        timeout_sec=900,
    )
    if up_proc.stdout:
        _append_service_log(log_path, up_proc.stdout[-2000:])
    if up_proc.returncode != 0:
        detail = (up_proc.stderr or up_proc.stdout or 'docker compose up 失败').strip()
        raise RuntimeError(detail[:2000])

    container_id = ''
    for _ in range(30):
        container_id = resolve_docker_container_id(project, example_dir)
        if container_id:
            break
        time.sleep(1)

    if not container_id:
        raise RuntimeError('Docker 容器未创建成功，请检查 docker compose 日志')

    service.docker_container_id = container_id
    service.save(update_fields=['docker_container_id', 'updated_at'])
    _append_service_log(
        log_path,
        f'Docker 已启动: project={project}, container={container_id}, '
        f'api=http://127.0.0.1:{host_port} (映射容器 {container_port})',
    )
    return container_id, host_port
