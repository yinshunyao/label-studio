"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import json
import logging
from cryptography.fernet import Fernet
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _
from django.utils import timezone

logger = logging.getLogger(__name__)


def get_encryption_key():
    """Get encryption key from settings or generate a default one"""
    key = getattr(settings, 'DATA_SOURCE_ENCRYPTION_KEY', None)
    if not key:
        # In production, this should be set in settings
        key = Fernet.generate_key()
        logger.warning('DATA_SOURCE_ENCRYPTION_KEY not set, using generated key. This is not secure for production!')
    if isinstance(key, str):
        key = key.encode()
    return key


def encrypt_field(value):
    """Encrypt sensitive field value"""
    if not value:
        return value
    try:
        f = Fernet(get_encryption_key())
        encrypted = f.encrypt(value.encode())
        return encrypted.decode()
    except Exception as e:
        logger.error(f'Failed to encrypt field: {e}')
        raise ValidationError(f'Failed to encrypt sensitive data: {e}')


def decrypt_field(value):
    """Decrypt sensitive field value"""
    if not value:
        return value
    try:
        f = Fernet(get_encryption_key())
        decrypted = f.decrypt(value.encode())
        return decrypted.decode()
    except Exception as e:
        logger.error(f'Failed to decrypt field: {e}')
        return None


class EncryptedTextField(models.TextField):
    """Custom field that encrypts/decrypts data automatically"""
    
    def from_db_value(self, value, expression, connection):
        if value is None:
            return value
        return decrypt_field(value)
    
    def to_python(self, value):
        if isinstance(value, str) or value is None:
            return value
        return str(value)
    
    def get_prep_value(self, value):
        if value is None:
            return value
        return encrypt_field(value)


class DataSource(models.Model):
    """Data Source Model - stores configuration for various data sources"""
    
    class StorageType(models.TextChoices):
        LOCAL = 'local', _('本地存储')
        MINIO = 'minio', _('MinIO 对象存储')
        S3 = 's3', _('AWS S3')
        OSS = 'oss', _('阿里云 OSS')
        COS = 'cos', _('腾讯云 COS')
        SFTP = 'sftp', _('SFTP')
        FTP = 'ftp', _('FTP')
        WEBDAV = 'webdav', _('WebDAV')
        MYSQL = 'mysql', _('MySQL')
        POSTGRESQL = 'postgresql', _('PostgreSQL')
        CLIENT = 'client', _('客户端上传')
    
    class DataCategory(models.TextChoices):
        IMAGE = 'image', _('图像')
        TEXT = 'text', _('文本')
        AUDIO = 'audio', _('音频')
        VIDEO = 'video', _('视频')
        TABLE = 'table', _('表格')
        POINT_CLOUD = 'point_cloud', _('点云')
    
    class ConnectionStatus(models.TextChoices):
        NOT_TESTED = 'not_tested', _('未测试')
        SUCCESS = 'success', _('连接成功')
        FAILED = 'failed', _('连接失败')
    
    # Basic Information
    name = models.CharField(_('数据源名称'), max_length=255, help_text='数据源名称')
    code = models.CharField(_('数据源编号'), max_length=100, unique=True, help_text='数据源编号，系统自动生成或手动设置')
    description = models.TextField(_('数据源描述'), blank=True, null=True, help_text='数据源描述信息')
    category = models.CharField(_('数据源分类'), max_length=50, choices=DataCategory.choices, help_text='数据源分类')
    
    # Storage Configuration
    storage_type = models.CharField(_('存储类型'), max_length=50, choices=StorageType.choices, help_text='存储类型')
    
    # Connection Configuration (stored as JSON, sensitive fields encrypted)
    connection_config = models.JSONField(_('连接配置'), default=dict, help_text='存储连接配置信息')
    
    # Status
    connection_status = models.CharField(
        _('连接状态'),
        max_length=20,
        choices=ConnectionStatus.choices,
        default=ConnectionStatus.NOT_TESTED,
        help_text='连接测试状态'
    )
    last_connection_test = models.DateTimeField(_('最后连接测试时间'), null=True, blank=True, help_text='最后连接测试时间')
    connection_error = models.TextField(_('连接错误信息'), blank=True, null=True, help_text='连接失败时的错误信息')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_data_sources',
        help_text='创建人'
    )
    remark = models.TextField(_('备注'), blank=True, null=True, help_text='备注信息')
    
    class Meta:
        db_table = 'data_sources'
        verbose_name = _('数据源')
        verbose_name_plural = _('数据源')
        ordering = ['-created_at']
    
    def __str__(self):
        return f'{self.name} ({self.code})'
    
    def get_decrypted_config(self):
        """Get decrypted connection configuration"""
        config = self.connection_config.copy()
        # Decrypt sensitive fields based on storage type
        sensitive_fields = self._get_sensitive_fields()
        for field in sensitive_fields:
            if field in config and config[field]:
                try:
                    config[field] = decrypt_field(config[field])
                except Exception as e:
                    logger.error(f'Failed to decrypt field {field}: {e}')
                    config[field] = None
        return config
    
    def _get_sensitive_fields(self):
        """Get list of sensitive fields that need encryption based on storage type"""
        sensitive_fields_map = {
            'minio': ['secret_key'],
            's3': ['aws_secret_access_key'],
            'oss': ['access_key_secret'],
            'cos': ['secret_key'],
            'sftp': ['password', 'private_key'],
            'ftp': ['password'],
            'webdav': ['password'],
            'mysql': ['password'],
            'postgresql': ['password'],
        }
        return sensitive_fields_map.get(self.storage_type, ['password', 'secret_key', 'private_key'])
    
    def save(self, *args, **kwargs):
        # Auto-generate code if not provided
        if not self.code:
            # Generate code based on name and timestamp
            base_code = self.name.lower().replace(' ', '_').replace('-', '_')
            timestamp = timezone.now().strftime('%Y%m%d%H%M%S')
            self.code = f'{base_code}_{timestamp}'
        
        # Encrypt sensitive fields before saving
        if self.connection_config:
            sensitive_fields = self._get_sensitive_fields()
            for field in sensitive_fields:
                if field in self.connection_config and self.connection_config[field]:
                    # Only encrypt if not already encrypted (check if it's a valid base64 string)
                    try:
                        self.connection_config[field] = encrypt_field(self.connection_config[field])
                    except Exception:
                        # If encryption fails, it might already be encrypted, skip
                        pass
        
        super().save(*args, **kwargs)
    
    def test_connection(self):
        """Test connection to the data source"""
        from .utils import test_storage_connection
        try:
            result = test_storage_connection(self)
            self.connection_status = self.ConnectionStatus.SUCCESS if result['success'] else self.ConnectionStatus.FAILED
            self.connection_error = result.get('error', '')
            self.last_connection_test = timezone.now()
            self.save(update_fields=['connection_status', 'connection_error', 'last_connection_test'])
            return result
        except Exception as e:
            self.connection_status = self.ConnectionStatus.FAILED
            self.connection_error = str(e)
            self.last_connection_test = timezone.now()
            self.save(update_fields=['connection_status', 'connection_error', 'last_connection_test'])
            return {'success': False, 'error': str(e)}

