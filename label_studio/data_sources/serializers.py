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
            'storage_type',
            'connection_config',
            'connection_status',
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
        return super().create(validated_data)


class DataSourceListSerializer(serializers.ModelSerializer):
    """Simplified serializer for list view"""
    
    created_by_name = serializers.CharField(source='created_by.email', read_only=True)
    storage_type_display = serializers.CharField(source='get_storage_type_display', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    connection_status_display = serializers.CharField(source='get_connection_status_display', read_only=True)
    
    class Meta:
        model = DataSource
        fields = [
            'id',
            'name',
            'code',
            'description',
            'category',
            'category_display',
            'storage_type',
            'storage_type_display',
            'connection_status',
            'connection_status_display',
            'last_connection_test',
            'created_at',
            'updated_at',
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

