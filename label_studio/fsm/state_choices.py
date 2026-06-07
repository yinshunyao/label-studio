"""
FSM state choices registry system.

This module provides the infrastructure for registering and managing
state choices for different entity types in the FSM framework.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _
from fsm.registry import register_state_choices

"""
Core state choice enums for Label Studio entities.
These enums define the essential states for core Label Studio entities.
"""


@register_state_choices('task')
class TaskStateChoices(models.TextChoices):
    """
    Core task states for basic Label Studio workflow.
    Simplified states covering the essential task lifecycle:
    - Creation and assignment
    - Annotation work
    - Completion
    """

    # Initial State
    CREATED = 'CREATED', _('Created')

    # Work States
    IN_PROGRESS = 'IN_PROGRESS', _('In Progress')

    # Terminal State
    COMPLETED = 'COMPLETED', _('Completed')


@register_state_choices('annotation')
class AnnotationStateChoices(models.TextChoices):
    """
    Core annotation states for basic Label Studio workflow.
    Simplified states covering the essential annotation lifecycle:
    - Submission
    - Completion
    """

    # Working States
    SUBMITTED = 'SUBMITTED', _('Submitted')

    # Terminal State
    COMPLETED = 'COMPLETED', _('Completed')


@register_state_choices('project')
class ProjectStateChoices(models.TextChoices):
    """
    Core project states for Label Studio workflow.
    Extended states covering the complete project lifecycle:
    - Setup and configuration
    - Active work (annotation, correction, quality check, review)
    - Completion
    """

    # Setup States
    CREATED = 'CREATED', _('Created')  # 草稿
    STARTING = 'STARTING', _('Starting')  # 启动中

    # Pre-annotation State
    PRE_ANNOTATING = 'PRE_ANNOTATING', _('Pre-Annotating')  # 预标注

    # Work States
    IN_PROGRESS = 'IN_PROGRESS', _('In Progress')  # 标注中
    ANNOTATING = 'ANNOTATING', _('Annotating')  # 标注中（别名）
    CONSISTENCY_CALCULATING = 'CONSISTENCY_CALCULATING', _('Consistency Calculating')  # 一致性计算
    CORRECTION = 'CORRECTION', _('Correction')  # 整改中
    QUALITY_CHECKING = 'QUALITY_CHECKING', _('Quality Checking')  # 质检中
    RECHECK = 'RECHECK', _('Recheck')  # 复检中
    REVIEWING = 'REVIEWING', _('Reviewing')  # 审核中
    RECHECKING = 'RECHECKING', _('Rechecking')  # 复核中

    # Terminal State
    COMPLETED = 'COMPLETED', _('Completed')  # 已完成
