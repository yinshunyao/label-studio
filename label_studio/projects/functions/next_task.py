import logging
from collections import Counter
from typing import List, Tuple, Union

from core.feature_flags import flag_set
from core.utils.common import conditional_atomic, db_is_not_sqlite, load_func
from core.utils.db import fast_first
from django.conf import settings
from django.db.models import BooleanField, Case, Count, Exists, F, Max, OuterRef, Q, QuerySet, Value, When
from django.db.models.fields import DecimalField
from django.utils.timezone import now
from projects.functions.stream_history import add_stream_history
from projects.models import Project
from tasks.models import Annotation, Task, TaskLock
from users.models import User

logger = logging.getLogger(__name__)


# Hook for GT-first gating (Enterprise can override via settings)
def _oss_should_attempt_gt_first(user: User, project: Project) -> bool:
    # Open-source default: if project enables GT-first, allow it without onboarding gates
    return bool(project.show_ground_truth_first)


get_tasks_agreement_queryset = load_func(settings.GET_TASKS_AGREEMENT_QUERYSET)
should_attempt_ground_truth_first = (
    load_func(settings.SHOULD_ATTEMPT_GROUND_TRUTH_FIRST) or _oss_should_attempt_gt_first
)


def get_next_task_logging_level(user: User) -> int:
    level = logging.DEBUG
    if flag_set('fflag_fix_back_dev_4185_next_task_additional_logging_long', user=user):
        level = logging.INFO
    return level


def _get_random_unlocked(task_query: QuerySet[Task], user: User, upper_limit=None) -> Union[Task, None]:
    for task in task_query.order_by('?').only('id')[: settings.RANDOM_NEXT_TASK_SAMPLE_SIZE]:
        try:
            task = Task.objects.select_for_update(skip_locked=True).get(pk=task.id)
            if not task.has_lock(user):
                return task
        except Task.DoesNotExist:
            logger.debug('Task with id {} locked'.format(task.id))


def _get_random_qc_available(task_query: QuerySet[Task], user: User) -> Union[Task, None]:
    """质检模式：随机取一条未被其他用户锁定的任务，仅看 TaskLock，不看 overlap/annotations。"""
    for task in task_query.order_by('?').only('id')[: settings.RANDOM_NEXT_TASK_SAMPLE_SIZE]:
        if TaskLock.objects.filter(task_id=task.id, expire_at__gt=now()).exclude(user=user).exists():
            continue
        try:
            task = Task.objects.select_for_update(skip_locked=True).get(pk=task.id)
            if TaskLock.objects.filter(task=task, expire_at__gt=now()).exclude(user=user).exists():
                continue
            return task
        except Task.DoesNotExist:
            logger.debug('Task with id {} row locked'.format(task.id))
    return None


def _get_sorted_qc_available(task_query: QuerySet[Task], user: User, sort_mode: str = 'random') -> Union[Task, None]:
    """质检模式：根据排序模式取一条未被其他用户锁定的任务。
    sort_mode: 'id_asc' 按ID升序, 'random' 随机
    """
    if sort_mode == 'id_asc':
        ordering = 'id'
    else:
        ordering = '?'
    
    for task in task_query.order_by(ordering).only('id')[: settings.RANDOM_NEXT_TASK_SAMPLE_SIZE]:
        if TaskLock.objects.filter(task_id=task.id, expire_at__gt=now()).exclude(user=user).exists():
            continue
        try:
            task = Task.objects.select_for_update(skip_locked=True).get(pk=task.id)
            if TaskLock.objects.filter(task=task, expire_at__gt=now()).exclude(user=user).exists():
                continue
            return task
        except Task.DoesNotExist:
            logger.debug('Task with id {} row locked'.format(task.id))
    return None


