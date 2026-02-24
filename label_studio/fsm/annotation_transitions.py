"""
FSM Transitions for Annotation model.

This module defines declarative transitions for the Annotation entity.
Annotation transitions can update related task states via post_transition_hooks.
"""

from typing import Any, Dict, Optional

from fsm.registry import register_state_transition
from fsm.state_choices import AnnotationStateChoices
from fsm.transitions import ModelChangeTransition, StateModelType, TransitionContext


@register_state_transition('annotation', 'annotation_submitted', triggers_on_create=True, triggers_on_update=False)
class AnnotationSubmittedTransition(ModelChangeTransition):
    """
    Transition when an annotation is submitted.

    This is the default transition for newly created annotations.

    Trigger: Automatically on creation only (triggers_on_create=True, triggers_on_update=False)
    """

    def get_target_state(self, context: Optional[TransitionContext] = None) -> str:
        return AnnotationStateChoices.SUBMITTED

    def get_reason(self, context: TransitionContext) -> str:
        """Return detailed reason for annotation submission."""
        return 'Annotation submitted for review'

    def transition(self, context: TransitionContext) -> Dict[str, Any]:
        """Execute annotation submission transition."""
        annotation = context.entity

        return {
            'reason': 'Annotation submitted for review',
            'task_id': annotation.task_id,
            'project_id': annotation.project_id,
            'completed_by_id': annotation.completed_by_id,
            'lead_time': annotation.lead_time,
        }

    def post_transition_hook(self, context: TransitionContext, state_record: StateModelType) -> None:
        """
        Post-transition hook for annotation submission.

        Updates task state to COMPLETED when annotation is submitted.
        Updates task_status based on current status:
        - If task_status is "标注中" (ANNOTATING), change to "质检中" (QUALITY_CHECKING)
        Then updates project state based on task completion status.
        Handles "cold start" scenarios where task may not have state record yet.
        """
        import logging
        from fsm.project_transitions import update_project_state_after_task_change
        from fsm.state_choices import TaskStateChoices
        from fsm.state_manager import StateManager
        from fsm.utils import get_or_initialize_state
        from tasks.choices import TaskStatusChoices

        logger = logging.getLogger(__name__)
        annotation = context.entity
        task = annotation.task
        project = annotation.project

        # Update task_status based on current status
        current_task_status = str(task.task_status).strip()
        annotating_status_value = '标注中'
        quality_checking_status_value = '质检中'
        consistency_calculating_status_value = '一致性计算'
        logger.info(
            f"AnnotationSubmittedTransition: Checking task_status update for task {task.id}, "
            f"current_status='{current_task_status}'"
        )
        
        if current_task_status == annotating_status_value or current_task_status == '标注中':
            # 检查是否多人标注（overlap > 1）
            overlap = task.overlap or 1
            if overlap > 1:
                # 多人标注：更新 annotation_status，检查是否所有标注员都已完成
                annotation_status = task.annotation_status or {}
                user_id = str(annotation.completed_by_id)
                annotation_status[user_id] = {
                    'status': 'completed',
                    'annotation_id': annotation.id,
                    'submitted_at': annotation.created_at.isoformat() if annotation.created_at else None,
                }
                task.annotation_status = annotation_status
                
                completed_count = sum(
                    1 for v in annotation_status.values()
                    if isinstance(v, dict) and v.get('status') == 'completed'
                )
                
                if completed_count >= overlap:
                    # 所有标注员完成：检查是否启用一致性计算
                    task_config = project.task_config or {}
                    calculate_consistency = task_config.get('calculate_consistency', False)
                    
                    if calculate_consistency:
                        task.task_status = consistency_calculating_status_value
                        logger.info(
                            f"AnnotationSubmittedTransition: Task {task.id} all {completed_count}/{overlap} "
                            f"annotators completed, consistency enabled -> '{consistency_calculating_status_value}'"
                        )
                    else:
                        task.task_status = quality_checking_status_value
                        logger.info(
                            f"AnnotationSubmittedTransition: Task {task.id} all {completed_count}/{overlap} "
                            f"annotators completed -> '{quality_checking_status_value}'"
                        )
                    task.save(update_fields=['task_status', 'annotation_status'], skip_fsm=True)
                else:
                    # 未全部完成，保持标注中
                    task.save(update_fields=['annotation_status'], skip_fsm=True)
                    logger.info(
                        f"AnnotationSubmittedTransition: Task {task.id} {completed_count}/{overlap} "
                        f"annotators completed, staying in '{annotating_status_value}'"
                    )
            else:
                # 单人标注：直接切换到质检中
                logger.info(
                    f"AnnotationSubmittedTransition: Updating task {task.id} status from '{current_task_status}' "
                    f"to '{quality_checking_status_value}'"
                )
                task.task_status = quality_checking_status_value
                task.save(update_fields=['task_status'], skip_fsm=True)
                logger.info(f"AnnotationSubmittedTransition: Task {task.id} status successfully updated to '{task.task_status}'")
        else:
            logger.info(
                f"AnnotationSubmittedTransition: Task {task.id} status is '{current_task_status}', "
                f"not '{annotating_status_value}', skipping status update"
            )

        # Get current task state (initialize if needed)
        current_task_state = StateManager.get_current_state_value(task)

        if current_task_state is None:
            # Task has no state record - initialize it
            # Since annotation was just submitted, task should be COMPLETED
            current_task_state = get_or_initialize_state(
                task, user=context.current_user, inferred_state=TaskStateChoices.COMPLETED
            )

        # Transition task to COMPLETED if not already
        if current_task_state != TaskStateChoices.COMPLETED:
            StateManager.execute_transition(entity=task, transition_name='task_completed', user=context.current_user)

        # Update project state based on task changes
        update_project_state_after_task_change(project, user=context.current_user)


