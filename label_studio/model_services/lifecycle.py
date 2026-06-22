"""模型服务自动停服与预标注需求判定。"""
from __future__ import annotations

import logging
import os
import signal
import time
from typing import Optional

from django.conf import settings

from pre_annotate.config_utils import normalize_bool

logger = logging.getLogger(__name__)

MAX_TASK_CREATED_SERVICES = 3

RESERVED_RUNTIME_ENV_KEYS = frozenset(
    {
        'MODEL_DIR',
        'MODEL_ROOT',
        'PYTHONPATH',
        'PATH',
        'HOME',
        'LABEL_STUDIO_URL',
        'LABEL_STUDIO_API_KEY',
    }
)

RUNTIME_ENV_WHITELIST_BY_MODEL_TYPE = {
    'yolo': {'DEVICE'},
    'pdf2md_opendataloader': {'DATA_ROOT_DIR', 'PDF_OUTPUT_FORMAT', 'PDF_HYBRID', 'PDF_HYBRID_MODE', 'PDF_PASSWORD'},
}


def get_runtime_env_whitelist(model_type: str) -> set:
    return set(RUNTIME_ENV_WHITELIST_BY_MODEL_TYPE.get((model_type or '').strip().lower(), ()))


def sanitize_runtime_env(model_type: str, runtime_env: Optional[dict]) -> dict:
    if not isinstance(runtime_env, dict):
        return {}
    allowed = get_runtime_env_whitelist(model_type)
    cleaned = {}
    for key, value in runtime_env.items():
        key_text = str(key or '').strip()
        if not key_text or key_text in RESERVED_RUNTIME_ENV_KEYS:
            continue
        if key_text not in allowed:
            continue
        cleaned[key_text] = str(value).strip() if value is not None else ''
    return cleaned


def merge_runtime_env_into_process_env(service, env: dict) -> None:
    for key, value in (service.runtime_env or {}).items():
        if value is not None and str(value).strip():
            env[key] = str(value).strip()


def effective_task_config_for_project(project) -> dict:
    if getattr(project, 'is_draft', False) and project.task_config_draft:
        return project.task_config_draft or {}
    return project.task_config or project.task_config_draft or {}


def project_references_service(project, service_id: int) -> bool:
    config = effective_task_config_for_project(project)
    if not normalize_bool(config.get('preannotation_enabled'), default=False):
        return False
    if not normalize_bool(config.get('preannotation_small_model_enabled'), default=False):
        return False
    raw_id = config.get('preannotation_small_model_service_id')
    if raw_id in (None, ''):
        return False
    try:
        return int(raw_id) == int(service_id)
    except (TypeError, ValueError):
        return False


def project_has_active_preannotate_work(project) -> bool:
    from projects.choices import ProjectStatusChoices
    from tasks.choices import PreAnnotateStatusChoices
    from tasks.models import Task

    if project.project_status == ProjectStatusChoices.PRE_ANNOTATING:
        return True
    return Task.objects.filter(
        project_id=project.id,
        pre_annotate_status__in=[PreAnnotateStatusChoices.PENDING, PreAnnotateStatusChoices.PROCESSING],
    ).exists()


def service_has_active_demand(service) -> bool:
    from .models import ModelService

    if not isinstance(service, ModelService):
        service = ModelService.objects.filter(id=service).first()
    if not service:
        return False

    from projects.models import Project

    projects = Project.objects.filter(organization_id=service.organization_id).only(
        'id',
        'project_status',
        'is_draft',
        'task_config',
        'task_config_draft',
    )
    for project in projects:
        if not project_references_service(project, service.id):
            continue
        if project_has_active_preannotate_work(project):
            return True
    return False


def _append_service_log(log_path, message: str) -> None:
    try:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with open(log_path, 'a', encoding='utf-8') as logf:
            logf.write(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] {message}\n')
    except OSError:
        pass