def _get_sequential_qc_available_with_stale_lock_cleanup(
    task_query: QuerySet[Task], user: User, sort_mode: str = 'random'
) -> Union[Task, None]:
    """顺序质检兜底：若任务仅被“已质检用户”锁定，则释放该锁并重新分发。"""
    ordering = 'id' if sort_mode == 'id_asc' else '?'
    sample_tasks = task_query.order_by(ordering).only('id', 'quality_check_records')[: settings.RANDOM_NEXT_TASK_SAMPLE_SIZE]

    for task in sample_tasks:
        active_other_locks = TaskLock.objects.filter(task_id=task.id, expire_at__gt=now()).exclude(user=user)
        if not active_other_locks.exists():
            continue

        lock_user_ids = set(active_other_locks.values_list('user_id', flat=True))
        reviewed_user_ids = {
            rec.get('user_id') for rec in (task.quality_check_records or []) if rec.get('user_id') is not None
        }
        task_status_str = str(task.task_status or '')
        is_recheck_round_with_cleared_records = (
            '复检' in task_status_str or task_status_str.upper() in {'RECHECK'}
        ) and not reviewed_user_ids

        # 可释放场景：
        # 1) 锁持有人均已完成过该任务质检（不应继续占用分发）
        # 2) 复检新轮次 records 已清空，历史残留锁不应阻塞下一位质检员
        if not lock_user_ids.issubset(reviewed_user_ids) and not is_recheck_round_with_cleared_records:
            logger.info(
                f'Sequential QC fallback skip task={task.id}: lock_users={list(lock_user_ids)}, '
                f'reviewed_users={list(reviewed_user_ids)}, status={task_status_str}'
            )
            continue

        deleted_count, _ = active_other_locks.delete()
        logger.info(
            f'Sequential QC fallback: released stale locks for task={task.id}, '
            f'released_count={deleted_count}, lock_users={list(lock_user_ids)}, '
            f'status={task_status_str}, records_count={len(reviewed_user_ids)}'
        )

        try:
            locked_task = Task.objects.select_for_update(skip_locked=True).get(pk=task.id)
            if TaskLock.objects.filter(task=locked_task, expire_at__gt=now()).exclude(user=user).exists():
                continue
            return locked_task
        except Task.DoesNotExist:
            logger.debug('Task with id {} row locked in sequential fallback'.format(task.id))

    return None


def _get_first_unlocked(tasks_query: QuerySet[Task], user) -> Union[Task, None]:
    # Skip tasks that are locked due to being taken by collaborators
    for task_id in tasks_query.values_list('id', flat=True):
        try:
            task = Task.objects.select_for_update(skip_locked=True).get(pk=task_id)
            if not task.has_lock(user):
                return task

        except Task.DoesNotExist:
            logger.debug('Task with id {} locked'.format(task_id))


def _try_ground_truth(tasks: QuerySet[Task], project: Project, user: User) -> Union[Task, None]:
    """Returns task from ground truth set"""
    ground_truth = Annotation.objects.filter(task=OuterRef('pk'), ground_truth=True)
    not_solved_tasks_with_ground_truths = tasks.annotate(has_ground_truths=Exists(ground_truth)).filter(
        has_ground_truths=True
    )
    if not_solved_tasks_with_ground_truths.exists():
        if project.sampling == project.SEQUENCE:
            return _get_first_unlocked(not_solved_tasks_with_ground_truths, user)
        return _get_random_unlocked(not_solved_tasks_with_ground_truths, user)


def _try_tasks_with_overlap(tasks: QuerySet[Task]) -> Tuple[Union[Task, None], QuerySet[Task]]:
    """Filter out tasks without overlap (doesn't return next task)"""
    tasks_with_overlap = tasks.filter(overlap__gt=1)
    if tasks_with_overlap.exists():
        return None, tasks_with_overlap
    else:
        return None, tasks.filter(overlap=1)


def _try_breadth_first(tasks: QuerySet[Task], user: User, project: Project) -> Union[Task, None]:
    """Try to find tasks with maximum amount of annotations, since we are trying to label tasks as fast as possible"""

    # Exclude ground truth annotations from the count when not in onboarding mode
    # to prevent GT tasks from being prioritized via breadth-first logic
    annotation_filter = ~Q(annotations__completed_by=user)
    if not project.show_ground_truth_first:
        annotation_filter &= ~Q(annotations__ground_truth=True)

    tasks = tasks.annotate(annotations_count=Count('annotations', filter=annotation_filter))
    max_annotations_count = tasks.aggregate(Max('annotations_count'))['annotations_count__max']
    if max_annotations_count == 0:
        # there is no any labeled tasks found
        return

    # find any task with maximal amount of created annotations
    not_solved_tasks_labeling_started = tasks.annotate(
        reach_max_annotations_count=Case(
            When(annotations_count=max_annotations_count, then=Value(True)),
            default=Value(False),
            output_field=BooleanField(),
        )
    )
    not_solved_tasks_labeling_with_max_annotations = not_solved_tasks_labeling_started.filter(
        reach_max_annotations_count=True
    )
    if not_solved_tasks_labeling_with_max_annotations.exists():
        # try to complete tasks that are already in progress
        return _get_random_unlocked(not_solved_tasks_labeling_with_max_annotations, user)


