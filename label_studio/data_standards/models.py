"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.db import models
from django.utils.translation import gettext_lazy as _
from django.utils import timezone


class DataStandard(models.Model):
    """Data Standard Model - stores data standard definitions"""
    
    class Category(models.TextChoices):
        BUSINESS = 'business', _('业务类')
        TECHNICAL = 'technical', _('技术类')
    
    class Status(models.TextChoices):
        DRAFT = 'draft', _('草案')
        ACTIVE = 'active', _('已生效')
        DEPRECATED = 'deprecated', _('已废止')
    
    # Basic Information
    name = models.CharField(_('标准名称'), max_length=255, help_text='数据标准名称')
    category = models.CharField(_('分类'), max_length=50, choices=Category.choices, default=Category.BUSINESS, help_text='数据标准分类')
    version = models.CharField(_('版本'), max_length=50, help_text='数据标准版本')
    status = models.CharField(_('状态'), max_length=20, choices=Status.choices, default=Status.DRAFT, help_text='数据标准状态')
    description = models.TextField(_('描述'), blank=True, null=True, help_text='数据标准描述')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_data_standards',
        help_text='创建人'
    )
    
    class Meta:
        db_table = 'data_standards'
        verbose_name = _('数据标准')
        verbose_name_plural = _('数据标准')
        ordering = ['-created_at']
        unique_together = [['name', 'version']]
    
    def __str__(self):
        return f'{self.name} (v{self.version})'
    
    def has_permission(self, user):
        """Check if user has permission to access this data standard"""
        from organizations.models import OrganizationMember
        
        # If user is the creator, allow access
        if self.created_by and self.created_by.id == user.id:
            return True
        
        # If user is a member of the active organization, allow access
        # (Data standards are typically organization-level resources)
        if user.active_organization:
            return OrganizationMember.objects.filter(
                user=user,
                organization=user.active_organization,
                deleted_at__isnull=True
            ).exists()
        
        return False


class StandardSeries(models.Model):
    """Standard Series Model - stores series definitions within a data standard"""
    
    class SeriesType(models.TextChoices):
        STANDARD = 'standard', _('标准类型')
    
    class DataType(models.TextChoices):
        STRING = 'string', _('字符串')
        INTEGER = 'integer', _('整数')
        FLOAT = 'float', _('浮点数')
        DATE = 'date', _('日期')
        BOOLEAN = 'boolean', _('布尔')
        ENUM = 'enum', _('枚举')
        JSON = 'json', _('JSON')
    
    # Foreign Key
    data_standard = models.ForeignKey(
        DataStandard,
        on_delete=models.CASCADE,
        related_name='series',
        help_text='所属数据标准'
    )
    
    # Basic Information
    english_name = models.CharField(_('英文名称'), max_length=255, help_text='标准系列英文名称')
    chinese_name = models.CharField(_('中文名称'), max_length=255, help_text='标准系列中文名称')
    series_type = models.CharField(_('系列类型'), max_length=50, choices=SeriesType.choices, default=SeriesType.STANDARD, help_text='系列类型')
    data_type = models.CharField(_('数据类型'), max_length=50, choices=DataType.choices, default=DataType.STRING, help_text='数据类型')
    length = models.IntegerField(_('长度'), null=True, blank=True, help_text='数据长度')
    precision = models.IntegerField(_('精度'), null=True, blank=True, help_text='数据精度（小数位数）')
    allow_null = models.BooleanField(_('允许为空'), default=False, help_text='是否允许为空')
    description = models.TextField(_('描述'), blank=True, null=True, help_text='标准系列描述')
    enum_values = models.TextField(_('枚举值'), blank=True, null=True, help_text='枚举值列表（每行一个）')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_standard_series',
        help_text='创建人'
    )
    
    class Meta:
        db_table = 'standard_series'
        verbose_name = _('标准系列')
        verbose_name_plural = _('标准系列')
        ordering = ['-created_at']
    
    def __str__(self):
        return f'{self.chinese_name} ({self.english_name})'
    
    def has_permission(self, user):
        """Check if user has permission to access this standard series"""
        # 通过关联的数据标准检查权限
        if self.data_standard:
            return self.data_standard.has_permission(user)
        return False


class StandardItem(models.Model):
    """Standard Item Model - stores item definitions within a standard series"""
    
    # Foreign Key
    series = models.ForeignKey(
        StandardSeries,
        on_delete=models.CASCADE,
        related_name='items',
        help_text='所属标准系列'
    )
    
    # Basic Information
    name = models.CharField(_('标准名称'), max_length=255, help_text='标准条目名称')
    code = models.CharField(_('标准编码'), max_length=100, blank=True, null=True, help_text='标准条目编码')
    description = models.TextField(_('标准描述'), blank=True, null=True, help_text='标准条目描述')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_standard_items',
        help_text='创建人'
    )
    
    class Meta:
        db_table = 'standard_items'
        verbose_name = _('标准条目')
        verbose_name_plural = _('标准条目')
        ordering = ['-created_at']
    
    def __str__(self):
        return f'{self.name} ({self.code or "无编码"})'
    
    def has_permission(self, user):
        """Check if user has permission to access this standard item"""
        # 通过关联的标准系列和数据标准检查权限
        if self.series and self.series.data_standard:
            return self.series.data_standard.has_permission(user)
        return False

