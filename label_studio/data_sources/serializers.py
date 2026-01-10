"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from rest_framework import serializers
from .models import DataSource


class DataSourceSerializer(serializers.ModelSerializer):
    """Serializer for DataSource model"""
    
    class Meta:
        model = DataSource
        fields = [
            'id',
            'name',
            'code',
            'description',
            'category',
            'group',
            'storage_type',
            'connection_config',
            'connection_status',
            'is_enabled',
            'enable_status',
            'data_count',
            'last_connection_test',
            'connection_error',
            'created_at',
            'updated_at',
            'created_by',
            'remark',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by']
    
    def validate_code(self, value):
        """Validate that code is unique"""
        if self.instance and self.instance.code == value:
            return value
        if DataSource.objects.filter(code=value).exists():
            raise serializers.ValidationError('数据源编号已存在')
        return value
    
    def create(self, validated_data):
        """Create data source with current user as creator"""
        validated_data['created_by'] = self.context['request'].user
        # Ensure connection_config is properly set (default to empty dict if not provided)
        if 'connection_config' not in validated_data:
            validated_data['connection_config'] = {}
        return super().create(validated_data)
    
    def update(self, instance, validated_data):
        """Update data source"""
        # Ensure connection_config is properly merged
        if 'connection_config' in validated_data:
            # Merge with existing config to preserve fields not being updated
            existing_config = instance.connection_config or {}
            new_config = validated_data['connection_config']
            # Only merge if new_config is not empty
            # If new_config is empty dict, keep existing config
            if new_config:
                # Merge dictionaries - new values override existing ones
                merged_config = {**existing_config, **new_config}
                validated_data['connection_config'] = merged_config
            else:
                # If new_config is empty, keep existing config
                validated_data.pop('connection_config', None)
        return super().update(instance, validated_data)


class DataSourceListSerializer(serializers.ModelSerializer):
    """Simplified serializer for list view"""
    
    created_by_name = serializers.CharField(source='created_by.email', read_only=True)
    storage_type_display = serializers.CharField(source='get_storage_type_display', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    connection_status_display = serializers.CharField(source='get_connection_status_display', read_only=True)
    enable_status_display = serializers.CharField(source='get_enable_status_display', read_only=True)
    group_display = serializers.CharField(source='get_group_display', read_only=True)
    
    class Meta:
        model = DataSource
        fields = [
            'id',
            'name',
            'code',
            'description',
            'category',
            'category_display',
            'group',
            'group_display',
            'storage_type',
            'storage_type_display',
            'connection_config',  # 添加 connection_config 以便列表显示地址等信息
            'connection_status',
            'connection_status_display',
            'is_enabled',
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