def _try_uncertainty_sampling(
    tasks: QuerySet[Task],
    project: Project,
    user_solved_tasks_array: List[int],
    user: User,
    prepared_tasks: QuerySet[Task],
) -> Union[Task, None]:
    task_with_current_predictions = tasks.filter(predictions__model_version=project.model_version)
    if task_with_current_predictions.exists():
        logger.debug('Use uncertainty sampling')
        # collect all clusters already solved by user, count number of solved task in them
        user_solved_clusters = (
            prepared_tasks.filter(pk__in=user_solved_tasks_array)
            .annotate(cluster=Max('predictions__cluster'))
            .values_list('cluster', flat=True)
        )
        user_solved_clusters = Counter(user_solved_clusters)
        # order each task by the count of how many tasks solved in it's cluster
        cluster_num_solved_map = [When(predictions__cluster=k, then=v) for k, v in user_solved_clusters.items()]

        # WARNING! this call doesn't work after consequent annotate
        num_tasks_with_current_predictions = task_with_current_predictions.count()
        if cluster_num_solved_map:
            task_with_current_predictions = task_with_current_predictions.annotate(
                cluster_num_solved=Case(*cluster_num_solved_map, default=0, output_field=DecimalField())
            )
            # next task is chosen from least solved cluster and with lowest prediction score
            possible_next_tasks = task_with_current_predictions.order_by('cluster_num_solved', 'predictions__score')
        else:
            possible_next_tasks = task_with_current_predictions.order_by('predictions__score')

        num_annotators = project.annotators().count()
        if num_annotators > 1 and num_tasks_with_current_predictions > 0:
            # try to randomize tasks to avoid concurrent labeling between several annotators
            next_task = _get_random_unlocked(
                possible_next_tasks, user, upper_limit=min(num_annotators + 1, num_tasks_with_current_predictions)
            )
        else:
            next_task = _get_first_unlocked(possible_next_tasks, user)
    else:
        # uncertainty sampling fallback: choose by random sampling
        logger.debug(
            f'Uncertainty sampling fallbacks to random sampling '
            f'(current project.model_version={str(project.model_version)})'
        )
        next_task = _get_random_unlocked(tasks, user)
    return next_task


