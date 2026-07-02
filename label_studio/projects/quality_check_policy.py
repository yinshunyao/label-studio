"""
标注任务 / 子任务 与质检操作的策略（审核阶段补充质检、分发过滤等）。
"""
from __future__ import annotations

from projects.choices import ProjectStatusChoices
from tasks.choices import TaskStatusChoices


def _norm(s) -> str:
    return (s or '').strip()


# 整任务处于审核流程相关状态时，允许对已提交审核的子任务做补充质检（除整改中外）
SUPPLEMENTAL_QC_PROJECT_STATUSES = frozenset(
    {
        str(ProjectStatusChoices.REVIEWING),
        str(ProjectStatusChoices.RECHECKING),
        str(ProjectStatusChoices.RECHECK),
    }
)


def project_allows_supplemental_qc(project) -> bool:
    ps = _norm(project.project_status)
    if ps in SUPPLEMENTAL_QC_PROJECT_STATUSES:
        return True
    u = ps.upper()
    return u in {'REVIEWING', 'RECHECKING', 'RECHECK'}


def qc_distribution_task_statuses(project) -> list:
    """质检模式 next_task / 列表分发：默认可分发的子任务状态。"""
    statuses = [TaskStatusChoices.QUALITY_CHECKING, TaskStatusChoices.RECHECK]
    if project_allows_supplemental_qc(project):
        statuses.extend([TaskStatusChoices.REVIEWING, TaskStatusChoices.RECHECKING])
    return statuses


def quality_inspector_can_operate_task(project, task) -> bool:
    """
    质检员是否可对子任务执行单条/批量质检 API（不含专家逻辑）。
    整改中：始终不可（标注员整改中）。
    质检中/复检中：始终可。
    审核中/复核中：仅当整任务处于补充质检窗口（审核中/复核中/复检中）时可。
    """
    ts = _norm(task.task_status)
    if ts == _norm(TaskStatusChoices.CORRECTION) or ts == '整改中':
        return False

    if ts in (
        _norm(TaskStatusChoices.QUALITY_CHECKING),
        _norm(TaskStatusChoices.RECHECK),
        '质检中',
        '复检中',
        'QUALITY_CHECKING',
        'RECHECK',
        'quality_checking',
        'recheck',
    ):
        return True

    if not project_allows_supplemental_qc(project):
        return False

    return ts in (
        _norm(TaskStatusChoices.REVIEWING),
        _norm(TaskStatusChoices.RECHECKING),
        '审核中',
        '复核中',
        'REVIEWING',
        'RECHECKING',
    )


def task_in_supplemental_qc_subtask_state(task) -> bool:
    """子任务已出质检池、待整任务审核，可走补充质检分支（顺序质检不再用 records 卡人）。"""
    ts = _norm(task.task_status)
    return ts in (
        _norm(TaskStatusChoices.REVIEWING),
        _norm(TaskStatusChoices.RECHECKING),
        '审核中',
        '复核中',
        'REVIEWING',
        'RECHECKING',
    )


_RECHECK_STATUS_ALIASES = frozenset(
    {
        str(TaskStatusChoices.RECHECK),
        '复检中',
        'RECHECK',
        'recheck',
    }
)


def qc_queue_bypass_sampling_ratio(project, task=None) -> bool:
    """审核打回后的复检轮次不受初次「抽样检查比例」封顶限制。

    整任务处于复检中时，队列入口（质检所有任务）应继续分发待复检子任务；
    单条「复检中」子任务亦同。
    """
    ps = _norm(project.project_status)
    if ps in _RECHECK_STATUS_ALIASES | {str(ProjectStatusChoices.RECHECK)}:
        return True
    if task is not None and _norm(task.task_status) in _RECHECK_STATUS_ALIASES:
        return True
    return False
