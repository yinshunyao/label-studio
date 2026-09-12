"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import base64
import hashlib
import json
import logging
import re
from cryptography.fernet import Fernet
from cryptography.fernet import InvalidToken
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _
from django.utils import timezone

logger = logging.getLogger(__name__)

# Module-level cache: computed once per process from a stable source.
_CACHED_ENCRYPTION_KEY: bytes = None


def get_encryption_key() -> bytes:
    """Return a stable Fernet-compatible key.

    Priority:
    1. settings.DATA_SOURCE_ENCRYPTION_KEY (explicitly configured)
    2. Derived deterministically from Django settings.SECRET_KEY (stable across restarts)
    3. Module-level random key as last resort (unstable – only if SECRET_KEY also absent)
    """
    global _CACHED_ENCRYPTION_KEY

    explicit = getattr(settings, 'DATA_SOURCE_ENCRYPTION_KEY', None)
    if explicit:
        key = explicit.encode() if isinstance(explicit, str) else explicit
        return key

    # Re-use cached derived/random key within this process.
    if _CACHED_ENCRYPTION_KEY is not None:
        return _CACHED_ENCRYPTION_KEY

    django_secret = getattr(settings, 'SECRET_KEY', '')
    if django_secret:
        # Derive a URL-safe base64-encoded 32-byte key from Django SECRET_KEY.
        raw = hashlib.sha256(django_secret.encode('utf-8')).digest()
        derived_key = base64.urlsafe_b64encode(raw)
        logger.warning(
            'DATA_SOURCE_ENCRYPTION_KEY not set; '
            'using a key derived from SECRET_KEY. '
            'Set DATA_SOURCE_ENCRYPTION_KEY explicitly in production.'
        )
        _CACHED_ENCRYPTION_KEY = derived_key
    else:
        _CACHED_ENCRYPTION_KEY = Fernet.generate_key()
        logger.warning(
            'DATA_SOURCE_ENCRYPTION_KEY and SECRET_KEY both not configured; '
            'using a randomly generated key. '
            'Encrypted data will be unreadable after a process restart!'
        )

    return _CACHED_ENCRYPTION_KEY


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
    """Decrypt sensitive field value. Returns raw value on failure instead of None."""
    if not value:
        return value
    try:
        f = Fernet(get_encryption_key())
        decrypted = f.decrypt(value.encode())
        return decrypted.decode()
    except InvalidToken:
        # Value is not encrypted with current key; treat as plaintext.
        logger.warning('decrypt_field: InvalidToken – returning raw value as plaintext fallback')
        return value
    except Exception as e:
        logger.error(f'Failed to decrypt field: {e}')
        return value


def _decrypt_field_chain(value, max_depth: int = 3):
    """Decrypt repeatedly to tolerate legacy double-encryption.

    Falls back to the raw value when the current key cannot decrypt it,
    so callers always receive a usable string rather than None.
    """
    if value is None:
        return value
    current = str(value)
    fernet = Fernet(get_encryption_key())
    for _ in range(max_depth):
        try:
            decrypted = fernet.decrypt(current.encode()).decode()
            current = decrypted
        except InvalidToken:
            # No more layers to unwrap; current holds the plaintext (or original value).
            break
        except Exception as e:
            logger.error(f'_decrypt_field_chain error: {e}')
            break
    return current


