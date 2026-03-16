"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import math

from core.permissions import all_permissions
from data_manager.actions import DataManagerAction
from data_manager.functions import filters_ordering_selected_items_exist
from django.utils.timezone import localdate
from projects.functions.next_task import get_next_task
from rest_framework.exceptions import NotFound
from tasks.models import Annotation, Task
from tasks.serializers import NextTaskSerializer

logger = logging.getLogger(__name__)


def _qc_progress_for_project(project):
    """返回质检进度：已质检数、总子任务数、抽样检查比例（0-100）、质量分数。

    已质检数 = quality_result 非 0 且子任务已离开质检流程（不在 质检中/复检中/整改中）的子任务数。
    被驳回后重新进入 质检中/复检中/整改中 的子任务虽有 quality_result!=0，但尚未完成本轮质检，不计入已质检数，
    避免抽样比例被提前满足导致质检员领取不到子任务。
    质量分数 = 质检第一次通过数(quality_result 8,9) / 已质检数 * 100，保留两位；未启动质检为 None。
    """
    from tasks.choices import TaskStatusChoices

    # 总子任务数：与任务中心一致，优先用 project.task_number（若有注解），否则用实际 count
    total_tasks = getattr(project, 'task_number', None)
    if total_tasks is None:
        total_tasks = Task.objects.filter(project=project).count()
    total_tasks = total_tasks or 0

    # 已质检数：quality_result 非 0 且子任务已离开质检流程的子任务数
    # 排除仍处于 质检中/复检中/整改中 的子任务（它们可能因驳回后整改重新进入质检流程，quality_result 未重置）
    qc_in_progress_statuses = [
        TaskStatusChoices.QUALITY_CHECKING,
        TaskStatusChoices.RECHECK,
        TaskStatusChoices.CORRECTION,
    ]
    quality_checked = (
        Task.objects.filter(project=project)
        .exclude(quality_result=0)
        .exclude(task_status__in=qc_in_progress_statuses)
        .count()
    )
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
    # manual_check_percentage 不可为 null，默认 100 表示 100%
    manual_check_percentage = config.get('manual_check_percentage') if config.get('manual_check_percentage') is not None else 100

    logger.debug(
        f'_qc_progress_for_project: project={project.id}, quality_checked={quality_checked}, '
        f'total_tasks={total_tasks}, manual_check_percentage={manual_check_percentage}, '
        f'quality_score={quality_score}'
    )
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

    if not quality_check:
        task_config = project.task_config or {}
        if task_config.get('limit_annotator_workload', False):
            max_daily = task_config.get('max_daily_tasks', 1000)
            today = localdate()
            completed_today = (
                Annotation.objects.filter(
                    completed_by=request.user,
                    task__project=project,
                    was_cancelled=False,
                    created_at__date=today,
                )
                .values('task')
                .distinct()
                .count()
            )
            if completed_today >= max_daily:
                logger.info(
                    f'Daily limit reached: user={request.user.id}, project={project.id}, '
                    f'completed_today={completed_today}, max_daily={max_daily}'
                )
                return {
                    'noTask': True,
                    'dailyLimitReached': True,
                    'completed_today': completed_today,
                    'max_daily_tasks': max_daily,
                }

    # 检测整改模式：项目处于质检中/复检中，非质检模式请求
    correction_mode = False
    if not quality_check:
        from projects.choices import ProjectStatusChoices
        project_status = project.project_status
        if project_status in [ProjectStatusChoices.QUALITY_CHECKING, ProjectStatusChoices.RECHECK]:
            correction_mode = True

    logger.info(
        f'next_task: user={request.user.id}, project={project.id}, quality_check={quality_check}, '
        f'correction_mode={correction_mode}, dm_queue={dm_queue}, queryset_count={queryset.count()}'
    )

    next_task_obj, queue_info = get_next_task(
        request.user, queryset, project, dm_queue, quality_check=quality_check,
        correction_mode=correction_mode
    )

    quality_checked, total_tasks, manual_check_percentage, quality_score = _qc_progress_for_project(project)

    if next_task_obj is None:
        # 整改模式：无可用整改任务时返回 200 + noTask
        if correction_mode:
            from tasks.choices import TaskStatusChoices
            correction_count = Task.objects.filter(
                project=project, task_status=TaskStatusChoices.CORRECTION
            ).count()
            logger.info(
                f'next_task noTask (correction_mode): user={request.user.id}, project={project.id}, '
                f'remaining_correction_tasks={correction_count}'
            )
            return {
                'noTask': True,
                'correction_complete': correction_count == 0,
                'correction_count': correction_count,
            }
        # 质检模式：无可用任务时返回 200 + noTask，前端展示「质检任务完成页面」，不抛 404 避免当错误处理
        if quality_check:
            pct = manual_check_percentage
            if pct is not None and 0 < pct <= 1:
                pct = pct * 100
            pct = pct or 0
            required_count = math.ceil(total_tasks * pct / 100) if total_tasks > 0 else 0
            logger.info(
                f'next_task noTask: user={request.user.id}, project={project.id}, '
                f'reason=get_next_task_returned_none, quality_checked={quality_checked}, '
                f'total_tasks={total_tasks}, required_count={required_count}, '
                f'manual_check_percentage={manual_check_percentage}'
            )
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
            logger.info(
                f'next_task noTask: user={request.user.id}, project={project.id}, '
                f'reason=ratio_reached, quality_checked={quality_checked}, '
                f'required_count={required_count}, total_tasks={total_tasks}, '
                f'manual_check_percentage={manual_check_percentage}, '
                f'next_task_found_id={next_task_obj.id}'
            )
            result = {
                'noTask': True,
                'quality_progress': quality_checked,
                'total_tasks': total_tasks,
                'manual_check_percentage': manual_check_percentage,
            }
            if quality_score is not None:
                result['quality_score'] = quality_score
            return result

    # serialize task
    # 标注模式也需要返回 annotations：
    # - 用于首屏加载预标注（当前用户无提交时）
    # - 用于优先命中当前用户最后提交结果（当前用户已有提交时）
    include_annotations = True
    context = {
        'request': request,
        'project': project,
        'resolve_uri': True,
        'annotations': include_annotations,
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
    elif correction_mode:
        from tasks.choices import TaskStatusChoices
        correction_count = Task.objects.filter(
            project=project, task_status=TaskStatusChoices.CORRECTION
        ).count()
        response['correction_mode'] = True
        response['correction_count'] = correction_count
        annotation_progress, total_tasks = _annotation_progress_for_project(request.user, project)
        response['annotation_progress'] = annotation_progress
        response['total_tasks'] = total_tasks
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