def get_not_solved_tasks_qs(
    user: User,
    project: Project,
    prepared_tasks: QuerySet[Task],
    assigned_flag: Union[bool, None],
    queue_info: str,
    allow_gt_first: bool,
) -> Tuple[QuerySet[Task], List[int], str, bool]:
    user_solved_tasks_array = user.annotations.filter(project=project, task__isnull=False)
    user_solved_tasks_array = user_solved_tasks_array.distinct().values_list('task__pk', flat=True)
    not_solved_tasks = prepared_tasks.exclude(pk__in=user_solved_tasks_array)

    # annotation can't have postponed draft, so skip annotation__project filter
    postponed_drafts = user.drafts.filter(task__project=project, was_postponed=True)
    if postponed_drafts.exists():
        user_postponed_tasks = postponed_drafts.distinct().values_list('task__pk', flat=True)
        not_solved_tasks = not_solved_tasks.exclude(pk__in=user_postponed_tasks)

    prioritized_on_agreement = False
    # if annotator is assigned for tasks, he must solve it regardless of is_labeled=True
    if not assigned_flag:
        # low agreement strategy for auto-assigned annotators:
        # Include tasks that have been completed if their agreement is not at threshold if threshold setting is set
        lse_project = getattr(project, 'lse_project', None)
        if (
            lse_project
            and lse_project.agreement_threshold is not None
            and get_tasks_agreement_queryset
            and user.is_project_annotator(project)
        ):
            # Onboarding mode (GT-first) should keep GT tasks eligible regardless of is_labeled/agreement
            qs = get_tasks_agreement_queryset(not_solved_tasks)
            qs = qs.annotate(annotators=Count('annotations__completed_by', distinct=True))

            low_agreement_pred = Q(_agreement__lt=lse_project.agreement_threshold, is_labeled=True) | Q(
                is_labeled=False
            )
            capacity_pred = Q(annotators__lt=F('overlap') + (lse_project.max_additional_annotators_assignable or 0))

            if project.show_ground_truth_first:
                gt_subq = Annotation.objects.filter(task=OuterRef('pk'), ground_truth=True)
                qs = qs.annotate(has_ground_truths=Exists(gt_subq))
                # Keep all GT tasks + apply low-agreement+capacity to the rest. For sure, we can do:
                # - if user.solved_tasks_array.count < lse_project.annotator_evaluation_minimum_tasks
                # - else, apply low-agreement+capacity to the rest (maybe performance will be better)
                # but it's a question - what is better here. This version is simpler at least from the code perspective.
                not_solved_tasks = qs.filter(Q(has_ground_truths=True) | (low_agreement_pred & capacity_pred))
            else:
                not_solved_tasks = qs.filter(low_agreement_pred & capacity_pred)

            prioritized_on_agreement, not_solved_tasks = _prioritize_low_agreement_tasks(not_solved_tasks, lse_project)

        # otherwise, filtering out completed tasks is sufficient
        else:
            # ignore tasks that are already labeled when GT-first is NOT allowed
            if not allow_gt_first:
                # 2026030101:
                # Keep "pre-annotated only" tasks eligible for annotators who haven't submitted yet.
                # Otherwise `is_labeled=True` (set by pre-annotation) would block "annotate all tasks".
                pre_annotated_subquery = Annotation.objects.filter(
                    task=OuterRef('pk'),
                    was_cancelled=False,
                    completed_by__email__iendswith='@system.local',
                ).filter(
                    Q(completed_by__first_name='预标注员') | Q(completed_by__username='预标注员')
                )
                user_annotation_subquery = Annotation.objects.filter(
                    task=OuterRef('pk'),
                    was_cancelled=False,
                    completed_by=user,
                )
                not_solved_tasks = not_solved_tasks.annotate(
                    _has_pre_annotation=Exists(pre_annotated_subquery),
                    _has_user_annotation=Exists(user_annotation_subquery),
                ).filter(
                    Q(is_labeled=False) | Q(_has_pre_annotation=True, _has_user_annotation=False)
                )

    if not flag_set('fflag_fix_back_lsdv_4523_show_overlap_first_order_27022023_short'):
        # show tasks with overlap > 1 first (unless tasks are already prioritized on agreement)
        if project.show_overlap_first and not prioritized_on_agreement:
            # don't output anything - just filter tasks with overlap
            logger.debug(f'User={user} tries overlap first from prepared tasks')
            _, not_solved_tasks = _try_tasks_with_overlap(not_solved_tasks)
            queue_info += (' & ' if queue_info else '') + 'Show overlap first'

    return not_solved_tasks, user_solved_tasks_array, queue_info, prioritized_on_agreement


def _prioritize_low_agreement_tasks(tasks, lse_project):
    # if there are any tasks with agreement below the threshold which are labeled, prioritize them over the rest
    # and return all tasks to be considered for sampling in order by least agreement
    prioritized_low_agreement = tasks.filter(_agreement__lt=lse_project.agreement_threshold, is_labeled=True)

    if prioritized_low_agreement.exists():
        return True, tasks.order_by('-is_labeled', '_agreement')

    return False, tasks