def _is_fernet_encrypted(value) -> bool:
    if value is None:
        return False
    text = str(value)
    if not text:
        return False
    fernet = Fernet(get_encryption_key())
    try:
        fernet.decrypt(text.encode())
        return True
    except InvalidToken:
        return False
    except Exception:
        return False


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
        LOCAL = 'local', _('服务器文件存储')
        MINIO = 'minio', _('MinIO 对象存储')
        SFTP = 'sftp', _('SFTP')
        FTP = 'ftp', _('FTP')
        CLIENT = 'client', _('客户端上传')
        GOVERNANCE_PLATFORM = 'governance_platform', _('数据治理平台')
        API_INTERFACE = 'api_interface', _('数据接口接入')
    
    class DataCategory(models.TextChoices):
        IMAGE = 'image', _('图像')
        TEXT = 'text', _('文本')
        AUDIO = 'audio', _('音频')
        VIDEO = 'video', _('视频')
        TABLE = 'table', _('表格')
        POINT_CLOUD = 'point_cloud', _('点云')
        STRUCTURE = 'structure', _('结构化数据')

    class DataStructure(models.TextChoices):
        STRUCTURED = 'structured', _('结构化数据')
        MEDIA = 'media', _('媒体文件')
        TIME_SERIES = 'time_series', _('时间序列')
        TIME_SERIES_MULTI = 'time_series_multi', _('时间序列（多个）')
        TEXT_INFO = 'text_info', _('文本文件')
        POINT_MATRIX_3D = 'point_matrix_3d', _('3D点阵')
        BIM_MODEL = 'bim_model', _('BIM模型')
    
    class ConnectionStatus(models.TextChoices):
        NOT_TESTED = 'not_tested', _('未测试')
        SUCCESS = 'success', _('连接成功')
        FAILED = 'failed', _('连接失败')
    
    class DataGroup(models.TextChoices):
        BIM = 'bim', _('BIM类数据集')
        CONSTRUCTION_SAFETY = 'construction_safety', _('施工安全类')
        GENERAL = 'general', _('通用类')
    
    class EnableStatus(models.TextChoices):
        DISABLED = 'disabled', _('已停用')
        SCANNING = 'scanning', _('启用中')  # 数据源创建/应用文件选择时的异步扫描状态
        ENABLED = 'enabled', _('已启用')
        ERROR = 'error', _('异常')  # 异步扫描异常时的状态
    
    # Basic Information
    name = models.CharField(_('数据源名称'), max_length=255, help_text='数据源名称')
    code = models.CharField(_('数据源编号'), max_length=100, unique=True, help_text='数据源编号，系统自动生成或手动设置')
    description = models.TextField(_('数据源描述'), blank=True, null=True, help_text='数据源描述信息')
    category = models.CharField(_('数据源分类'), max_length=50, choices=DataCategory.choices, help_text='数据源分类')
    data_structure = models.CharField(
        _('数据结构'),
        max_length=32,
        choices=DataStructure.choices,
        default=DataStructure.MEDIA,
        help_text='数据结构类型：结构化、媒体、时间序列、时间序列（多个）、文本文件、3D点阵',
    )
    group = models.CharField(_('分组'), max_length=50, choices=DataGroup.choices, default=DataGroup.GENERAL, help_text='数据源分组')
    business_scenario_ids = models.JSONField(
        _('业务场景分类'),
        default=list,
        blank=True,
        help_text='业务场景二级分类ID列表，如 ["L2-01-01", "L2-01-02"]'
    )
    
    # Storage Configuration
    storage_type = models.CharField(_('存储类型'), max_length=50, choices=StorageType.choices, help_text='存储类型')
    
    # Server Path (for local storage and client upload, stored in local-storage:// format)
    server_path = models.CharField(
        _('服务器路径'),
        max_length=1000,
        blank=True,
        null=True,
        help_text='服务器路径，采用标准本地文件格式存储（local-storage://{path}）'
    )
    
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
    is_enabled = models.BooleanField(_('是否启用'), default=False, help_text='数据源是否启用，只有连接测试通过后才能启用')
    is_temporary = models.BooleanField(
        _('是否临时数据源'),
        default=False,
        db_default=False,
        help_text='仅用于创建流程中的文件预览，正式保存后置为否',
    )
    enable_status = models.CharField(
        _('启用状态'),
        max_length=20,
        choices=EnableStatus.choices,
        default=EnableStatus.DISABLED,
        help_text='数据源启用状态：已停用、启用中、已启用、异常'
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
    
    # Data count
    data_count = models.IntegerField(_('数据量'), default=0, help_text='数据源文件数量（文件类数据源）')
    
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
                    config[field] = _decrypt_field_chain(config[field])
                except Exception as e:
                    logger.error(f'Failed to decrypt field {field}: {e}')
                    config[field] = None
        return config
    
    def _get_sensitive_fields(self):
        """Get list of sensitive fields that need encryption based on storage type"""
        sensitive_fields_map = {
            'minio': ['secret_key'],
            'sftp': ['password', 'private_key', 'private_key_passphrase'],
            'ftp': ['password'],
        }
        return sensitive_fields_map.get(self.storage_type, ['password', 'secret_key', 'private_key'])
    
    def save(self, *args, **kwargs):
        # Auto-generate code if not provided
        if not self.code:
            # Generate code based on name and timestamp
            base_code = self.name.lower().replace(' ', '_').replace('-', '_')
            # Remove special characters that might cause issues
            import re
            base_code = re.sub(r'[^a-z0-9_]', '', base_code)
            if not base_code:
                base_code = 'datasource'
            
            timestamp = timezone.now().strftime('%Y%m%d%H%M%S')
            self.code = f'{base_code}_{timestamp}'
            
            # Ensure code is unique - if it exists, append a random suffix
            max_attempts = 10
            attempt = 0
            while DataSource.objects.filter(code=self.code).exclude(pk=self.pk if self.pk else None).exists() and attempt < max_attempts:
                import random
                suffix = random.randint(1000, 9999)
                self.code = f'{base_code}_{timestamp}_{suffix}'
                attempt += 1
            
            if attempt >= max_attempts:
                # Fallback: use UUID if still not unique
                import uuid
                self.code = f'{base_code}_{uuid.uuid4().hex[:8]}'
        
        # Ensure connection_config is a dict (not None)
        if self.connection_config is None:
            self.connection_config = {}
        
        # Format server_path according to local file format for 'local' and 'client' storage types
        # Only format if server_path is provided and not already formatted
        if self.storage_type in ['local', 'client'] and self.server_path:
            # If server_path doesn't start with local-storage://, format it
            if not self.server_path.startswith('local-storage://'):
                self.server_path = f"local-storage://{self.server_path}"
        elif self.storage_type not in ['local', 'client']:
            # For other storage types, clear server_path
            self.server_path = None
        
        # Sync server_path from connection_config if needed (for backward compatibility)
        # If server_path is empty but connection_config has server_path, use it
        if not self.server_path and self.connection_config:
            config_server_path = self.connection_config.get('server_path', '')
            if config_server_path:
                if not config_server_path.startswith('local-storage://'):
                    self.server_path = f"local-storage://{config_server_path}"
                else:
                    self.server_path = config_server_path
        
        # Ensure file_filter has a sensible default, but keep user-edited values.
        if self.storage_type in ['local', 'client']:
            from .utils import get_default_file_filter_for_data_structure

            if not self.connection_config:
                self.connection_config = {}
            if not self.connection_config.get('file_filter'):
                default_file_filter = get_default_file_filter_for_data_structure(self.data_structure)
                if default_file_filter:
                    self.connection_config['file_filter'] = default_file_filter
        
        # Encrypt sensitive fields before saving
        if self.connection_config:
            sensitive_fields = self._get_sensitive_fields()
            for field in sensitive_fields:
                if field in self.connection_config and self.connection_config[field]:
                    try:
                        # Keep encrypted values unchanged to avoid double encryption on update/merge flows.
                        if not _is_fernet_encrypted(self.connection_config[field]):
                            self.connection_config[field] = encrypt_field(self.connection_config[field])
                    except Exception:
                        # Keep original value on unexpected encryption error.
                        pass
        
        # Sync is_enabled with enable_status
        if self.enable_status == self.EnableStatus.ENABLED:
            self.is_enabled = True
        elif self.enable_status in (self.EnableStatus.DISABLED, self.EnableStatus.SCANNING, self.EnableStatus.ERROR):
            self.is_enabled = False

        # SQLite treats an explicit NULL as a constraint violation even when
        # the Python field default is False.
        if self.is_temporary is None:
            self.is_temporary = False
        
        super().save(*args, **kwargs)
    
    def has_permission(self, user):
        """Check if user has permission to access this data source"""
        from organizations.models import OrganizationMember
        from users.role_utils import is_project_admin

        if is_project_admin(user):
            return self.created_by_id == getattr(user, 'id', None)

        # If user is the creator, allow access
        if self.created_by and self.created_by.id == user.id:
            return True
        
        # If user is a member of the active organization, allow access
        # (Data sources are typically organization-level resources)
        if user.active_organization:
            return OrganizationMember.objects.filter(
                user=user,
                organization=user.active_organization,
                deleted_at__isnull=True
            ).exists()
        
        return False
    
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


class DataSourceFile(models.Model):
    """Data Source File Model - stores file information for data sources"""
    
    data_source = models.ForeignKey(
        DataSource,
        on_delete=models.CASCADE,
        related_name='files',
        help_text='所属数据源'
    )
    file_type = models.CharField(_('文件类型'), max_length=50, help_text='文件类型（扩展名）')
    relative_path = models.CharField(_('相对路径'), max_length=1000, help_text='文件相对路径')
    
    # Metadata
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True, help_text='创建时间')
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True, help_text='更新时间')
    
    class Meta:
        db_table = 'data_source_files'
        verbose_name = _('数据源文件')
        verbose_name_plural = _('数据源文件')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['data_source', 'file_type']),
            models.Index(fields=['data_source', 'relative_path']),
        ]
        unique_together = [['data_source', 'relative_path']]
    
    def __str__(self):
        return f'{self.data_source.name} - {self.relative_path}'


