"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
import mimetypes
from pathlib import Path
from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse, HttpResponseNotModified
from core.permissions import ViewClassPermission, all_permissions
from django.db.models import Q
from rest_framework.exceptions import ValidationError
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import DataSource, DataSourceFile
from .serializers import (
    DataSourceSerializer,
    DataSourceListSerializer,
    DataSourceTestConnectionSerializer,
    DataSourcePreviewSerializer,
    DataSourceFileSerializer,
)
from .utils import test_storage_connection, list_storage_files, scan_data_source_files, scan_data_source_files_async
from core.redis import start_job_async_or_sync

logger = logging.getLogger(__name__)


class DataSourceViewSet(viewsets.ModelViewSet):
    """ViewSet for DataSource CRUD operations"""
    
    queryset = DataSource.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DataSourceListSerializer
        return DataSourceSerializer
    
    def get_queryset(self):
        """Filter queryset based on user permissions and search"""
        queryset = DataSource.objects.all()
        
        # Search by name or code
        search = self.request.query_params.get('search', '')
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(code__icontains=search)
            )
        
        # Filter by storage type
        storage_type = self.request.query_params.get('storage_type', '')
        if storage_type:
            queryset = queryset.filter(storage_type=storage_type)
        
        # Filter by category
        category = self.request.query_params.get('category', '')
        if category:
            queryset = queryset.filter(category=category)
        
        # Filter by connection status
        connection_status = self.request.query_params.get('connection_status', '')
        if connection_status:
            queryset = queryset.filter(connection_status=connection_status)
        
        # Filter by enabled status if provided
        is_enabled = self.request.query_params.get('is_enabled')
        if is_enabled is not None:
            is_enabled_bool = is_enabled.lower() in ('true', '1', 'yes')
            queryset = queryset.filter(is_enabled=is_enabled_bool)
        
        # Filter by group if provided
        group = self.request.query_params.get('group', '')
        if group:
            queryset = queryset.filter(group=group)
        
        return queryset.order_by('-created_at')
    
    def _check_admin_permission(self, user):
        """检查用户是否有管理员或超级管理员权限"""
        if not user or not user.is_authenticated:
            return False
        
        # 超级管理员有所有权限
        if hasattr(user, 'role') and user.role and user.role.code == 'super_admin':
            return True
        
        # 管理员有角色管理和用户管理权限
        if hasattr(user, 'role') and user.role and user.role.code == 'admin':
            return True
        
        return False
    
    @extend_schema(
        summary='Test data source connection',
        description='Test connection to a data source',
        request=DataSourceTestConnectionSerializer,
        responses={200: OpenApiResponse(description='Connection test result')},
    )
    @action(detail=True, methods=['post'])
    def test_connection(self, request, pk=None):
        """Test connection to the data source"""
        data_source = self.get_object()
        result = data_source.test_connection()
        
        # 连接失败时，自动停用
        if not result.get('success') and data_source.is_enabled:
            data_source.is_enabled = False
            data_source.save(update_fields=['is_enabled'])
        
        if result.get('success'):
            return Response({
                'success': True,
                'message': result.get('message', '连接成功'),
                'connection_status': data_source.connection_status,
                'is_enabled': data_source.is_enabled,
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'success': False,
                'error': result.get('error', '连接失败'),
                'connection_status': data_source.connection_status,
                'is_enabled': data_source.is_enabled,
            }, status=status.HTTP_400_BAD_REQUEST)
    
    @extend_schema(
        summary='Enable data source',
        description='Enable a data source (only if connection test passed). This will start an async scan of files.',
        responses={200: OpenApiResponse(description='Enable result')},
    )
    @action(detail=True, methods=['post'])
    def enable(self, request, pk=None):
        """Enable data source - only allowed if connection test passed
        
        When enabling a data source:
        1. Check permissions and connection status
        2. Set status to SCANNING
        3. Start async task to scan all files from storage (recursively)
        4. Async task will store file information in DataSourceFile table
        5. Async task will update data_count and set status to ENABLED when complete
        
        The scan process is asynchronous. Users should refresh to check status.
        """
        data_source = self.get_object()
        
        # 检查权限：创建者或管理员可以启用/停用
        is_creator = data_source.created_by == request.user
        is_admin = self._check_admin_permission(request.user)
        
        if not is_creator and not is_admin:
            return Response(
                {'error': '只有创建者可以启用或停用数据源'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # 检查连接状态：只有连接测试通过才能启用
        if data_source.connection_status != DataSource.ConnectionStatus.SUCCESS:
            return Response(
                {'error': '只有连接测试通过后才能启用数据源'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 检查是否已经在扫描中
        if data_source.enable_status == DataSource.EnableStatus.SCANNING:
            return Response(
                {'error': '数据源正在扫描中，请勿重复启用'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 检查存储类型和数据类型是否支持
        # 目前只支持文件类的数据源（local和minio存储类型）
        if data_source.storage_type not in ['local', 'minio']:
            return Response(
                {'error': f'不支持的存储类型: {data_source.get_storage_type_display()}。目前仅支持服务器文件存储和MinIO分布式存储'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        try:
            # 设置状态为扫描中
            data_source.enable_status = DataSource.EnableStatus.SCANNING
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])
            
            # 启动异步扫描任务
            logger.info(f'启动异步扫描任务: {data_source.name} (ID: {data_source.id})')
            start_job_async_or_sync(
                scan_data_source_files_async,
                data_source.id,
                queue_name='default',
                job_timeout=3600 * 2,  # 2 hours timeout for large scans
                redis=True
            )
            
            return Response({
                'success': True,
                'message': '数据源启用中，正在扫描文件...',
                'enable_status': DataSource.EnableStatus.SCANNING,
                'is_enabled': False,
            }, status=status.HTTP_200_OK)
            
        except Exception as e:
            logger.error(f'启用数据源失败: {e}', exc_info=True)
            # 如果启动失败，恢复状态
            try:
                data_source.enable_status = DataSource.EnableStatus.DISABLED
                data_source.is_enabled = False
                data_source.save(update_fields=['enable_status', 'is_enabled'])
            except Exception:
                pass
            
            return Response(
                {
                    'success': False,
                    'error': f'启用数据源失败: {str(e)}',
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        summary='Disable data source',
        description='Disable a data source. If scanning, this will stop the scan.',
        responses={200: OpenApiResponse(description='Disable result')},
    )
    @action(detail=True, methods=['post'])
    def disable(self, request, pk=None):
        """Disable data source
        
        If the data source is currently scanning, this will stop the scan
        and set status to DISABLED. Data source files are not deleted.
        """
        data_source = self.get_object()
        
        # 检查权限：创建者或管理员可以启用/停用
        is_creator = data_source.created_by == request.user
        is_admin = self._check_admin_permission(request.user)
        
        if not is_creator and not is_admin:
            return Response(
                {'error': '只有创建者可以启用或停用数据源'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # 如果正在扫描中，停止扫描并设置为已停用
        was_scanning = data_source.enable_status == DataSource.EnableStatus.SCANNING
        
        data_source.enable_status = DataSource.EnableStatus.DISABLED
        data_source.is_enabled = False
        data_source.save(update_fields=['enable_status', 'is_enabled'])
        
        message = '数据源已停用'
        if was_scanning:
            message = '数据源已停用，扫描已终止'
            logger.info(f'数据源 {data_source.id} 扫描被用户终止')
        
        return Response({
            'success': True,
            'message': message,
            'enable_status': DataSource.EnableStatus.DISABLED,
            'is_enabled': False,
        }, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Preview files from data source',
        description='Preview files available in the data source',
        parameters=[
            OpenApiParameter(name='limit', type=int, description='Maximum number of files to return', required=False),
        ],
        responses={200: DataSourceFileSerializer(many=True)},
    )
    @action(detail=True, methods=['get'])
    def preview_files(self, request, pk=None):
        """Preview files from the data source"""
        data_source = self.get_object()
        limit = int(request.query_params.get('limit', 100))
        
        result = list_storage_files(data_source, limit=limit)
        
        if result.get('success'):
            files = result.get('files', [])
            serializer = DataSourceFileSerializer(files, many=True)
            return Response({
                'success': True,
                'files': serializer.data,
                'total': result.get('total', len(files)),
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'success': False,
                'error': result.get('error', '获取文件列表失败'),
                'files': [],
            }, status=status.HTTP_400_BAD_REQUEST)
    
    @extend_schema(
        summary='Batch test connections',
        description='Test connections for multiple data sources',
        request={'type': 'object', 'properties': {'ids': {'type': 'array', 'items': {'type': 'integer'}}}},
        responses={200: OpenApiResponse(description='Batch test results')},
    )
    @action(detail=False, methods=['post'])
    def batch_test_connection(self, request):
        """Batch test connections for multiple data sources"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': '请提供数据源ID列表'}, status=status.HTTP_400_BAD_REQUEST)
        
        results = []
        for data_source_id in ids:
            try:
                data_source = DataSource.objects.get(id=data_source_id)
                result = data_source.test_connection()
                results.append({
                    'id': data_source_id,
                    'name': data_source.name,
                    'success': result.get('success', False),
                    'message': result.get('message', ''),
                    'error': result.get('error', ''),
                })
            except DataSource.DoesNotExist:
                results.append({
                    'id': data_source_id,
                    'success': False,
                    'error': '数据源不存在',
                })
        
        return Response({'results': results}, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Batch delete data sources',
        description='Delete multiple data sources',
        request={'type': 'object', 'properties': {'ids': {'type': 'array', 'items': {'type': 'integer'}}}},
        responses={200: OpenApiResponse(description='Delete results')},
    )
    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch delete data sources"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': '请提供数据源ID列表'}, status=status.HTTP_400_BAD_REQUEST)
        
        deleted_count = DataSource.objects.filter(id__in=ids).delete()[0]
        return Response({
            'success': True,
            'deleted_count': deleted_count,
            'message': f'成功删除 {deleted_count} 个数据源',
        }, status=status.HTTP_200_OK)


class LocalStorageBrowserAPI(APIView):
    """API for browsing local storage directories and files"""
    
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    
    def _get_absolute_path(self, relative_path=''):
        """Get absolute path from relative path, ensuring it's under DATA_ROOT_DIR"""
        data_root = getattr(settings, 'DATA_ROOT_DIR', None)
        if not data_root:
            raise ValidationError('DATA_ROOT_DIR 未配置')
        
        data_root = Path(data_root).resolve()
        if relative_path:
            # Join and resolve to prevent directory traversal
            full_path = (data_root / relative_path).resolve()
            # Ensure the resolved path is still under data_root
            if not str(full_path).startswith(str(data_root)):
                raise ValidationError('路径超出数据根目录范围')
            return full_path
        return data_root
    
    @extend_schema(
        summary='Browse local storage directory',
        description='Browse directories and files in local storage',
        parameters=[
            OpenApiParameter(name='path', type=str, description='Relative path from data root', required=False),
        ],
        responses={200: OpenApiResponse(description='Directory and file list')},
    )
    def get(self, request):
        """Browse directory and file list"""
        relative_path = request.query_params.get('path', '')
        
        try:
            abs_path = self._get_absolute_path(relative_path)
            
            if not abs_path.exists():
                return Response({
                    'success': False,
                    'error': '路径不存在',
                }, status=status.HTTP_404_NOT_FOUND)
            
            if not abs_path.is_dir():
                return Response({
                    'success': False,
                    'error': '路径不是目录',
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # List directories and files
            directories = []
            files = []
            
            try:
                for item in sorted(abs_path.iterdir()):
                    try:
                        stat = item.stat()
                        # Build relative path for file access
                        item_relative_path = str(Path(relative_path) / item.name) if relative_path else item.name
                        item_info = {
                            'name': item.name,
                            'type': 'directory' if item.is_dir() else 'file',
                            'size': stat.st_size if item.is_file() else 0,
                            'last_modified': stat.st_mtime,
                            'relative_path': item_relative_path,  # Add relative_path for file preview
                        }
                        if item.is_dir():
                            directories.append(item_info)
                        else:
                            files.append(item_info)
                    except (OSError, PermissionError):
                        # Skip items we can't access
                        continue
            except PermissionError:
                return Response({
                    'success': False,
                    'error': '没有权限访问该目录',
                }, status=status.HTTP_403_FORBIDDEN)
            
            return Response({
                'success': True,
                'path': relative_path,
                'directories': directories,
                'files': files,
            }, status=status.HTTP_200_OK)
        except ValidationError as e:
            return Response({
                'success': False,
                'error': str(e),
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f'Failed to browse directory: {e}', exc_info=True)
            return Response({
                'success': False,
                'error': f'浏览目录失败: {str(e)}',
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class LocalStorageFilePreviewAPI(APIView):
    """API for previewing and downloading files from local storage
    
    This API provides file access service for server file storage, supporting:
    - Image preview for annotation tasks
    - File download
    - Proper caching headers for performance
    """
    
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    
    def _get_absolute_path(self, relative_path):
        """Get absolute path from relative path, ensuring it's under DATA_ROOT_DIR"""
        data_root = getattr(settings, 'DATA_ROOT_DIR', None)
        if not data_root:
            raise ValidationError('DATA_ROOT_DIR 未配置')
        
        data_root = Path(data_root).resolve()
        if not relative_path:
            raise ValidationError('文件路径不能为空')
        
        # Join and resolve to prevent directory traversal
        full_path = (data_root / relative_path).resolve()
        # Ensure the resolved path is still under data_root
        if not str(full_path).startswith(str(data_root)):
            raise ValidationError('路径超出数据根目录范围')
        
        return full_path
    
    def _get_content_type(self, file_path):
        """Determine content type based on file extension"""
        file_ext = file_path.suffix.lower()
        
        # Image types
        image_types = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.bmp': 'image/bmp',
            '.webp': 'image/webp',
            '.svg': 'image/svg+xml',
            '.tiff': 'image/tiff',
            '.tif': 'image/tiff',
            '.ico': 'image/x-icon',
            '.heic': 'image/heic',
            '.heif': 'image/heif',
        }
        
        if file_ext in image_types:
            return image_types[file_ext]
        
        # Text types
        text_types = {
            '.txt': 'text/plain; charset=utf-8',
            '.log': 'text/plain; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
            '.xml': 'application/xml; charset=utf-8',
            '.csv': 'text/csv; charset=utf-8',
            '.md': 'text/markdown; charset=utf-8',
            '.html': 'text/html; charset=utf-8',
            '.htm': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
        }
        
        if file_ext in text_types:
            return text_types[file_ext]
        
        # Try mimetypes module as fallback
        content_type, _ = mimetypes.guess_type(str(file_path))
        return content_type or 'application/octet-stream'
    
    def _is_image_file(self, file_path):
        """Check if file is an image based on extension"""
        image_extensions = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', 
                           '.svg', '.tiff', '.tif', '.ico', '.heic', '.heif'}
        return file_path.suffix.lower() in image_extensions
    
    def _build_etag(self, stat_result):
        """Build ETag for caching"""
        mtime_ns = getattr(stat_result, 'st_mtime_ns', int(stat_result.st_mtime * 1_000_000_000))
        return f'W/"{mtime_ns:x}-{stat_result.st_size:x}"'
    
    def _check_if_none_match(self, request, etag):
        """Check if client's cached version is still valid"""
        if_none_match = request.META.get('HTTP_IF_NONE_MATCH', '')
        if if_none_match and if_none_match == etag:
            return True
        return False
    
    @extend_schema(
        summary='Preview or download file from server file storage',
        description='Preview or download a file from server file storage. '
                    'This API is used for image preview in annotation tasks and general file access.',
        parameters=[
            OpenApiParameter(
                name='path', 
                type=str, 
                description='Relative path to file from data root directory', 
                required=True
            ),
            OpenApiParameter(
                name='download', 
                type=bool, 
                description='Download file instead of preview (force download)', 
                required=False
            ),
        ],
        responses={
            200: OpenApiResponse(description='File content with appropriate content-type'),
            304: OpenApiResponse(description='Not modified (cached version is valid)'),
            404: OpenApiResponse(description='File not found'),
        },
    )
    def get(self, request):
        """Preview or download file from server file storage
        
        This endpoint provides file access service for:
        - Image preview in data source configuration
        - Image access during annotation tasks
        - General file download
        
        Supports proper caching with ETag headers for performance.
        """
        relative_path = request.query_params.get('path', '')
        download = request.query_params.get('download', 'false').lower() == 'true'
        
        try:
            abs_path = self._get_absolute_path(relative_path)
            
            if not abs_path.exists():
                raise Http404('文件不存在')
            
            if not abs_path.is_file():
                return Response({
                    'success': False,
                    'error': '路径不是文件',
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Get file stats for ETag and size check
            stat_result = abs_path.stat()
            file_size = stat_result.st_size
            
            # Build ETag for caching
            etag = self._build_etag(stat_result)
            
            # Check if client has valid cached version
            if self._check_if_none_match(request, etag):
                response = HttpResponseNotModified()
                response['ETag'] = etag
                return response
            
            # Determine content type
            content_type = self._get_content_type(abs_path)
            is_image = self._is_image_file(abs_path)
            
            # For images, always use FileResponse for better performance
            # For large files (>10MB) or download requests, force download
            max_preview_size = 10 * 1024 * 1024  # 10MB
            
            if download:
                # Force download
                response = FileResponse(
                    open(abs_path, 'rb'),
                    as_attachment=True,
                    filename=abs_path.name,
                    content_type=content_type,
                )
            elif is_image or file_size > max_preview_size:
                # For images or large files, use FileResponse (streaming)
                response = FileResponse(
                    open(abs_path, 'rb'),
                    content_type=content_type,
                )
                response['Content-Disposition'] = f'inline; filename="{abs_path.name}"'
            else:
                # For small text files, read into memory
                with open(abs_path, 'rb') as f:
                    content = f.read()
                
                # Try to decode text files as UTF-8
                if content_type.startswith('text/') or 'json' in content_type or 'xml' in content_type:
                    try:
                        content = content.decode('utf-8')
                        response = HttpResponse(content, content_type=content_type)
                    except UnicodeDecodeError:
                        # If UTF-8 fails, return as binary
                        response = HttpResponse(content, content_type=content_type)
                else:
                    response = HttpResponse(content, content_type=content_type)
            
            # Set caching headers for better performance
            response['ETag'] = etag
            response['Cache-Control'] = 'public, max-age=3600'  # Cache for 1 hour
            response['Content-Length'] = str(file_size)
            
            # Add CORS headers if needed (for cross-origin image access in annotation)
            # This allows images to be loaded in iframes or cross-origin contexts
            response['Access-Control-Allow-Origin'] = '*'
            response['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'If-None-Match, Range'
            
            return response
            
        except Http404:
            raise
        except ValidationError as e:
            return Response({
                'success': False,
                'error': str(e),
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f'Failed to preview file: {e}', exc_info=True)
            return Response({
                'success': False,
                'error': f'预览文件失败: {str(e)}',
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

