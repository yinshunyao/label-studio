"""质量分数（质检首次通过率）统计用 Q 条件，供质检报告、任务中心、数据管理等复用。"""
from django.db.models import Q

from tasks.choices import TaskStatusChoices, QUALITY_RESULT_SCORE_DENOMINATOR


def quality_score_denominator_q() -> Q:
    """首次通过率分母：已产生初次质检结论或仍处于「驳回后待整改/待复检」的子任务。

    - quality_result∈{2,3,8,9}：已落定接受类结局；排除仍处于「质检中」且可能尚未出结论的样本。
    - quality_result=1 且状态为整改中/复检中/审核中/复核中：初次质检已驳回，必须计入分母（分子为 0），
      与「仅计 2,3,8,9」时排除整改中导致的分母偏小问题一致。
    """
    st = TaskStatusChoices
    return (
        Q(quality_result__in=QUALITY_RESULT_SCORE_DENOMINATOR) & ~Q(task_status=st.QUALITY_CHECKING)
    ) | Q(
        quality_result=1,
        task_status__in=[
            st.CORRECTION,
            st.RECHECK,
            st.REVIEWING,
            st.RECHECKING,
        ],
    )


def quality_score_first_pass_q() -> Q:
    """首次通过率分子：仅 quality_result=9，且排除仍处于质检中的未完成态。"""
    st = TaskStatusChoices
    return Q(quality_result=9) & ~Q(task_status=st.QUALITY_CHECKING)


def quality_report_accepted_q() -> Q:
    """质检报告「接受」子任务数：与分母中 quality_result∈{2,3,8,9} 且非质检中的子集一致。

    不依赖 task_status 是否为审核中/已完成；任务结束后子任务为「已完成」时仍会计入。"""
    st = TaskStatusChoices
    return Q(quality_result__in=QUALITY_RESULT_SCORE_DENOMINATOR) & ~Q(task_status=st.QUALITY_CHECKING)


def quality_report_rejected_q() -> Q:
    """质检报告「驳回」子任务数：与分母中初次驳回且仍处于整改/复检/审核/复核的子集一致。"""
    st = TaskStatusChoices
    return Q(
        quality_result=1,
        task_status__in=[
            st.CORRECTION,
            st.RECHECK,
            st.REVIEWING,
            st.RECHECKING,
        ],
    )