def get_next_task_without_dm_queue(
    user: User,
    project: Project,
    not_solved_tasks: QuerySet,
    assigned_flag: Union[bool, None],
    prioritized_low_agreement: bool,
    allow_gt_first: bool,
) -> Tuple[Union[Task, None], bool, str]:
    next_task = None
    use_task_lock = True
    queue_info = ''

    # Manually assigned tasks
    if assigned_flag:
        logger.debug(f'User={user} try to get task from assigned')
        next_task = not_solved_tasks.first()
        use_task_lock = False
        queue_info += (' & ' if queue_info else '') + 'Manually assigned queue'

    # Task lock: if current user already has a locked task, return it (without setting the lock again)
    if not next_task:
        next_task = Task.get_locked_by(user, tasks=not_solved_tasks)
        if next_task:
            logger.debug(f'User={user} got already locked for them {next_task}')
            use_task_lock = False
            queue_info += (' & ' if queue_info else '') + 'Task lock'

    # Ground truth: use precomputed gating for GT-first
    if not next_task and allow_gt_first:
        logger.debug(f'User={user} tries ground truth from prepared tasks')
        next_task = _try_ground_truth(not_solved_tasks, project, user)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Ground truth queue'

    # Low agreement strategy: reassign this annotator to low agreement tasks
    if not next_task and prioritized_low_agreement:
        logger.debug(f'User={user} tries low agreement from prepared tasks')
        next_task = _get_first_unlocked(not_solved_tasks, user)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Low agreement queue'

    # Breadth first: label in-progress tasks first;
    if not next_task and project.maximum_annotations > 1:
        # if there are already labeled tasks, but task.overlap still < project.maximum_annotations, randomly sampling from them
        logger.debug(f'User={user} tries depth first from prepared tasks')
        next_task = _try_breadth_first(not_solved_tasks, user, project)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Breadth first queue'

    return next_task, use_task_lock, queue_info


def skipped_queue(next_task, prepared_tasks, project, user, assigned_flag, queue_info):
    if not next_task and project.skip_queue == project.SkipQueue.REQUEUE_FOR_ME:
        q = Q(project=project, task__isnull=False, was_cancelled=True, task__is_labeled=False)
        skipped_tasks = user.annotations.filter(q).order_by('updated_at').values_list('task__pk', flat=True)
        if skipped_tasks.exists():
            preserved_order = Case(*[When(pk=pk, then=pos) for pos, pk in enumerate(skipped_tasks)])
            skipped_tasks = prepared_tasks.filter(pk__in=skipped_tasks).order_by(preserved_order)

            # for assigned annotators locks don't make sense, moreover,
            # _get_first_unlocked breaks label stream for manual mode because
            # it evaluates locks based on auto-mode logic and returns None
            # when there are no more tasks to label in auto-mode
            if assigned_flag:
                next_task = fast_first(skipped_tasks)
            else:
                next_task = _get_first_unlocked(skipped_tasks, user)
            queue_info = 'Skipped queue'

    return next_task, queue_info


def postponed_queue(next_task, prepared_tasks, project, user, assigned_flag, queue_info):
    if not next_task:
        q = Q(task__project=project, task__isnull=False, was_postponed=True, task__is_labeled=False)
        postponed_tasks = user.drafts.filter(q).order_by('updated_at').values_list('task__pk', flat=True)
        if postponed_tasks.exists():
            preserved_order = Case(*[When(pk=pk, then=pos) for pos, pk in enumerate(postponed_tasks)])
            postponed_tasks = prepared_tasks.filter(pk__in=postponed_tasks).order_by(preserved_order)

            # for assigned annotators locks don't make sense, moreover,
            # _get_first_unlocked breaks label stream for manual mode because
            # it evaluates locks based on auto-mode logic and returns None
            # when there are no more tasks to label in auto-mode
            if assigned_flag:
                next_task = fast_first(postponed_tasks)
            else:
                next_task = _get_first_unlocked(postponed_tasks, user)
            if next_task is not None:
                next_task.allow_postpone = False
            queue_info = 'Postponed draft queue'

    return next_task, queue_info


