"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from rest_framework import serializers
from .models import Dataset, DatasetTask
from .utils import count_files_in_selected_items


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
    data_source_category = serializers.SerializerMethodField()
    data_source_storage_type = serializers.SerializerMethodField()
    data_source_connection_url = serializers.SerializerMethodField()
    data_source_data_count = serializers.SerializerMethodField()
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
            'data_source_category',
            'data_source_storage_type',
            'data_source_connection_url',
            'data_source_data_count',
            'data_standard_id',
            'data_standard',
            'data_standard_name',
            'group',
            'group_display',
            'data_count',
            'selected_data_items',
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
        try:
            connection_config = obj.data_source.get_decrypted_config() or {}
            storage_type = obj.data_source.storage_type
            
            if storage_type == 'minio' or storage_type == 's3':
                endpoint = connection_config.get('endpoint', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if endpoint and bucket:
                    return f"{endpoint}/{bucket}"
                elif endpoint:
                    return endpoint
                elif bucket:
                    return f"bucket: {bucket}"
                return f"{storage_type.upper()}存储"
            elif storage_type == 'oss':
                endpoint = connection_config.get('endpoint', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if endpoint and bucket:
                    return f"{endpoint}/{bucket}"
                elif endpoint:
                    return endpoint
                elif bucket:
                    return f"bucket: {bucket}"
                return "阿里云OSS"
            elif storage_type == 'cos':
                region = connection_config.get('region', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if region and bucket:
                    return f"cos://{bucket}.cos.{region}.myqcloud.com"
                elif bucket:
                    return f"bucket: {bucket}"
                elif region:
                    return f"region: {region}"
                return "腾讯云COS"
            elif storage_type == 'mysql':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                database = connection_config.get('database', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    db_str = f"/{database}" if database else ""
                    return f"{host}{port_str}{db_str}"
                return "MySQL数据库"
            elif storage_type == 'postgresql':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                database = connection_config.get('database', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    db_str = f"/{database}" if database else ""
                    return f"{host}{port_str}{db_str}"
                return "PostgreSQL数据库"
            elif storage_type == 'sftp':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    return f"sftp://{host}{port_str}"
                return "SFTP服务器"
            elif storage_type == 'ftp':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    return f"ftp://{host}{port_str}"
                return "FTP服务器"
            elif storage_type == 'local':
                path = connection_config.get('server_path', '') or connection_config.get('path', '') or ''
                if path:
                    return path
                return "服务器本地存储"
            elif storage_type == 'webdav':
                url = connection_config.get('url', '') or ''
                if url:
                    return url
                return "WebDAV服务器"
            elif storage_type == 'client':
                return "客户端上传"
            
            if connection_config:
                for field in ['url', 'endpoint', 'host', 'path', 'connection_string', 'address']:
                    value = connection_config.get(field, '') or ''
                    if value:
                        return str(value)
            
            storage_type_display_map = {
                'minio': 'MinIO对象存储',
                's3': 'AWS S3',
                'oss': '阿里云OSS',
                'cos': '腾讯云COS',
                'mysql': 'MySQL数据库',
                'postgresql': 'PostgreSQL数据库',
                'sftp': 'SFTP服务器',
                'ftp': 'FTP服务器',
                'local': '服务器本地存储',
                'webdav': 'WebDAV服务器',
                'client': '客户端上传',
            }
            return storage_type_display_map.get(storage_type, f'{storage_type}存储')
        except Exception:
            try:
                storage_type = obj.data_source.storage_type
                storage_type_display_map = {
                    'minio': 'MinIO对象存储',
                    's3': 'AWS S3',
                    'oss': '阿里云OSS',
                    'cos': '腾讯云COS',
                    'mysql': 'MySQL数据库',
                    'postgresql': 'PostgreSQL数据库',
                    'sftp': 'SFTP服务器',
                    'ftp': 'FTP服务器',
                    'local': '服务器本地存储',
                    'webdav': 'WebDAV服务器',
                    'client': '客户端上传',
                }
                return storage_type_display_map.get(storage_type, f'{storage_type}存储')
            except:
                return None
    
    def get_data_source_data_count(self, obj):
        """Get data source data count"""
        if not obj.data_source:
            return None
        return obj.data_source.data_count
    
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
        
        data_source = None
        if data_source_id:
            from data_sources.models import DataSource
            try:
                data_source = DataSource.objects.get(id=data_source_id)
                validated_data['data_source'] = data_source
            except DataSource.DoesNotExist:
                raise serializers.ValidationError({'data_source_id': 'Data source not found'})
        
        if data_standard_id:
            from data_standards.models import DataStandard
            try:
                validated_data['data_standard'] = DataStandard.objects.get(id=data_standard_id)
            except DataStandard.DoesNotExist:
                raise serializers.ValidationError({'data_standard_id': 'Data standard not found'})
        
        # Calculate data_count based on selected_data_items
        selected_data_items = validated_data.get('selected_data_items', [])
        if selected_data_items and len(selected_data_items) > 0:
            # 如果选择了具体的数据条目，计算实际文件数量（处理目录遍历）
            validated_data['data_count'] = count_files_in_selected_items(selected_data_items, data_source)
        elif data_source:
            # 如果没有选择具体条目（全选），使用数据源的数据量
            validated_data['data_count'] = data_source.data_count if data_source.data_count else 0
        else:
            validated_data['data_count'] = 0
        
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
        
        data_source = instance.data_source
        if data_source_id is not None:
            from data_sources.models import DataSource
            try:
                data_source = DataSource.objects.get(id=data_source_id)
                validated_data['data_source'] = data_source
            except DataSource.DoesNotExist:
                raise serializers.ValidationError({'data_source_id': 'Data source not found'})
        
        if data_standard_id is not None:
            from data_standards.models import DataStandard
            try:
                validated_data['data_standard'] = DataStandard.objects.get(id=data_standard_id)
            except DataStandard.DoesNotExist:
                raise serializers.ValidationError({'data_standard_id': 'Data standard not found'})
        
        # Calculate data_count based on selected_data_items
        selected_data_items = validated_data.get('selected_data_items')
        if selected_data_items is not None:
            if selected_data_items and len(selected_data_items) > 0:
                # 如果选择了具体的数据条目，计算实际文件数量（处理目录遍历）
                validated_data['data_count'] = count_files_in_selected_items(selected_data_items, data_source)
            elif data_source:
                # 如果没有选择具体条目（全选），使用数据源的数据量
                validated_data['data_count'] = data_source.data_count if data_source.data_count else 0
            else:
                validated_data['data_count'] = 0
        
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
    data_source_connection_status = serializers.SerializerMethodField()
    data_source_data_count = serializers.SerializerMethodField()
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
            'data_source_connection_status',
            'data_source_data_count',
            'data_standard_id',
            'data_standard_name',
            'group',
            'group_display',
            'data_count',
            'selected_data_items',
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
        
        try:
            # 使用 get_decrypted_config() 获取解密后的配置（虽然我们只需要非敏感字段）
            # 这样可以确保即使某些字段被加密，我们也能正确访问非敏感字段
            connection_config = obj.data_source.get_decrypted_config() or {}
            storage_type = obj.data_source.storage_type
            
            # 根据不同的存储类型提取链接地址
            if storage_type == 'minio' or storage_type == 's3':
                endpoint = connection_config.get('endpoint', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if endpoint and bucket:
                    return f"{endpoint}/{bucket}"
                elif endpoint:
                    return endpoint
                elif bucket:
                    return f"bucket: {bucket}"
                return f"{storage_type.upper()}存储"
            elif storage_type == 'oss':
                endpoint = connection_config.get('endpoint', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if endpoint and bucket:
                    return f"{endpoint}/{bucket}"
                elif endpoint:
                    return endpoint
                elif bucket:
                    return f"bucket: {bucket}"
                return "阿里云OSS"
            elif storage_type == 'cos':
                region = connection_config.get('region', '') or ''
                bucket = connection_config.get('bucket', '') or ''
                if region and bucket:
                    return f"cos://{bucket}.cos.{region}.myqcloud.com"
                elif bucket:
                    return f"bucket: {bucket}"
                elif region:
                    return f"region: {region}"
                return "腾讯云COS"
            elif storage_type == 'mysql':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                database = connection_config.get('database', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    db_str = f"/{database}" if database else ""
                    return f"{host}{port_str}{db_str}"
                return "MySQL数据库"
            elif storage_type == 'postgresql':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                database = connection_config.get('database', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    db_str = f"/{database}" if database else ""
                    return f"{host}{port_str}{db_str}"
                return "PostgreSQL数据库"
            elif storage_type == 'sftp':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    return f"sftp://{host}{port_str}"
                return "SFTP服务器"
            elif storage_type == 'ftp':
                host = connection_config.get('host', '') or ''
                port = connection_config.get('port', '') or ''
                if host:
                    port_str = f":{port}" if port else ""
                    return f"ftp://{host}{port_str}"
                return "FTP服务器"
            elif storage_type == 'local':
                # 本地存储类型使用 server_path 字段（相对路径）
                path = connection_config.get('server_path', '') or connection_config.get('path', '') or ''
                if path:
                    return path
                return "服务器本地存储"
            elif storage_type == 'webdav':
                url = connection_config.get('url', '') or ''
                if url:
                    return url
                return "WebDAV服务器"
            elif storage_type == 'client':
                return "客户端上传"
            
            # 如果存储类型未知，尝试返回配置中的常见字段
            if connection_config:
                # 尝试常见的地址字段
                for field in ['url', 'endpoint', 'host', 'path', 'connection_string', 'address']:
                    value = connection_config.get(field, '') or ''
                    if value:
                        return str(value)
            
            # 如果都没有，至少返回存储类型
            storage_type_display_map = {
                'minio': 'MinIO对象存储',
                's3': 'AWS S3',
                'oss': '阿里云OSS',
                'cos': '腾讯云COS',
                'mysql': 'MySQL数据库',
                'postgresql': 'PostgreSQL数据库',
                'sftp': 'SFTP服务器',
                'ftp': 'FTP服务器',
                'local': '服务器本地存储',
                'webdav': 'WebDAV服务器',
                'client': '客户端上传',
            }
            return storage_type_display_map.get(storage_type, f'{storage_type}存储')
        except Exception as e:
            # 如果出现任何错误，至少返回存储类型信息
            try:
                storage_type = obj.data_source.storage_type
                storage_type_display_map = {
                    'minio': 'MinIO对象存储',
                    's3': 'AWS S3',
                    'oss': '阿里云OSS',
                    'cos': '腾讯云COS',
                    'mysql': 'MySQL数据库',
                    'postgresql': 'PostgreSQL数据库',
                    'sftp': 'SFTP服务器',
                    'ftp': 'FTP服务器',
                    'local': '服务器本地存储',
                    'webdav': 'WebDAV服务器',
                    'client': '客户端上传',
                }
                return storage_type_display_map.get(storage_type, f'{storage_type}存储')
            except:
                return None
    
    def get_data_source_connection_status(self, obj):
        """Get data source connection status"""
        if not obj.data_source:
            return None
        return obj.data_source.connection_status
    
    def get_data_source_data_count(self, obj):
        """Get data source data count"""
        if not obj.data_source:
            return None
        return obj.data_source.data_count
    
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