class BimPreviewAsset(models.Model):
    """BlackHole conversion state for one file inside one data source."""

    class Status(models.TextChoices):
        PENDING = 'pending', _('等待处理')
        UPLOADING = 'uploading', _('上传中')
        CONVERTING = 'converting', _('转换中')
        READY = 'ready', _('可预览')
        FAILED = 'failed', _('处理失败')
        CLEANUP_PENDING = 'cleanup_pending', _('等待清理')

    data_source = models.ForeignKey(
        DataSource,
        on_delete=models.SET_NULL,
        null=True,
        related_name='bim_preview_assets',
        help_text='来源数据源',
    )
    source_path = models.CharField(_('源文件路径'), max_length=1000)
    source_fingerprint = models.CharField(_('源文件版本指纹'), max_length=64, blank=True, default='')
    source_size = models.BigIntegerField(_('源文件大小'), null=True, blank=True)
    status = models.CharField(_('处理状态'), max_length=20, choices=Status.choices, default=Status.PENDING)
    progress = models.PositiveSmallIntegerField(_('当前阶段进度'), default=0)
    blackhole_file_id = models.CharField(_('黑洞文件ID'), max_length=255, blank=True, default='')
    blackhole_dataset_id = models.CharField(_('黑洞数据集ID'), max_length=255, blank=True, default='')
    error_message = models.TextField(_('错误信息'), blank=True, default='')
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True)
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True)

    class Meta:
        db_table = 'bim_preview_assets'
        verbose_name = _('BIM预览资产')
        verbose_name_plural = _('BIM预览资产')
        constraints = [
            models.UniqueConstraint(
                fields=['data_source', 'source_path'],
                name='uniq_bim_preview_source_file',
            ),
        ]
        indexes = [
            models.Index(fields=['data_source', 'status'], name='bim_asset_source_status_idx'),
        ]

    def __str__(self):
        return f'{self.data_source_id or "deleted"}:{self.source_path}'