def get_task_from_qs_with_sampling(
    not_solved_tasks: QuerySet[Task],
    user_solved_tasks_array: List[int],
    prepared_tasks: QuerySet,
    user: User,
    project: Project,
    queue_info: str,
) -> Tuple[Union[Task, None], str]:
    next_task = None
    if project.sampling == project.SEQUENCE:
        logger.debug(f'User={user} tries sequence sampling from prepared tasks')
        next_task = _get_first_unlocked(not_solved_tasks, user)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Sequence queue'

    elif project.sampling == project.UNCERTAINTY:
        logger.debug(f'User={user} tries uncertainty sampling from prepared tasks')
        next_task = _try_uncertainty_sampling(not_solved_tasks, project, user_solved_tasks_array, user, prepared_tasks)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Active learning or random queue'

    elif project.sampling == project.UNIFORM:
        logger.debug(f'User={user} tries random sampling from prepared tasks')
        next_task = _get_random_unlocked(not_solved_tasks, user)
        if next_task:
            queue_info += (' & ' if queue_info else '') + 'Uniform random queue'

    return next_task, queue_info


def get_next_task_quality_check(
    user: User,
    prepared_tasks: QuerySet[Task],
    project: Project,
) -> Tuple[Union[Task, None], str]:
    """质检模式：仅分发 质检中/复检中 且当前用户未质检过的子任务。
    支持排序模式（按ID升序/随机）和顺序质检约束（排除已质检过的质检员）。
    """
    queue_info = 'Quality check queue'
    prepared_count = prepared_tasks.count()
    logger.info(
        f'get_next_task_quality_check: user={user.id}, project={project.id}, '
        f'prepared_tasks(质检中/复检中 count)={prepared_count}'
    )
    if prepared_count == 0:
        from tasks.choices import TaskStatusChoices
        all_task_count = Task.objects.filter(project=project).count()
        status_distribution = {}
        for t in Task.objects.filter(project=project).values_list('task_status', flat=True):
            status_distribution[t] = status_distribution.get(t, 0) + 1
        logger.info(
            f'get_next_task_quality_check: no tasks in 质检中/复检中 for project={project.id}, '
            f'user={user.id}, all_tasks={all_task_count}, status_distribution={status_distribution}'
        )
        add_stream_history(None, user, project)
        return None, queue_info

    # 获取质检配置
    task_config = project.task_config or {}
    review_sort_mode = task_config.get('review_sort_mode', 'random')
    review_mode = task_config.get('review_mode', 'parallel')

    with conditional_atomic(predicate=db_is_not_sqlite):
        # 优先返回当前用户已锁定的任务，避免中断后无法继续当前质检任务
        next_task = Task.get_locked_by(user, tasks=prepared_tasks)
        if next_task:
            logger.info(f'User={user} got already locked QC task {next_task.id} (before sequential exclusion)')
            add_stream_history(next_task, user, project)
            return next_task, queue_info

        not_solved_tasks = prepared_tasks

        # 顺序质检模式：排除当前用户已质检过的子任务（待整任务审核的补充质检子任务除外）
        if review_mode == 'sequential':
            from projects.quality_check_policy import task_in_supplemental_qc_subtask_state

            excluded_task_ids = []
            for task in not_solved_tasks.only('id', 'quality_check_records', 'task_status'):
                if task_in_supplemental_qc_subtask_state(task):
                    continue
                records = task.quality_check_records or []
                for rec in records:
                    if rec.get('user_id') == user.id:
                        excluded_task_ids.append(task.id)
                        break
            if excluded_task_ids:
                not_solved_tasks = not_solved_tasks.exclude(id__in=excluded_task_ids)
            remaining_count = not_solved_tasks.count()
            logger.info(
                f'Sequential QC: user={user.id}, review_mode={review_mode}, '
                f'excluded_by_records={len(excluded_task_ids)}, '
                f'remaining_tasks={remaining_count}, '
                f'excluded_ids={excluded_task_ids[:20]}'
            )
            if remaining_count == 0:
                logger.info(
                    f'Sequential QC: no remaining tasks for user {user.id} after exclusion, '
                    f'all {prepared_count} tasks in 质检中/复检中 have been checked by this user'
                )

        # 再次尝试回捞（兼容 not_solved_tasks 与 prepared_tasks 不一致场景）
        next_task = Task.get_locked_by(user, tasks=not_solved_tasks)
        if next_task:
            logger.info(f'User={user} got already locked QC task {next_task.id}')
            add_stream_history(next_task, user, project)
            return next_task, queue_info

        # 根据排序模式取一条未被他人锁定的任务
        next_task = _get_sorted_qc_available(not_solved_tasks, user, sort_mode=review_sort_mode)
        if next_task:
            next_task.set_lock(user)
            logger.info(f'User={user} acquired QC lock for task={next_task.id} (sort={review_sort_mode})')
        else:
            remaining = not_solved_tasks.count()
            if review_mode == 'sequential' and remaining > 0:
                fallback_task = _get_sequential_qc_available_with_stale_lock_cleanup(
                    not_solved_tasks, user, sort_mode=review_sort_mode
                )
                if fallback_task:
                    fallback_task.set_lock(user)
                    logger.info(
                        f'get_next_task_quality_check: sequential fallback assigned task={fallback_task.id}, '
                        f'user={user.id}, sort={review_sort_mode}'
                    )
                    add_stream_history(fallback_task, user, project)
                    return fallback_task, queue_info
            logger.info(
                f'get_next_task_quality_check: _get_sorted_qc_available returned None, '
                f'user={user.id}, remaining_tasks={remaining}, sort={review_sort_mode} '
                f'(all remaining tasks may be locked by other users)'
            )

        add_stream_history(next_task, user, project)
        return next_task, queue_info


