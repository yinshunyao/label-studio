"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import os
import uuid

from django.db import models
from django.utils.translation import gettext_lazy as _
from django.utils import timezone


def dataset_offline_zip_upload_path(instance, filename):
    ext = os.path.splitext(filename or '')[1] or '.zip'
    return f'datasets/offline/{uuid.uuid4().hex}{ext}'


def generate_dataset_export_secret_key():
    return uuid.uuid4().hex


class Dataset(models.Model):
    """Dataset Model - stores dataset definitions"""

    class DataGroup(models.TextChoices):
        BIM = 'bim', _('BIM类数据集')
        CONSTRUCTION_SAFETY = 'construction_safety', _('施工安全类')
        GENERAL = 'general', _('通用类')

    class SourceType(models.TextChoices):
        ANNOTATION_TASK = 'annotation_task', _('从标注任务')
        OFFLINE_DATASET = 'offline_dataset', _('导入离线数据集')
        DATA_PLATFORM = 'data_platform', _('数据治理平台')

    class GenerateStatus(models.TextChoices):
        DRAFT = 'draft', _('草稿')
        IMPORTING = 'importing', _('导入中')
        PUBLISHED = 'published', _('已发布')
        EXCEPTION = 'exception', _('异常')

    # Basic Information
    name = models.CharField(_('数据集名称'), max_length=255, help_text='数据集名称')
    quality_score = models.IntegerField(_('质量评分'), default=0, help_text='质量评分（0-100）')
    export_secret_key = models.CharField(
        _('导出密钥'),
        max_length=64,
        default=generate_dataset_export_secret_key,
        db_index=True,
        help_text='数据集导出鉴权密钥（用于 export-dataset 链接校验）',
    )

    # High-quality dataset source metadata
    source_type = models.CharField(
        _('导入方式'),
        max_length=50,
        choices=SourceType.choices,
        default=SourceType.ANNOTATION_TASK,
        help_text='数据集导入方式',
    )
    protocol_type = models.CharField(
        _('协议'),
        max_length=50,
        default='label_studio',
        help_text='数据集来源协议/平台类型',
    )
    source_project = models.ForeignKey(
        'projects.Project',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='imported_datasets',
        help_text='来源标注任务（Project）',
    )
    business_scenario_ids = models.JSONField(
        _('业务场景ID列表'),
        default=list,
        blank=True,
        help_text='关联业务场景ID列表',
    )
    accuracy_score = models.FloatField(
        _('准确率'),
        null=True,
        blank=True,
        help_text='准确率（百分比）',
    )
    status = models.CharField(
        _('生成状态'),
        max_length=20,
        choices=GenerateStatus.choices,
        default=GenerateStatus.PUBLISHED,
        help_text='数据集生成状态',
    )
    offline_format = models.CharField(
        _('离线导入格式'),
        max_length=64,
        null=True,
        blank=True,
        help_text='离线压缩包导入所选格式',
    )
    offline_zip = models.FileField(
        _('离线压缩包'),
        upload_to=dataset_offline_zip_upload_path,
        null=True,
        blank=True,
        help_text='离线导入压缩包文件',
    )
    import_error = models.TextField(
        _('导入异常信息'),
        null=True,
        blank=True,
        help_text='导入失败的错误信息',
    )

    # Foreign Keys
    data_source = models.ForeignKey(
        'data_sources.DataSource',
        on_delete=models.SET_NULL,
        null=True,
        related_name='datasets',
        help_text='关联的数据源'
    )
    data_standard = models.ForeignKey(
        'data_standards.DataStandard',
        on_delete=models.SET_NULL,
        null=True,
        related_name='datasets',
        help_text='关联的数据标准'
    )
    
    # Derived from data_source
    group = models.CharField(_('关联分组'), max_length=50, choices=DataGroup.choices, default=DataGroup.GENERAL, help_text='关联分组（从数据源继承）')
    
    # Data Statistics
    data_count = models.IntegerField(_('数据量'), default=0, help_text='数据集包含的数据条数')
    
    # Selected Data Items
    selected_data_items = models.JSONField(_('选中的数据条目'), default=list, blank=True, help_text='从数据源中选择的数据条目（相对路径等信息）')

    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_datasets',
        help_text='创建人'
    )
    is_deleted = models.BooleanField(_('是否删除'), default=False, help_text='逻辑删除标记')
    deleted_at = models.DateTimeField(_('删除时间'), null=True, blank=True, help_text='逻辑删除时间')
    deleted_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='deleted_datasets',
        help_text='删除人',
    )

    class Meta:
        db_table = 'datasets'
        verbose_name = _('数据集')
        verbose_name_plural = _('数据集')
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.name} (质量: {self.quality_score}分)'

    def save(self, *args, **kwargs):
        # 如果关联了数据源，从数据源继承分组
        if self.data_source and self.data_source.group:
            self.group = self.data_source.group
        super().save(*args, **kwargs)

    def soft_delete(self, user=None):
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.deleted_by = user if user and getattr(user, 'id', None) else None
        self.save(update_fields=['is_deleted', 'deleted_at', 'deleted_by', 'updated_at'])

    def has_permission(self, user):
        """Check if user has permission to access this dataset"""
        from organizations.models import OrganizationMember
        from users.role_utils import is_project_admin

        if is_project_admin(user):
            return self.created_by_id == getattr(user, 'id', None)

        # If user is the creator, allow access
        if self.created_by and self.created_by.id == user.id:
            return True

        # If user is a member of the active organization, allow access
        # (Datasets are typically organization-level resources)
        if user.active_organization:
            return OrganizationMember.objects.filter(
                user=user,
                organization=user.active_organization,
                deleted_at__isnull=True
            ).exists()

        return False


class DatasetFile(models.Model):
    """Dataset File Model - stores file information for datasets"""
    
    dataset = models.ForeignKey(
        Dataset,
        on_delete=models.CASCADE,
        related_name='files',
        help_text='所属数据集'
    )
    file_type = models.CharField(_('文件类型'), max_length=50, help_text='文件类型（扩展名）')
    relative_path = models.CharField(_('相对路径'), max_length=1000, help_text='文件相对路径，格式：local-storage://data-sources/{data_source_id}/{relative_path}')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    
    class Meta:
        db_table = 'dataset_files'
        verbose_name = _('数据集文件')
        verbose_name_plural = _('数据集文件')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['dataset', 'file_type']),
            models.Index(fields=['dataset', 'relative_path']),
        ]
        unique_together = [['dataset', 'relative_path']]
    
    def __str__(self):
        return f'{self.dataset.name} - {self.relative_path}'


class DatasetTask(models.Model):
    """Dataset-Task relationship - many-to-many relationship between datasets and tasks"""
    
    dataset = models.ForeignKey(
        Dataset,
        on_delete=models.CASCADE,
        related_name='dataset_tasks',
        help_text='关联的数据集'
    )
    task_id = models.IntegerField(_('任务ID'), help_text='关联的任务ID')
    task_name = models.CharField(_('任务名称'), max_length=255, blank=True, null=True, help_text='任务名称（冗余字段，便于查询）')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    
    class Meta:
        db_table = 'dataset_tasks'
        verbose_name = _('数据集任务关联')
        verbose_name_plural = _('数据集任务关联')
        unique_together = [['dataset', 'task_id']]
        ordering = ['-created_at']
    
    def __str__(self):
        return f'{self.dataset.name} - Task #{self.task_id}'

