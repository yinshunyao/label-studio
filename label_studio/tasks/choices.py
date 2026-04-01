from django.db import models
from django.utils.translation import gettext_lazy as _


class ActionType(models.TextChoices):
    CREATED_FROM_PREDICTION = 'prediction', _('Created from prediction')
    PROPAGATED_ANNOTATION = 'propagated_annotation', _('Created from another annotation')
    IMPORTED = 'imported', _('Imported')
    SUBMITTED = 'submitted', _('Submitted')
    UPDATED = 'updated', _('Updated')
    SKIPPED = 'skipped', _('Skipped')
    ACCEPTED = 'accepted', _('Accepted')
    REJECTED = 'rejected', _('Rejected')
    FIXED_AND_ACCEPTED = 'fixed_and_accepted', _('Fixed and accepted')
    DELETED_REVIEW = 'deleted_review', _('Deleted review')


class PreAnnotateStatusChoices(models.TextChoices):
    """
    子任务预标注状态选择
    用于记录每个子任务的预标注处理状态
    """
    PENDING = 'pending', _('待处理')
    PROCESSING = 'processing', _('处理中')
    SUCCESS = 'success', _('成功')
    FAILED = 'failed', _('失败')
    SKIPPED = 'skipped', _('跳过')


class TaskStatusChoices(models.TextChoices):
    """
    子任务状态选择
    子任务状态包括：标注中、一致性计算、整改中、质检中、复检中、审核中、复核中、已完成
    注意：子任务没有"草稿"状态，因为子任务是在标注任务启动时创建的
    状态值直接使用中文，避免中英文转换映射的问题
    
    注意：Django TextChoices 不允许重复值，所以移除了 IN_PROGRESS 别名
    如果需要兼容旧的 IN_PROGRESS 值，请在序列化器或业务逻辑中进行映射
    """
    # 初始状态：标注中（子任务创建时的默认状态）
    ANNOTATING = '标注中', _('标注中')
    
    # 一致性计算状态：多人标注且启用一致性计算时，所有标注员完成后进入此状态
    CONSISTENCY_CALCULATING = '一致性计算', _('一致性计算')
    
    # 工作状态
    CORRECTION = '整改中', _('整改中')
    QUALITY_CHECKING = '质检中', _('质检中')
    RECHECK = '复检中', _('复检中')
    REVIEWING = '审核中', _('审核中')
    RECHECKING = '复核中', _('复核中')
    
    # 终端状态
    COMPLETED = '已完成', _('已完成')


# 质量分数分母中「已落定结论」部分：quality_result 为 2/3/8/9（不含 0/1）。
# 完整分母另含 quality_result=1 且处于整改中/复检中/审核中/复核中（见 tasks.quality_stats.quality_score_denominator_q）。
QUALITY_RESULT_SCORE_DENOMINATOR = (2, 3, 8, 9)