def _get_first_correction_available(task_query: QuerySet[Task], user: User) -> Union[Task, None]:
    """整改模式：按ID升序取一条未被其他用户锁定的任务。
    与 _get_first_unlocked 不同，仅检查 TaskLock，不检查 annotation 数量（因为整改任务已有标注）。
    """
    for task_id in task_query.order_by('id').values_list('id', flat=True)[: settings.RANDOM_NEXT_TASK_SAMPLE_SIZE]:
        if TaskLock.objects.filter(task_id=task_id, expire_at__gt=now()).exclude(user=user).exists():
            continue
        try:
            task = Task.objects.select_for_update(skip_locked=True).get(pk=task_id)
            if TaskLock.objects.filter(task=task, expire_at__gt=now()).exclude(user=user).exists():
                continue
            return task
        except Task.DoesNotExist:
            logger.debug('Task with id {} row locked'.format(task_id))
    return None


def get_next_task_correction(
    user: User,
    prepared_tasks: QuerySet[Task],
    project: Project,
) -> Tuple[Union[Task, None], str]:
    """整改模式：分发整改中的子任务给标注员。
    prepared_tasks 已在 api.py 中过滤为 task_status='整改中'。
    跳过已标注排除逻辑（因为整改任务本就有标注），仅基于 TaskLock 判断可用性。
    """
    queue_info = 'Correction queue'
    prepared_count = prepared_tasks.count()
    logger.info(
        f'get_next_task_correction: user={user.id}, project={project.id}, '
        f'prepared_tasks(整改中 count)={prepared_count}'
    )
    if prepared_count == 0:
        add_stream_history(None, user, project)
        return None, queue_info

    with conditional_atomic(predicate=db_is_not_sqlite):
        next_task = Task.get_locked_by(user, tasks=prepared_tasks)
        if next_task:
            logger.info(f'User={user} got already locked correction task {next_task.id}')
            add_stream_history(next_task, user, project)
            return next_task, queue_info

        next_task = _get_first_correction_available(prepared_tasks, user)
        if next_task:
            next_task.set_lock(user)
            logger.info(f'User={user} acquired correction lock for task={next_task.id}')

        add_stream_history(next_task, user, project)
        return next_task, queue_info


