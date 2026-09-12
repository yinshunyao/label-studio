"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import re
from rest_framework import serializers
from .models import DataSource, BusinessScenario
from .api_interface import (
    ANNOTATION_TEMPLATES,
    PREANNOTATION_FORMATS,
    _coerce_has_preannotation,
    ensure_ingest_token,
)

# Import utils functions at module level to avoid circular imports
def _get_default_file_filter_for_data_structure(data_structure: str) -> str:
    """Helper function to get default file filter for data structure."""
    from .utils import get_default_file_filter_for_data_structure
    return get_default_file_filter_for_data_structure(data_structure)


STRUCTURED_EXT_KEYS = ('csv', 'tsv', 'json', 'jsonl')
POINT_MATRIX_3D_EXT_KEYS = ('pcd', 'ply', 'las', 'laz', 'xyz', 'pts', 'e57', 'obj')
BIM_MODEL_EXT_KEYS = ('ifc', 'ifczip', 'ifcxml', 'obj', 'glb', 'gltf', 'rvt', 'rfa', 'nwd', 'nwc', 'fbx', 'dae', '3dm', 'skp')


def _infer_data_structure(category: str, connection_config: dict, fallback: str = None) -> str:
    """Infer data_structure from file_filter/category when not explicitly provided."""
    config = connection_config or {}
    file_filter = str(config.get('file_filter') or '').lower()
    if any(ext in file_filter for ext in BIM_MODEL_EXT_KEYS):
        return DataSource.DataStructure.BIM_MODEL
    if any(ext in file_filter for ext in POINT_MATRIX_3D_EXT_KEYS):
        return DataSource.DataStructure.POINT_MATRIX_3D
    if any(ext in file_filter for ext in ('txt', 'md', 'log', 'pdf')):
        return 'text_info'
    if any(ext in file_filter for ext in STRUCTURED_EXT_KEYS):
        return DataSource.DataStructure.STRUCTURED
    if category in {DataSource.DataCategory.STRUCTURE, DataSource.DataCategory.TABLE}:
        return DataSource.DataStructure.STRUCTURED
    return fallback or DataSource.DataStructure.MEDIA