@register_state_transition(
    'annotation', 'annotation_updated', triggers_on_create=False, triggers_on_update=True, force_state_record=True
)
class AnnotationUpdatedTransition(ModelChangeTransition):
    """
    Transition when an annotation is updated.

    Updates keep the annotation in SUBMITTED state but create audit trail records.

    Trigger: On update (triggers_on_create=False, triggers_on_update=True, force_state_record=True)
    """

    def get_target_state(self, context: Optional[TransitionContext] = None) -> str:
        return AnnotationStateChoices.SUBMITTED

    def get_reason(self, context: TransitionContext) -> str:
        """Return detailed reason for annotation update."""
        return 'Annotation updated'

    def transition(self, context: TransitionContext) -> Dict[str, Any]:
        """Execute annotation update transition."""
        annotation = context.entity

        return {
            'reason': 'Annotation updated',
            'task_id': annotation.task_id,
            'project_id': annotation.project_id,
            'updated_by_id': getattr(annotation, 'updated_by_id', None),
            'changed_fields': list(self.changed_fields.keys()) if self.changed_fields else [],
        }

    def post_transition_hook(self, context: TransitionContext, state_record: StateModelType) -> None:
        """
        Post-transition hook for annotation updates.
        
        Updates task_status based on current status:
        - "质检中" 和 "复检中" 状态的任务可以 "更新" 标注结果，任务状态不变
        - "整改中" 状态的任务可以 "更新" 标注结果，任务状态变更为 "复检中"
        """
        import logging
        from tasks.choices import TaskStatusChoices
        from tasks.models import Task

        logger = logging.getLogger(__name__)
        annotation = context.entity
        
        # 从数据库重新获取 task 对象，确保获取最新的状态
        try:
            task = Task.objects.get(pk=annotation.task_id)
        except Task.DoesNotExist:
            logger.error(f"Task {annotation.task_id} not found for annotation {annotation.id}")
            return

        # Update task_status based on current status
        current_task_status = str(task.task_status).strip()
        # Django TextChoices store values as strings in the database
        correction_status_value = '整改中'
        recheck_status_value = '复检中'
        
        logger.info(
            f"AnnotationUpdatedTransition: annotation_id={annotation.id}, "
            f"task_id={task.id}, current_task_status='{current_task_status}', "
            f"correction_status_value='{correction_status_value}'"
        )
        
        # 使用字符串比较，确保能正确匹配
        if current_task_status == correction_status_value or current_task_status == '整改中':
            # "整改中" 状态的任务可以 "更新" 标注结果，任务状态变更为 "复检中"
            logger.info(
                f"AnnotationUpdatedTransition: Updating task {task.id} status from '{current_task_status}' to '{recheck_status_value}'"
            )
            task.task_status = recheck_status_value
            # 使用 skip_fsm=True 避免触发 task 的 FSM transition，因为我们只是在更新 task_status
            task.save(update_fields=['task_status'], skip_fsm=True)
            logger.info(f"AnnotationUpdatedTransition: Task {task.id} status successfully updated to '{task.task_status}'")
        else:
            logger.info(
                f"AnnotationUpdatedTransition: Task {task.id} status is '{current_task_status}', "
                f"not '{correction_status_value}', skipping status update"
            )
        # "质检中" 和 "复检中" 状态的任务可以 "更新" 标注结果，任务状态不变
        # 不需要额外处理