def get_next_task(
    user: User,
    prepared_tasks: QuerySet,
    project: Project,
    dm_queue: Union[bool, None],
    assigned_flag: Union[bool, None] = None,
    quality_check: bool = False,
    correction_mode: bool = False,
) -> Tuple[Union[Task, None], str]:
    logger.debug(f'get_next_task called. user: {user}, project: {project}, dm_queue: {dm_queue}, quality_check: {quality_check}, correction_mode: {correction_mode}')

    if quality_check:
        return get_next_task_quality_check(user, prepared_tasks, project)

    if correction_mode:
        return get_next_task_correction(user, prepared_tasks, project)

    with conditional_atomic(predicate=db_is_not_sqlite):
        next_task = None
        use_task_lock = True
        queue_info = ''

        # Ground truth: label GT first only during onboarding window for user (gated by min tasks and min score)
        allow_gt_first = should_attempt_ground_truth_first(user, project)

        not_solved_tasks, user_solved_tasks_array, queue_info, prioritized_low_agreement = get_not_solved_tasks_qs(
            user, project, prepared_tasks, assigned_flag, queue_info, allow_gt_first
        )

        if not dm_queue:
            next_task, use_task_lock, queue_info = get_next_task_without_dm_queue(
                user, project, not_solved_tasks, assigned_flag, prioritized_low_agreement, allow_gt_first
            )

        if flag_set('fflag_fix_back_lsdv_4523_show_overlap_first_order_27022023_short'):
            # show tasks with overlap > 1 first
            if not next_task and project.show_overlap_first:
                # don't output anything - just filter tasks with overlap
                logger.debug(f'User={user} tries overlap first from prepared tasks')
                _, tasks_with_overlap = _try_tasks_with_overlap(not_solved_tasks)
                queue_info += (' & ' if queue_info else '') + 'Show overlap first'
                next_task, queue_info = get_task_from_qs_with_sampling(
                    tasks_with_overlap, user_solved_tasks_array, prepared_tasks, user, project, queue_info
                )

        if not next_task:
            if dm_queue:
                queue_info += (' & ' if queue_info else '') + 'Data manager queue'
                logger.debug(f'User={user} tries sequence sampling from prepared tasks')
                next_task = not_solved_tasks.first()

            else:
                next_task, queue_info = get_task_from_qs_with_sampling(
                    not_solved_tasks, user_solved_tasks_array, prepared_tasks, user, project, queue_info
                )

        next_task, queue_info = postponed_queue(next_task, prepared_tasks, project, user, assigned_flag, queue_info)

        next_task, queue_info = skipped_queue(next_task, prepared_tasks, project, user, assigned_flag, queue_info)

        if next_task and use_task_lock:
            # set lock for the task with TTL 3x time more then current average lead time (or 1 hour by default)
            next_task.set_lock(user)

        logger.log(
            get_next_task_logging_level(user),
            f'get_next_task finished. next_task: {next_task}, queue_info: {queue_info}',
        )

        # debug for critical overlap issue
        if next_task and flag_set('fflag_fix_back_dev_4185_next_task_additional_logging_long', user):
            try:
                count = next_task.annotations.filter(was_cancelled=False).count()
                task_overlap_reached = count >= next_task.overlap
                global_overlap_reached = count >= project.maximum_annotations
                locks = next_task.locks.count() > project.maximum_annotations - next_task.annotations.count()
                if next_task.is_labeled or task_overlap_reached or global_overlap_reached or locks:
                    from tasks.serializers import TaskSimpleSerializer

                    local = dict(locals())
                    local.pop('prepared_tasks', None)
                    local.pop('user_solved_tasks_array', None)
                    local.pop('not_solved_tasks', None)

                    task = TaskSimpleSerializer(next_task).data
                    task.pop('data', None)
                    task.pop('predictions', None)
                    for i, a in enumerate(task['annotations']):
                        task['annotations'][i] = dict(task['annotations'][i])
                        task['annotations'][i].pop('result', None)

                    project = next_task.project
                    project_data = {
                        'maximum_annotations': project.maximum_annotations,
                        'skip_queue': project.skip_queue,
                        'sampling': project.sampling,
                        'show_ground_truth_first': project.show_ground_truth_first,
                        'show_overlap_first': project.show_overlap_first,
                        'overlap_cohort_percentage': project.overlap_cohort_percentage,
                        'project_id': project.id,
                        'title': project.title,
                    }
                    logger.info(
                        f'DEBUG INFO: get_next_task is_labeled/overlap: '
                        f'LOCALS ==> {local} :: PROJECT ==> {project_data} :: '
                        f'NEXT_TASK ==> {task}'
                    )
            except Exception as e:
                logger.error(f'get_next_task is_labeled/overlap try/except: {str(e)}')
                pass

        add_stream_history(next_task, user, project)
        return next_task, queue_info
