"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from rest_framework import serializers
from .models import Dataset, DatasetTask


class DatasetTaskSerializer(serializers.ModelSerializer):
    """Serializer for DatasetTask"""
    
    class Meta:
        model = DatasetTask
        fields = ['id', 'task_id', 'task_name', 'created_at']
        read_only_fields = ['id', 'created_at']


class DatasetSerializer(serializers.ModelSerializer):
    """Serializer for Dataset"""
    
    data_source = serializers.SerializerMethodField()
    data_source_name = serializers.SerializerMethodField()
    data_standard = serializers.SerializerMethodField()
    data_standard_name = serializers.SerializerMethodField()
    group_display = serializers.CharField(source='get_group_display', read_only=True)
    tasks = serializers.SerializerMethodField()
    data_source_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    data_standard_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    
    class Meta:
        model = Dataset
        fields = [
            'id',
            'name',
            'quality_score',
            'data_source_id',
            'data_source',
            'data_source_name',
            'data_standard_id',
            'data_standard',
            'data_standard_name',
            'group',
            'group_display',
            'data_count',
            'tasks',
            'created_at',
            'updated_at',
            'created_by',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by', 'group']
    
    def get_data_source(self, obj):
        """Get data source object"""
        if obj.data_source:
            return {
                'id': obj.data_source.id,
                'name': obj.data_source.name,
            }
        return None
    
    def get_data_source_name(self, obj):
        """Get data source name"""
        return obj.data_source.name if obj.data_source else None
    
    def get_data_standard(self, obj):
        """Get data standard object"""
        if obj.data_standard:
            return {
                'id': obj.data_standard.id,
                'name': obj.data_standard.name,
            }
        return None
    
    def get_data_standard_name(self, obj):
        """Get data standard name"""
        return obj.data_standard.name if obj.data_standard else None
    
    def get_tasks(self, obj):
        """Get related tasks"""
        tasks = obj.dataset_tasks.all()
        return [
            {
                'id': task.task_id,
                'name': task.task_name or f'Task #{task.task_id}',
            }
            for task in tasks
        ]
    
    def create(self, validated_data):
        """Create dataset with current user as creator"""
        validated_data['created_by'] = self.context['request'].user
        
        # Handle data_source_id and data_standard_id from request data
        data_source_id = self.initial_data.get('data_source_id')
        data_standard_id = self.initial_data.get('data_standard_id')
        
        if data_source_id:
            from data_sources.models import DataSource
            try:
                validated_data['data_source'] = DataSource.objects.get(id=data_source_id)
            except DataSource.DoesNotExist:
                raise serializers.ValidationError({'data_source_id': 'Data source not found'})
        
        if data_standard_id:
            from data_standards.models import DataStandard
            try:
                validated_data['data_standard'] = DataStandard.objects.get(id=data_standard_id)
            except DataStandard.DoesNotExist:
                raise serializers.ValidationError({'data_standard_id': 'Data standard not found'})
        
        # Handle tasks if provided
        tasks_data = self.initial_data.get('tasks', [])
        
        instance = super().create(validated_data)
        
        # Create task relationships
        if tasks_data:
            for task_data in tasks_data:
                task_id = task_data.get('id') if isinstance(task_data, dict) else task_data
                task_name = task_data.get('name') if isinstance(task_data, dict) else None
                DatasetTask.objects.create(
                    dataset=instance,
                    task_id=task_id,
                    task_name=task_name,
                )
        
        return instance
    
    def update(self, instance, validated_data):
        """Update dataset"""
        # Handle data_source_id and data_standard_id from request data
        data_source_id = self.initial_data.get('data_source_id')
        data_standard_id = self.initial_data.get('data_standard_id')
        
        if data_source_id is not None:
            from data_sources.models import DataSource
            try:
                validated_data['data_source'] = DataSource.objects.get(id=data_source_id)
            except DataSource.DoesNotExist:
                raise serializers.ValidationError({'data_source_id': 'Data source not found'})
        
        if data_standard_id is not None:
            from data_standards.models import DataStandard
            try:
                validated_data['data_standard'] = DataStandard.objects.get(id=data_standard_id)
            except DataStandard.DoesNotExist:
                raise serializers.ValidationError({'data_standard_id': 'Data standard not found'})
        
        # Handle tasks if provided
        tasks_data = self.initial_data.get('tasks', None)
        
        instance = super().update(instance, validated_data)
        
        # Update task relationships if provided
        if tasks_data is not None:
            # Delete existing tasks
            instance.dataset_tasks.all().delete()
            # Create new tasks
            for task_data in tasks_data:
                task_id = task_data.get('id') if isinstance(task_data, dict) else task_data
                task_name = task_data.get('name') if isinstance(task_data, dict) else None
                DatasetTask.objects.create(
                    dataset=instance,
                    task_id=task_id,
                    task_name=task_name,
                )
        
        return instance


class DatasetListSerializer(serializers.ModelSerializer):
    """Simplified serializer for list view"""
    
    data_source_name = serializers.SerializerMethodField()
    data_source_category = serializers.SerializerMethodField()
    data_source_storage_type = serializers.SerializerMethodField()
    data_source_connection_url = serializers.SerializerMethodField()
    data_standard_name = serializers.SerializerMethodField()
    group_display = serializers.CharField(source='get_group_display', read_only=True)
    tasks = serializers.SerializerMethodField()
    
    class Meta:
        model = Dataset
        fields = [
            'id',
            'name',
            'quality_score',
            'data_source_id',
            'data_source_name',
            'data_source_category',
            'data_source_storage_type',
            'data_source_connection_url',
            'data_standard_id',
            'data_standard_name',
            'group',
            'group_display',
            'data_count',
            'tasks',
            'created_at',
            'updated_at',
            'created_by',
        ]
    
    def get_data_source_name(self, obj):
        """Get data source name"""
        return obj.data_source.name if obj.data_source else None
    
    def get_data_source_category(self, obj):
        """Get data source category display name"""
        if not obj.data_source:
            return None
        
        category = obj.data_source.category
        category_map = {
            'image': '图像',
            'text': '文本',
            'audio': '音频',
            'video': '视频',
            'table': '表格',
            'point_cloud': '点云',
        }
        return category_map.get(category, category)
    
    def get_data_source_storage_type(self, obj):
        """Get data source storage type display name"""
        if not obj.data_source:
            return None
        
        storage_type = obj.data_source.storage_type
        storage_type_map = {
            'local': '服务器文件存储',
            'minio': 'MinIO 对象存储',
            's3': 'AWS S3',
            'oss': '阿里云 OSS',
            'cos': '腾讯云 COS',
            'sftp': 'SFTP',
            'ftp': 'FTP',
            'webdav': 'WebDAV',
            'mysql': 'MySQL',
            'postgresql': 'PostgreSQL',
            'client': '客户端上传',
        }
        return storage_type_map.get(storage_type, storage_type)
    
    def get_data_source_connection_url(self, obj):
        """Get data source connection URL/address"""
        if not obj.data_source:
            return None
        
        connection_config = obj.data_source.connection_config or {}
        storage_type = obj.data_source.storage_type
        
        # 根据不同的存储类型提取链接地址
        if storage_type == 'minio' or storage_type == 's3':
            endpoint = connection_config.get('endpoint', '')
            bucket = connection_config.get('bucket', '')
            if endpoint and bucket:
                return f"{endpoint}/{bucket}"
            return endpoint or None
        elif storage_type == 'oss':
            endpoint = connection_config.get('endpoint', '')
            bucket = connection_config.get('bucket', '')
            if endpoint and bucket:
                return f"{endpoint}/{bucket}"
            return endpoint or None
        elif storage_type == 'cos':
            region = connection_config.get('region', '')
            bucket = connection_config.get('bucket', '')
            if region and bucket:
                return f"cos://{bucket}.cos.{region}.myqcloud.com"
            return None
        elif storage_type == 'mysql' or storage_type == 'postgresql':
            host = connection_config.get('host', '')
            port = connection_config.get('port', '')
            database = connection_config.get('database', '')
            if host:
                port_str = f":{port}" if port else ""
                db_str = f"/{database}" if database else ""
                return f"{host}{port_str}{db_str}"
            return None
        elif storage_type == 'sftp' or storage_type == 'ftp':
            host = connection_config.get('host', '')
            port = connection_config.get('port', '')
            if host:
                port_str = f":{port}" if port else ""
                return f"{host}{port_str}"
            return None
        elif storage_type == 'local':
            path = connection_config.get('path', '')
            return path if path else None
        elif storage_type == 'webdav':
            url = connection_config.get('url', '')
            return url if url else None
        
        return None
    
    def get_data_standard_name(self, obj):
        """Get data standard name"""
        return obj.data_standard.name if obj.data_standard else None
    
    def get_tasks(self, obj):
        """Get related tasks"""
        tasks = obj.dataset_tasks.all()
        return [
            {
                'id': task.task_id,
                'name': task.task_name or f'Task #{task.task_id}',
            }
            for task in tasks
        ]

