from django.db import models
from django.utils.translation import gettext_lazy as _


class ProjectStatusChoices(models.TextChoices):
    """
    标注任务状态选择
    标注任务状态包括：草稿、启动中、预标注、标注中、整改中、质检中、复检中、审核中、复核中、已完成
    状态值直接使用中文，避免中英文转换映射的问题
    
    注意：Django TextChoices 不允许重复值，所以移除了 DRAFT 和 IN_PROGRESS 别名
    如果需要兼容旧的 DRAFT 或 IN_PROGRESS 值，请在序列化器或业务逻辑中进行映射
    """
    # 初始状态：草稿
    CREATED = '草稿', _('草稿')
    
    # 启动状态
    STARTING = '启动中', _('启动中')
    
    # 预标注状态：标注任务开启了预标注，子任务文件创建完成后进入该状态
    PRE_ANNOTATING = '预标注', _('预标注')
    
    # 工作状态
    ANNOTATING = '标注中', _('标注中')
    CONSISTENCY_CALCULATING = '一致性计算', _('一致性计算')
    CORRECTION = '整改中', _('整改中')
    QUALITY_CHECKING = '质检中', _('质检中')
    RECHECK = '复检中', _('复检中')
    REVIEWING = '审核中', _('审核中')
    RECHECKING = '复核中', _('复核中')
    
    # 终端状态
    COMPLETED = '已完成', _('已完成')