def stop_model_service_instance(service, reason: str = 'manual') -> bool:
    """停止模型服务进程；返回是否成功停止。"""
    from .models import ModelServiceStatus

    log_path = service.get_runtime_dir() / 'service.log'
    _append_service_log(
        log_path,
        f'停止请求: reason={reason}, id={service.id}, mode={service.runtime_mode}, '
        f'pid={service.process_pid}, status={service.service_status}',
    )

    if (service.runtime_mode or 'local').strip().lower() == 'docker':
        from .docker_runtime import stop_docker_model_service

        stop_docker_model_service(service, log_path=log_path)
        service.mark_stopped()
        _append_service_log(log_path, f'Docker 模型服务已停止: reason={reason}')
        logger.info('Docker 模型服务已停止: id=%s, reason=%s', service.id, reason)
        return True

    if service.process_pid:
        try:
            os.killpg(int(service.process_pid), signal.SIGTERM)
        except OSError as exc:
            _append_service_log(log_path, f'发送 SIGTERM 失败: {exc}')

        wait_deadline = time.time() + 3.0
        while time.time() < wait_deadline and service.is_process_alive():
            time.sleep(0.2)

        if service.is_process_alive():
            try:
                os.killpg(int(service.process_pid), signal.SIGKILL)
            except OSError as exc:
                _append_service_log(log_path, f'发送 SIGKILL 失败: {exc}')

    if service.is_process_alive():
        message = '模型服务停止失败，进程仍在运行'
        _append_service_log(log_path, message)
        service.mark_error(message)
        return False

    service.mark_stopped()
    _append_service_log(log_path, f'模型服务已停止: reason={reason}')
    logger.info('模型服务已停止: id=%s, reason=%s', service.id, reason)
    return True


def maybe_auto_stop_service(service, *, finished_project_id: Optional[int] = None) -> None:
    from .models import ModelService, ModelServiceStatus

    if isinstance(service, int):
        service = ModelService.objects.filter(id=service).first()
    if not service or not service.auto_stop_enabled:
        return
    if service.service_status not in {ModelServiceStatus.RUNNING, ModelServiceStatus.STARTING}:
        return

    should_stop = False
    reason = 'auto_stop'

    if not service.is_shared:
        if finished_project_id and service.source_project_id == finished_project_id:
            from projects.models import Project

            project = Project.objects.filter(id=finished_project_id).first()
            if project and not project_has_active_preannotate_work(project):
                should_stop = True
                reason = 'auto_stop_task_preannotate_done'
    else:
        if not service_has_active_demand(service):
            should_stop = True
            reason = 'auto_stop_no_preannotate_demand'

    if should_stop:
        stop_model_service_instance(service, reason=reason)


def maybe_auto_stop_after_preannotate(project) -> None:
    """预标注流程结束后，按策略尝试自动停止关联模型服务。"""
    from .models import ModelService

    config = effective_task_config_for_project(project)
    if not normalize_bool(config.get('preannotation_small_model_enabled'), default=False):
        return
    service_id = config.get('preannotation_small_model_service_id')
    if service_id in (None, ''):
        return
    try:
        service_id = int(service_id)
    except (TypeError, ValueError):
        return

    service = ModelService.objects.filter(id=service_id, organization_id=project.organization_id).first()
    if not service:
        return

    maybe_auto_stop_service(service, finished_project_id=project.id)

    if service.is_shared:
        for shared_service in ModelService.objects.filter(
            organization_id=project.organization_id,
            is_shared=True,
            auto_stop_enabled=True,
        ).exclude(id=service.id):
            maybe_auto_stop_service(shared_service, finished_project_id=project.id)


def recheck_auto_stop_for_organization(organization_id: int, *, exclude_service_ids=None) -> None:
    from .models import ModelService

    exclude_service_ids = set(exclude_service_ids or [])
    qs = ModelService.objects.filter(organization_id=organization_id, auto_stop_enabled=True)
    for service in qs:
        if service.id in exclude_service_ids:
            continue
        maybe_auto_stop_service(service)


def filter_selectable_services(queryset, project_id: Optional[int]):
    from django.db.models import Q

    project_id = int(project_id) if project_id not in (None, '') else None
    if project_id:
        return queryset.filter(
            Q(source_project_id=project_id)
            | Q(is_shared=True, auto_stop_enabled=True)
            | Q(auto_stop_enabled=False, service_status='running')
        ).distinct()
    return queryset.filter(
        Q(auto_stop_enabled=False, service_status='running') | Q(is_shared=True, auto_stop_enabled=True)
    )