class DataSourceSerializer(serializers.ModelSerializer):
    """Serializer for DataSource model"""
    
    # File filter as a read-only field displayed in basic information
    # It's automatically generated from category and stored in connection_config
    file_filter = serializers.SerializerMethodField(read_only=True)
    # JSON null must not reach SQLite as NULL; coerce in create/update.
    is_temporary = serializers.BooleanField(required=False, allow_null=True)
    
    class Meta:
        model = DataSource
        fields = [
            'id',
            'name',
            'code',
            'description',
            'category',
            'data_structure',
            'group',
            'business_scenario_ids',
            'file_filter',  # Add file_filter to basic information fields
            'storage_type',
            'server_path',
            'connection_config',
            'connection_status',
            'is_enabled',
            'is_temporary',
            'enable_status',
            'data_count',
            'last_connection_test',
            'connection_error',
            'created_at',
            'updated_at',
            'created_by',
            'remark',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by', 'file_filter']
    
    def get_file_filter(self, obj):
        """Get file filter from connection_config"""
        if obj.connection_config:
            return obj.connection_config.get('file_filter', '')
        return ''
    
    def validate_business_scenario_ids(self, value):
        """Validate business_scenario_ids is a list of level-2 scenario ids."""
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('业务场景分类必须为列表')
        normalized = []
        for item in value:
            if not isinstance(item, str) or not item.strip():
                raise serializers.ValidationError('业务场景ID必须为非空字符串')
            sid = item.strip()
            if sid not in normalized:
                normalized.append(sid)

        if normalized:
            existing_ids = set(
                BusinessScenario.objects.filter(level=2, scenario_id__in=normalized).values_list('scenario_id', flat=True)
            )
            missing = [sid for sid in normalized if sid not in existing_ids]
            if missing:
                raise serializers.ValidationError(f'业务场景不存在或不是二级场景: {", ".join(missing)}')
        return normalized
    
    def validate(self, attrs):
        storage_type = attrs.get('storage_type')
        if self.instance and not storage_type:
            storage_type = self.instance.storage_type
        if storage_type == DataSource.StorageType.API_INTERFACE:
            config = dict(attrs.get('connection_config') or {})
            if self.instance and not attrs.get('connection_config'):
                config = dict(self.instance.connection_config or {})
            has_pre = _coerce_has_preannotation(config)
            if has_pre:
                fmt = str(config.get('preannotation_format') or 'native_json').strip()
                if fmt not in PREANNOTATION_FORMATS:
                    raise serializers.ValidationError(
                        {'connection_config': f'不支持的预标注格式: {fmt}'}
                    )
                if fmt == 'native_json':
                    template = str(config.get('annotation_template') or '').strip()
                    if template not in ANNOTATION_TEMPLATES:
                        raise serializers.ValidationError(
                            {'connection_config': '启用预标注时请选择标注模板类型'}
                        )
            attrs['connection_config'] = ensure_ingest_token(config)
            if not attrs.get('connection_status'):
                attrs['connection_status'] = DataSource.ConnectionStatus.SUCCESS

        data_structure = attrs.get('data_structure')
        if self.instance and not data_structure:
            data_structure = self.instance.data_structure
        config = dict(attrs.get('connection_config') or {})
        if self.instance and not attrs.get('connection_config'):
            config = dict(self.instance.connection_config or {})
        if str(data_structure or '').strip() == 'text_info':
            # File conversion moved to task center; strip legacy fields from data source config.
            config.pop('conversion_tool', None)
            config.pop('output_formats', None)
            attrs['connection_config'] = config
        return attrs

    def validate_code(self, value):
        """Validate that code is unique"""
        # Allow empty code for creation - it will be auto-generated in save()
        if not value or (isinstance(value, str) and not value.strip()):
            return None
        
        # For update, if code hasn't changed, allow it
        if self.instance and self.instance.code == value:
            return value
        
        # Check uniqueness
        if DataSource.objects.filter(code=value).exists():
            raise serializers.ValidationError('数据源编号已存在')
        return value
    
    def create(self, validated_data):
        """Create data source with current user as creator"""
        validated_data['created_by'] = self.context['request'].user
        
        # If code is empty or None, remove it so save() method can auto-generate
        if 'code' in validated_data and (not validated_data['code'] or (isinstance(validated_data['code'], str) and not validated_data['code'].strip())):
            validated_data.pop('code', None)
        
        # Ensure connection_config is properly set (default to empty dict if not provided)
        if 'connection_config' not in validated_data:
            validated_data['connection_config'] = {}
        
        connection_config = validated_data.get('connection_config', {})
        
        # Keep user-provided file_filter. Only backfill when empty.
        data_structure = validated_data.get('data_structure')
        if data_structure and not connection_config.get('file_filter'):
            default_file_filter = _get_default_file_filter_for_data_structure(data_structure)
            if default_file_filter:
                connection_config['file_filter'] = default_file_filter
                validated_data['connection_config'] = connection_config
        
        # Migrate server_path from connection_config if needed (for backward compatibility)
        if not validated_data.get('server_path') and connection_config.get('server_path'):
            # Extract server_path from connection_config and format it
            config_server_path = connection_config.get('server_path', '')
            if config_server_path and not config_server_path.startswith('local-storage://'):
                validated_data['server_path'] = f"local-storage://{config_server_path}"
            elif config_server_path:
                validated_data['server_path'] = config_server_path

        if not validated_data.get('data_structure'):
            validated_data['data_structure'] = _infer_data_structure(
                validated_data.get('category'),
                validated_data.get('connection_config') or {},
            )

        validated_data['is_temporary'] = bool(validated_data.get('is_temporary'))
        
        return super().create(validated_data)
    
    def update(self, instance, validated_data):
        """Update data source"""
        # If code is empty or None, remove it so save() method can auto-generate a new one
        if 'code' in validated_data and (not validated_data['code'] or (isinstance(validated_data['code'], str) and not validated_data['code'].strip())):
            validated_data.pop('code', None)
        
        # Get connection_config for processing
        connection_config = validated_data.get('connection_config', {})
        existing_config = instance.connection_config or {}
        
        # Backfill file_filter by data_structure only when file_filter is empty.
        data_structure = validated_data.get('data_structure', instance.data_structure)
        if data_structure:
            if not connection_config:
                connection_config = existing_config.copy()
            if not connection_config.get('file_filter'):
                default_file_filter = _get_default_file_filter_for_data_structure(data_structure)
                if default_file_filter:
                    connection_config['file_filter'] = default_file_filter
            validated_data['connection_config'] = connection_config
        
        # Migrate server_path from connection_config if needed (for backward compatibility)
        if 'server_path' not in validated_data and connection_config.get('server_path'):
            # Extract server_path from connection_config and format it
            config_server_path = connection_config.get('server_path', '')
            if config_server_path and not config_server_path.startswith('local-storage://'):
                validated_data['server_path'] = f"local-storage://{config_server_path}"
            elif config_server_path:
                validated_data['server_path'] = config_server_path
        
        # Ensure connection_config is properly merged
        if 'connection_config' in validated_data:
            # Merge with existing config to preserve fields not being updated
            new_config = validated_data['connection_config']
            # Only merge if new_config is not empty
            # If new_config is empty dict, keep existing config
            if new_config:
                # Merge dictionaries - new values override existing ones
                merged_config = {**existing_config, **new_config}
                # Ensure file_filter has default when still empty.
                data_structure = validated_data.get('data_structure', instance.data_structure)
                if data_structure and not merged_config.get('file_filter'):
                    default_file_filter = _get_default_file_filter_for_data_structure(data_structure)
                    if default_file_filter:
                        merged_config['file_filter'] = default_file_filter
                validated_data['connection_config'] = merged_config
            else:
                # If new_config is empty, keep existing config
                validated_data.pop('connection_config', None)

        if 'data_structure' in validated_data and not validated_data.get('data_structure'):
            validated_data['data_structure'] = _infer_data_structure(
                validated_data.get('category', instance.category),
                validated_data.get('connection_config', instance.connection_config or {}),
                fallback=instance.data_structure or DataSource.DataStructure.MEDIA,
            )
        if 'is_temporary' in validated_data:
            validated_data['is_temporary'] = bool(validated_data.get('is_temporary'))
        return super().update(instance, validated_data)


class DataSourceListSerializer(serializers.ModelSerializer):
    """Simplified serializer for list view"""
    
    created_by_name = serializers.CharField(source='created_by.email', read_only=True)
    storage_type_display = serializers.CharField(source='get_storage_type_display', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    connection_status_display = serializers.CharField(source='get_connection_status_display', read_only=True)
    enable_status_display = serializers.CharField(source='get_enable_status_display', read_only=True)
    group_display = serializers.CharField(source='get_group_display', read_only=True)
    
    # File filter as a read-only field
    file_filter = serializers.SerializerMethodField(read_only=True)
    
    class Meta:
        model = DataSource
        fields = [
            'id',
            'name',
            'code',
            'description',
            'category',
            'category_display',
            'data_structure',
            'group',
            'group_display',
            'business_scenario_ids',
            'file_filter',  # Add file_filter to list view
            'storage_type',
            'storage_type_display',
            'server_path',
            'connection_config',  # 添加 connection_config 以便列表显示地址等信息
            'connection_status',
            'connection_status_display',
            'is_enabled',
            'is_temporary',
            'enable_status',
            'enable_status_display',
            'data_count',
            'last_connection_test',
            'created_at',
            'updated_at',
            'created_by',
            'created_by_name',
            'remark',
        ]
    
    def get_file_filter(self, obj):
        """Get file filter from connection_config"""
        if obj.connection_config:
            return obj.connection_config.get('file_filter', '')
        return ''


class DataSourceTestConnectionSerializer(serializers.Serializer):
    """Serializer for testing connection"""
    pass


class DataSourcePreviewSerializer(serializers.Serializer):
    """Serializer for file preview"""
    limit = serializers.IntegerField(default=100, min_value=1, max_value=1000, required=False)


class DataSourceFileSerializer(serializers.Serializer):
    """Serializer for file information"""
    name = serializers.CharField()
    type = serializers.CharField()
    size = serializers.IntegerField()
    last_modified = serializers.FloatField()
    # 标准本地文件路径，供预览/下载使用：local-storage:// 或 data-sources/{id}/xxx 等相对路径
    relative_path = serializers.CharField(required=False, allow_blank=True)


class BusinessScenarioSerializer(serializers.ModelSerializer):
    """Serializer for business scenario management."""

    parent_id = serializers.PrimaryKeyRelatedField(
        queryset=BusinessScenario.objects.all(),
        source='parent',
        write_only=True,
        required=False,
        allow_null=True,
    )
    parent_scenario = serializers.CharField(read_only=True)

    class Meta:
        model = BusinessScenario
        fields = [
            'id',
            'scenario_id',
            'code',
            'name',
            'level',
            'parent',
            'parent_id',
            'parent_scenario',
            'definition',
            'server_business',
            'data_composition',
            'sort_order',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'scenario_id', 'code', 'level', 'parent', 'parent_scenario', 'sort_order', 'created_at', 'updated_at']

    def _normalize_tags(self, value, field_name):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError({field_name: '必须为字符串列表'})
        normalized = []
        for item in value:
            for text in re.split(r'[,，、;；\n]', str(item)):
                text = text.strip()
                if text and text not in normalized:
                    normalized.append(text)
        return normalized

    def validate_server_business(self, value):
        return self._normalize_tags(value, 'server_business')

    def validate_data_composition(self, value):
        return self._normalize_tags(value, 'data_composition')

    def create(self, validated_data):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated:
            validated_data['created_by'] = request.user
            validated_data['updated_by'] = request.user
        return super().create(validated_data)

    def update(self, instance, validated_data):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated:
            validated_data['updated_by'] = request.user
        return super().update(instance, validated_data)