class BusinessScenario(models.Model):
    """Business scenario tree used by data source configuration."""

    scenario_id = models.CharField(_('场景编号'), max_length=32, unique=True, db_index=True, help_text='如 L1-01 或 L1-01-01')
    code = models.CharField(_('场景代码'), max_length=128, unique=True, db_index=True, help_text='系统内部英文代码')
    name = models.CharField(_('场景名称'), max_length=255, help_text='面向用户展示的名称')
    level = models.PositiveSmallIntegerField(_('场景层级'), help_text='层级：1=一级，2=二级')
    parent = models.ForeignKey(
        'self',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='children',
        verbose_name=_('上级场景'),
        help_text='上级场景',
    )
    definition = models.TextField(_('场景定义'), blank=True, default='', help_text='场景定义')
    server_business = models.JSONField(_('支撑业务系统'), default=list, blank=True, help_text='标签列表')
    data_composition = models.JSONField(_('核心数据要素'), default=list, blank=True, help_text='标签列表')
    sort_order = models.PositiveIntegerField(_('排序'), default=0, help_text='同级排序序号（自动生成）')
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True)
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True)
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_business_scenarios',
        help_text='创建人',
    )
    updated_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_business_scenarios',
        help_text='更新人',
    )

    class Meta:
        db_table = 'business_scenarios'
        verbose_name = _('业务场景')
        verbose_name_plural = _('业务场景')
        ordering = ['scenario_id']
        indexes = [
            models.Index(fields=['level', 'scenario_id']),
            models.Index(fields=['parent', 'sort_order']),
        ]

    def __str__(self):
        return f'{self.scenario_id} {self.name}'

    @property
    def parent_scenario(self):
        return self.parent.scenario_id if self.parent else None

    @staticmethod
    def _is_admin_user(user):
        if not user or not getattr(user, 'is_authenticated', False):
            return False
        role = getattr(user, 'role', None)
        role_code = getattr(role, 'code', None)
        return role_code in ('admin', 'super_admin')

    def has_permission(self, user):
        """Object-level permission hook used by API permission classes."""
        if self._is_admin_user(user):
            return True
        if self.created_by_id and getattr(user, 'id', None) == self.created_by_id:
            return True
        return False

    @staticmethod
    def _normalize_tag_list(value):
        if not value:
            return []
        if not isinstance(value, list):
            raise ValidationError('标签字段必须为列表')
        normalized = []
        for item in value:
            text = str(item).strip()
            if text and text not in normalized:
                normalized.append(text)
        return normalized

    @classmethod
    def _next_root_scenario_id(cls):
        roots = cls.objects.filter(parent__isnull=True).values_list('scenario_id', flat=True)
        max_seq = 0
        pattern = re.compile(r'^L1-(\d{2})$')
        for sid in roots:
            match = pattern.match(sid or '')
            if match:
                max_seq = max(max_seq, int(match.group(1)))
        return f'L1-{max_seq + 1:02d}'

    @classmethod
    def _next_child_scenario_id(cls, parent):
        siblings = cls.objects.filter(parent=parent).values_list('scenario_id', flat=True)
        max_seq = 0
        pattern = re.compile(rf'^{re.escape(parent.scenario_id)}-(\d{{2}})$')
        for sid in siblings:
            match = pattern.match(sid or '')
            if match:
                max_seq = max(max_seq, int(match.group(1)))
        return f'{parent.scenario_id}-{max_seq + 1:02d}'

    @classmethod
    def _build_default_code(cls, scenario_id):
        return f"scenario_{(scenario_id or '').lower().replace('-', '_')}"

    def save(self, *args, **kwargs):
        if self.parent:
            if self.parent.level >= 2:
                raise ValidationError('当前实现仅支持两级业务场景')
            self.level = self.parent.level + 1
        else:
            self.level = 1

        if not self.scenario_id:
            self.scenario_id = self._next_child_scenario_id(self.parent) if self.parent else self._next_root_scenario_id()

        if not self.code:
            self.code = self._build_default_code(self.scenario_id)

        # Ensure auto-generated code uniqueness.
        if BusinessScenario.objects.filter(code=self.code).exclude(pk=self.pk if self.pk else None).exists():
            self.code = f'{self.code}_{timezone.now().strftime("%Y%m%d%H%M%S")}'

        self.server_business = self._normalize_tag_list(self.server_business)
        self.data_composition = self._normalize_tag_list(self.data_composition)

        if not self.sort_order:
            max_order = (
                BusinessScenario.objects.filter(parent=self.parent)
                .exclude(pk=self.pk if self.pk else None)
                .aggregate(models.Max('sort_order'))
                .get('sort_order__max')
                or 0
            )
            self.sort_order = max_order + 1

        super().save(*args, **kwargs)


class BusinessScenarioEditLock(models.Model):
    """Single global edit lock for business scenario management."""

    lock_key = models.CharField(_('锁键'), max_length=64, unique=True, default='business_scenarios')
    holder = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='business_scenario_edit_locks',
        verbose_name=_('持锁用户'),
    )
    acquired_at = models.DateTimeField(_('获取时间'), null=True, blank=True)
    expires_at = models.DateTimeField(_('过期时间'), null=True, blank=True)
    created_at = models.DateTimeField(_('创建时间'), auto_now_add=True)
    updated_at = models.DateTimeField(_('更新时间'), auto_now=True)

    class Meta:
        db_table = 'business_scenario_edit_locks'
        verbose_name = _('业务场景编辑锁')
        verbose_name_plural = _('业务场景编辑锁')

    def __str__(self):
        holder = self.holder.email if self.holder_id and self.holder else 'none'
        return f'{self.lock_key} -> {holder}'

