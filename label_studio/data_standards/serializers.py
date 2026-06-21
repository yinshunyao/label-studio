"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from rest_framework import serializers
from .models import DataStandard, StandardSeries, StandardItem


class StandardSeriesSerializer(serializers.ModelSerializer):
    """Serializer for StandardSeries"""
    item_count = serializers.SerializerMethodField()
    
    class Meta:
        model = StandardSeries
        fields = [
            'id',
            'english_name',
            'chinese_name',
            'series_type',
            'data_type',
            'length',
            'precision',
            'allow_null',
            'description',
            'enum_values',
            'item_count',
            'created_at',
            'created_by',
        ]
        read_only_fields = ['id', 'created_at', 'created_by', 'item_count']
    
    def get_item_count(self, obj):
        """Get count of items in this series"""
        return obj.items.count()


class StandardItemSerializer(serializers.ModelSerializer):
    """Serializer for StandardItem"""
    
    class Meta:
        model = StandardItem
        fields = [
            'id',
            'name',
            'code',
            'description',
            'series',
            'created_at',
            'created_by',
        ]
        read_only_fields = ['id', 'created_at', 'created_by']


class DataStandardSerializer(serializers.ModelSerializer):
    """Serializer for DataStandard"""
    
    series = StandardSeriesSerializer(many=True, read_only=True)
    dataset_count = serializers.SerializerMethodField()
    
    class Meta:
        model = DataStandard
        fields = [
            'id',
            'name',
            'category',
            'version',
            'status',
            'description',
            'series',
            'dataset_count',
            'created_at',
            'updated_at',
            'created_by',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by', 'dataset_count']
    
    def get_dataset_count(self, obj):
        """Get count of datasets using this standard"""
        return obj.datasets.count()
    
    def create(self, validated_data):
        """Create data standard with current user as creator"""
        validated_data['created_by'] = self.context['request'].user
        return super().create(validated_data)


class DataStandardListSerializer(serializers.ModelSerializer):
    """Simplified serializer for list view"""
    
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    dataset_count = serializers.SerializerMethodField()
    
    class Meta:
        model = DataStandard
        fields = [
            'id',
            'name',
            'category',
            'category_display',
            'version',
            'status',
            'status_display',
            'dataset_count',
            'created_at',
            'updated_at',
            'created_by',
        ]
    
    def get_dataset_count(self, obj):
        """Get count of datasets using this standard"""
        return obj.datasets.count()
