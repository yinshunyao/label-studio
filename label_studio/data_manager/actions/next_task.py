"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import math

from core.permissions import all_permissions
from data_manager.actions import DataManagerAction
from data_manager.functions import filters_ordering_selected_items_exist
from projects.functions.next_task import get_next_task
from rest_framework.exceptions import NotFound
from tasks.models import Task
from tasks.serializers import NextTaskSerializer

logger = logging.getLogger(__name__)


def _qc_progress_for_project(project):
    """返回质检进度：已质检数、总子任务数、抽样检查比例（0-100）、质量分数。

    已质检数 = quality_result 非 0 的子任务数；总数为 project 子任务数。
    质量分数 = 质检第一次通过数(quality_result 8,9) / 已质检数 * 100，保留两位；未启动质检为 None。
    """
    # 总子任务数：与任务中心一致，优先用 project.task_number（若有注解），否则用实际 count
    total_tasks = getattr(project, 'task_number', None)
    if total_tasks is None:
        total_tasks = Task.objects.filter(project=project).count()
    total_tasks = total_tasks or 0

    # 已质检数：quality_result 非 0 的子任务数
    quality_checked = Task.objects.filter(project=project).exclude(quality_result=0).count()
    # 质检第一次通过数：quality_result 为 8、9 的子任务数
    first_pass_count = Task.objects.filter(
        project=project,
        quality_result__in=(8, 9),
    ).count()
    if quality_checked > 0:
        quality_score = round(float(first_pass_count) / quality_checked * 100, 2)
    else:
        quality_score = None

    config = getattr(project, 'task_config', None) or getattr(project, 'task_config_draft', None) or {}
    # manual_check_percentage 不可为 null，默认 25 表示 25%
    manual_check_percentage = config.get('manual_check_percentage') if config.get('manual_check_percentage') is not None else 25
    return quality_checked, total_tasks, manual_check_percentage, quality_score


def _annotation_progress_for_project(user, project):
    """返回标注进度：当前用户已标注任务数、项目总任务数。用于「标注所有任务」界面展示 已标注数+1/任务总数。"""
    total_tasks = getattr(project, 'task_number', None)
    if total_tasks is None:
        total_tasks = Task.objects.filter(project=project).count()
    total_tasks = total_tasks or 0
    # 已标注数：至少有一条非取消标注且 completed_by=当前用户 的任务数
    annotation_progress = (
        Task.objects.filter(project=project)
        .filter(annotations__completed_by=user, annotations__was_cancelled=False)
        .distinct()
        .count()
    )
    return annotation_progress, total_tasks


def next_task(project, queryset, **kwargs):
    """Generate next task for labeling stream

    :param project: project
    :param queryset: task ids to sample from
    :param kwargs: arguments from api request
    """

    request = kwargs['request']
    dm_queue = filters_ordering_selected_items_exist(request.data)
    _qc = request.GET.get('quality_check') or (request.data and request.data.get('quality_check'))
    quality_check = _qc in (1, '1', True)
    next_task_obj, queue_info = get_next_task(
        request.user, queryset, project, dm_queue, quality_check=quality_check
    )

    quality_checked, total_tasks, manual_check_percentage, quality_score = _qc_progress_for_project(project)

    if next_task_obj is None:
        # 质检模式：无可用任务时返回 200 + noTask，前端展示「质检任务完成页面」，不抛 404 避免当错误处理
        if quality_check:
            result = {
                'noTask': True,
                'quality_progress': quality_checked,
                'total_tasks': total_tasks,
                'manual_check_percentage': manual_check_percentage,
            }
            if quality_score is not None:
                result['quality_score'] = quality_score
            return result
        raise NotFound(f'There are no tasks for {request.user}')

    # 质检模式：已达到抽样检查比例时不再下发任务，直接返回 noTask，前端跳转到「任务质检完成页面」（与标注完成页一致）
    if quality_check and total_tasks > 0:
        pct = manual_check_percentage
        if pct is not None and 0 < pct <= 1:
            pct = pct * 100
        pct = pct or 0
        required_count = math.ceil(total_tasks * pct / 100)
        if quality_checked >= required_count:
            result = {
                'noTask': True,
                'quality_progress': quality_checked,
                'total_tasks': total_tasks,
                'manual_check_percentage': manual_check_percentage,
            }
            if quality_score is not None:
                result['quality_score'] = quality_score
            return result

    # serialize task；质检模式需返回 annotations，供前端选中已有标注并 PATCH 提交质检结果，避免 PATCH /api/annotations/null
    context = {
        'request': request,
        'project': project,
        'resolve_uri': True,
        'annotations': quality_check,
        'quality_check': quality_check,
    }
    serializer = NextTaskSerializer(next_task_obj, context=context)
    response = serializer.data
    response['queue'] = queue_info
    if quality_check:
        response['quality_progress'] = quality_checked
        response['total_tasks'] = total_tasks
        response['manual_check_percentage'] = manual_check_percentage
        if quality_score is not None:
            response['quality_score'] = quality_score
    else:
        # 标注模式：返回标注进度，前端展示「已标注数+1 / 任务总数」
        annotation_progress, total_tasks = _annotation_progress_for_project(request.user, project)
        response['annotation_progress'] = annotation_progress
        response['total_tasks'] = total_tasks
    return response


actions: list[DataManagerAction] = [
    {
        'entry_point': next_task,
        'permission': all_permissions.projects_view,
        'title': 'Generate Next Task',
        'order': 0,
        'hidden': True,
    }
]
