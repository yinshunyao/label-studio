"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
from rest_framework import serializers
from .models import Dataset, DatasetTask, DatasetFile
from .utils import count_files_in_selected_items

logger = logging.getLogger(__name__)


def _get_project_template_meta(project):
    if not project:
        return {'template_id': None, 'template_category': None}
    config = project.task_config or project.task_config_draft or {}
    return {
        'template_id': config.get('template_id') or None,
        'template_category': config.get('template_category') or None,
    }


def _get_data_structure_display(data_source):
    if not data_source:
        return None
    data_structure = getattr(data_source, 'data_structure', None)
    mapping = {
        'structured': '结构化数据',
        'media': '媒体文件',
        'time_series': '时间序列',
        'time_series_multi': '时间序列（多个）',
        'text_info': '文本信息',
    }
    if data_structure:
        return mapping.get(data_structure, data_structure)
    # 兼容历史数据：未配置 data_structure 时回退到 category 展示
    category = getattr(data_source, 'category', None)
    category_map = {
        'image': '图像',
        'text': '文本',
        'audio': '音频',
        'video': '视频',
        'table': '表格',
        'point_cloud': '点云',
        'structure': '结构化数据',
    }
    return category_map.get(category, category)


def _copy_data_source_files_to_dataset_files(dataset, data_source, selected_data_items):
    """Copy selected files from data_source_files to dataset_files
    
    Args:
        dataset: Dataset instance
        data_source: DataSource instance
        selected_data_items: List of selected items with 'relative_path' and 'type'
    """
    from data_sources.models import DataSourceFile
    
    # Check if data source has file records
    has_file_records = DataSourceFile.objects.filter(data_source=data_source).exists()
    
    files_to_create = []
    
    for item in selected_data_items:
        if not isinstance(item, dict):
            continue
            
        relative_path = item.get('relative_path', '')
        item_type = item.get('type', 'file')
        
        if item_type == 'file' and relative_path:
            # Single file
            if has_file_records:
                # Get file from DataSourceFile
                # relative_path from selected_data_items could be:
                # 1. Formatted path (local-storage://...)
                # 2. Original path from preview (just filename or relative path)
                
                # Try to find by the provided relative_path (could be formatted or not)
                file_record = DataSourceFile.objects.filter(
                    data_source=data_source,
                    relative_path=relative_path
                ).first()
                
                # If not found and relative_path doesn't start with local-storage://,
                # try to find by matching the filename or constructing the path
                if not file_record and not relative_path.startswith('local-storage://'):
                    # Try to find by filename (extract filename from path)
                    from pathlib import Path
                    filename = Path(relative_path).name
                    # Search for files that end with this filename
                    file_records = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__endswith=filename
                    )
                    if file_records.count() == 1:
                        file_record = file_records.first()
                
                if file_record:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = file_record.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        # Try to format it based on storage type
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            # For local storage, use the path as is with prefix
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type == 'client':
                            # For client, format as data-sources/{id}/{path}
                            formatted_path = f"local-storage://data-sources/{data_source.id}/{formatted_path}"
                    
                    files_to_create.append(
                        DatasetFile(
                            dataset=dataset,
                            file_type=file_record.file_type,
                            relative_path=formatted_path
                        )
                    )
            else:
                # No file records, extract file type from path
                import os
                _, ext = os.path.splitext(relative_path)
                file_type = ext.lstrip('.') if ext else 'unknown'
                
                # Format: local-storage://data-sources/{data_source_id}/{relative_path}
                formatted_path = f"local-storage://data-sources/{data_source.id}/{relative_path}"
                files_to_create.append(
                    DatasetFile(
                        dataset=dataset,
                        file_type=file_type,
                        relative_path=formatted_path
                    )
                )
        elif item_type == 'directory' and relative_path:
            # Directory - get all files in the directory
            if has_file_records:
                # Normalize directory path
                dir_path = relative_path.rstrip('/')
                
                # Try to find files in this directory
                # The directory path could be formatted or not
                if dir_path.startswith('local-storage://'):
                    # Already formatted, use as is
                    search_path = dir_path + '/' if dir_path else ''
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=search_path
                    )
                else:
                    # Not formatted, try both formatted and original
                    # For local storage, directory path should be formatted as local-storage://{dir_path}
                    # For client, directory path should be formatted as local-storage://data-sources/{id}/{dir_path}
                    config = data_source.get_decrypted_config()
                    storage_type = data_source.storage_type
                    
                    if storage_type == 'local':
                        formatted_dir_path = f"local-storage://{dir_path}/"
                    elif storage_type == 'client':
                        formatted_dir_path = f"local-storage://data-sources/{data_source.id}/{dir_path}/"
                    else:
                        formatted_dir_path = f"{dir_path}/"
                    
                    # Try formatted path first
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=formatted_dir_path
                    )
                    # Also try original path for backward compatibility
                    original_dir_path = dir_path + '/' if dir_path else ''
                    dir_files_original = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=original_dir_path
                    )
                    # Combine and deduplicate
                    dir_files = (dir_files | dir_files_original).distinct()
                
                for dir_file in dir_files:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = dir_file.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type == 'client':
                            formatted_path = f"local-storage://data-sources/{data_source.id}/{formatted_path}"
                    
                    files_to_create.append(
                        DatasetFile(
                            dataset=dataset,
                            file_type=dir_file.file_type,
                            relative_path=formatted_path
                        )
                    )
            else:
                # No file records, can't process directory
                logger.warning(
                    f'Cannot copy directory {relative_path} to dataset {dataset.id}: '
                    f'data source {data_source.id} has no file records. '
                    f'Data source may need to be scanned first.'
                )
    
    # Bulk create dataset files
    if files_to_create:
        DatasetFile.objects.bulk_create(files_to_create, ignore_conflicts=True)
        logger.info(f'Copied {len(files_to_create)} files to dataset {dataset.id}')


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
    source_project = serializers.SerializerMethodField()
    data_source_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    data_standard_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    source_project_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = Dataset
        fields = [
            'id',
            'name',
            'quality_score',
            'accuracy_score',
            'source_type',
            'protocol_type',
            'status',
            'offline_format',
            'offline_zip',
            'import_error',
            'source_project_id',
            'source_project',
            'business_scenario_ids',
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
            'is_deleted',
            'deleted_at',
            'deleted_by',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by', 'group', 'is_deleted', 'deleted_at', 'deleted_by']
    
    def get_data_source(self, obj):
        """Get data source object (含业务场景ID，供前端展示场景标签)"""
        if obj.data_source:
            return {
                'id': obj.data_source.id,
                'name': obj.data_source.name,
                'business_scenario_ids': getattr(
                    obj.data_source, 'business_scenario_ids', None
                ) or [],
            }
        return None
    
    def get_data_source_name(self, obj):
        """Get data source name"""
        return obj.data_source.name if obj.data_source else None
    
    def get_data_source_category(self, obj):
        """Get data source data-structure display name"""
        return _get_data_structure_display(obj.data_source)
    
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

    def get_source_project(self, obj):
        if not obj.source_project:
            return None
        template_meta = _get_project_template_meta(obj.source_project)
        return {
            'id': obj.source_project.id,
            'title': obj.source_project.title,
            'project_status': obj.source_project.project_status,
            'template_id': template_meta.get('template_id'),
            'template_category': template_meta.get('template_category'),
        }
    
    def create(self, validated_data):
        """Create dataset with current user as creator"""
        validated_data['created_by'] = self.context['request'].user
        
        # Handle data_source_id and data_standard_id from request data
        data_source_id = self.initial_data.get('data_source_id')
        data_standard_id = self.initial_data.get('data_standard_id')
        source_project_id = self.initial_data.get('source_project_id')
        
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

        if source_project_id:
            from projects.models import Project
            try:
                validated_data['source_project'] = Project.objects.get(id=source_project_id)
            except Project.DoesNotExist:
                raise serializers.ValidationError({'source_project_id': 'Source project not found'})
        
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
        
        # Copy selected files from data_source_files to dataset_files
        if data_source and selected_data_items:
            _copy_data_source_files_to_dataset_files(instance, data_source, selected_data_items)
        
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
        source_project_id = self.initial_data.get('source_project_id')
        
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

        if source_project_id is not None:
            if source_project_id in ('', None):
                validated_data['source_project'] = None
            else:
                from projects.models import Project
                try:
                    validated_data['source_project'] = Project.objects.get(id=source_project_id)
                except Project.DoesNotExist:
                    raise serializers.ValidationError({'source_project_id': 'Source project not found'})
        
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
        
        # Update dataset files if selected_data_items changed
        if selected_data_items is not None and data_source:
            # Delete existing dataset files
            instance.files.all().delete()
            # Copy selected files from data_source_files to dataset_files
            if selected_data_items:
                _copy_data_source_files_to_dataset_files(instance, data_source, selected_data_items)
        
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
    source_project = serializers.SerializerMethodField()

    class Meta:
        model = Dataset
        fields = [
            'id',
            'name',
            'quality_score',
            'accuracy_score',
            'source_type',
            'protocol_type',
            'status',
            'offline_format',
            'offline_zip',
            'import_error',
            'source_project',
            'business_scenario_ids',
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
            'is_deleted',
        ]
    
    def get_data_source_name(self, obj):
        """Get data source name"""
        return obj.data_source.name if obj.data_source else None
    
    def get_data_source_category(self, obj):
        """Get data source data-structure display name"""
        return _get_data_structure_display(obj.data_source)
    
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

    def get_source_project(self, obj):
        if not obj.source_project:
            return None
        template_meta = _get_project_template_meta(obj.source_project)
        return {
            'id': obj.source_project.id,
            'title': obj.source_project.title,
            'project_status': obj.source_project.project_status,
            'template_id': template_meta.get('template_id'),
            'template_category': template_meta.get('template_category'),
        }

