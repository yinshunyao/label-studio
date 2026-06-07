"""卡片标注视图批次锁定（并行标注模式下多标注员互斥）。"""

from __future__ import annotations

from datetime import timedelta
from typing import Iterable, Optional

from django.conf import settings
from django.db import transaction
from django.db.models import Exists, OuterRef, QuerySet
from django.utils.timezone import now
from projects.models import Project
from tasks.models import Task, TaskLock
from users.models import User


def get_grid_annotate_lock_ttl(project: Optional[Project] = None) -> int:
    """默认 5 分钟；可通过环境变量 GRID_ANNOTATE_LOCK_TTL 覆盖。"""
    ttl = getattr(settings, 'GRID_ANNOTATE_LOCK_TTL', 300)
    try:
        ttl = int(ttl)
    except (TypeError, ValueError):
        ttl = 300
    return max(60, ttl)


def is_parallel_annotation_project(project: Project) -> bool:
    """并行标注：单任务需多名标注员（annotator_count_per_task > 1）。"""
    task_config = project.task_config or project.task_config_draft or {}
    count = task_config.get('annotator_count_per_task')
    if count is None:
        count = getattr(project, 'maximum_annotations', 1)
    try:
        return int(count) > 1
    except (TypeError, ValueError):
        return False


def _user_display(user: User) -> str:
    for attr in ('display_name', 'username', 'email'):
        value = getattr(user, attr, None)
        if value:
            return str(value)
    return str(user.id)


def serialize_grid_lock(lock: TaskLock, current_user: Optional[User] = None) -> dict:
    holder = lock.user
    return {
        'locked': True,
        'locked_by': holder.id if holder else None,
        'locked_by_email': getattr(holder, 'email', '') if holder else '',
        'locked_by_name': _user_display(holder) if holder else '',
        'locked_at': lock.created_at.isoformat() if lock.created_at else None,
        'expires_at': lock.expire_at.isoformat() if lock.expire_at else None,
        'is_mine': bool(current_user and holder and holder.id == current_user.id),
    }


def get_grid_lock_info_map(
    task_ids: Iterable[int],
    project: Project,
    current_user: Optional[User] = None,
) -> dict[int, dict]:
    if not is_parallel_annotation_project(project):
        return {}

    ids = list({int(i) for i in task_ids if i is not None})
    if not ids:
        return {}

    locks = (
        TaskLock.objects.filter(task_id__in=ids, task__project=project, expire_at__gt=now())
        .select_related('user')
        .order_by('-expire_at')
    )
    result: dict[int, dict] = {}
    for lock in locks:
        if lock.task_id not in result:
            result[lock.task_id] = serialize_grid_lock(lock, current_user)
    return result


def filter_exclude_others_grid_locks(queryset: QuerySet, user: User, project: Project) -> QuerySet:
    """标注视图：排除被其他用户锁定的任务；保留本人锁定或未锁定的任务。"""
    if not is_parallel_annotation_project(project):
        return queryset

    locked_by_other = TaskLock.objects.filter(
        task_id=OuterRef('pk'),
        expire_at__gt=now(),
    ).exclude(user_id=user.id)

    return queryset.annotate(_grid_locked_by_other=Exists(locked_by_other)).filter(_grid_locked_by_other=False)


def prioritize_self_grid_locks(queryset: QuerySet, user: User, project: Project) -> QuerySet:
    """标注视图列表：当前用户已锁定的任务排在前面，便于提交后刷新仍能看到本批锁定数据。"""
    if not is_parallel_annotation_project(project):
        return queryset

    my_lock = TaskLock.objects.filter(
        task_id=OuterRef('pk'),
        user_id=user.id,
        expire_at__gt=now(),
    )
    return queryset.annotate(_has_my_grid_lock=Exists(my_lock)).order_by('-_has_my_grid_lock', 'id')


def _release_user_project_locks_except(project: Project, user: User, keep_task_ids: Optional[set] = None) -> int:
    qs = TaskLock.objects.filter(user=user, task__project=project)
    if keep_task_ids:
        qs = qs.exclude(task_id__in=keep_task_ids)
    deleted, _ = qs.delete()
    return deleted


def acquire_grid_batch_locks(project: Project, user: User, task_ids: Iterable[int], *, replace: bool = True) -> dict:
    """锁定当前批次；replace=True 时释放该用户在本项目下不在 task_ids 中的锁。"""
    if not is_parallel_annotation_project(project):
        return {'acquired': [], 'skipped': [], 'parallel_mode': False}

    ttl = get_grid_annotate_lock_ttl(project)
    expire_at = now() + timedelta(seconds=ttl)
    normalized_ids = [int(i) for i in task_ids if i is not None]
    keep_ids = set(normalized_ids)

    acquired: list[int] = []
    skipped: list[dict] = []

    with transaction.atomic():
        if replace:
            _release_user_project_locks_except(project, user, keep_ids)

        for task_id in normalized_ids:
            task = Task.objects.select_for_update().filter(project=project, id=task_id).first()
            if not task:
                skipped.append({'task_id': task_id, 'reason': 'not_found'})
                continue

            task.clear_expired_locks()

            if TaskLock.objects.filter(task=task, expire_at__gt=now()).exclude(user=user).exists():
                skipped.append({'task_id': task_id, 'reason': 'locked_by_other'})
                continue

            lock, created = TaskLock.objects.get_or_create(
                task=task,
                user=user,
                defaults={'expire_at': expire_at},
            )
            if not created:
                lock.expire_at = expire_at
                lock.save(update_fields=['expire_at'])
            acquired.append(task_id)

    return {
        'parallel_mode': True,
        'acquired': acquired,
        'skipped': skipped,
        'expires_at': expire_at.isoformat(),
        'ttl_seconds': ttl,
    }


def release_grid_batch_locks(
    project: Project,
    user: User,
    task_ids: Optional[Iterable[int]] = None,
) -> dict:
    qs = TaskLock.objects.filter(user=user, task__project=project)
    if task_ids is not None:
        qs = qs.filter(task_id__in=[int(i) for i in task_ids if i is not None])
    deleted, _ = qs.delete()
    return {'released_count': deleted}


def heartbeat_grid_batch_locks(project: Project, user: User, task_ids: Iterable[int]) -> dict:
    if not is_parallel_annotation_project(project):
        return {'extended': [], 'parallel_mode': False}

    ttl = get_grid_annotate_lock_ttl(project)
    expire_at = now() + timedelta(seconds=ttl)
    extended: list[int] = []

    with transaction.atomic():
        for task_id in task_ids:
            lock = (
                TaskLock.objects.select_for_update()
                .filter(task_id=int(task_id), task__project=project, user=user, expire_at__gt=now())
                .first()
            )
            if lock:
                lock.expire_at = expire_at
                lock.save(update_fields=['expire_at'])
                extended.append(int(task_id))

    return {
        'parallel_mode': True,
        'extended': extended,
        'expires_at': expire_at.isoformat(),
        'ttl_seconds': ttl,
    }
