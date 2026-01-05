"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
from core.permissions import ViewClassPermission, all_permissions
from django.db.models import Q
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import DataSource
from .serializers import (
    DataSourceSerializer,
    DataSourceListSerializer,
    DataSourceTestConnectionSerializer,
    DataSourcePreviewSerializer,
    DataSourceFileSerializer,
)
from .utils import test_storage_connection, list_storage_files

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
        
        return queryset.order_by('-created_at')
    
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
        
        if result.get('success'):
            return Response({
                'success': True,
                'message': result.get('message', '连接成功'),
                'connection_status': data_source.connection_status,
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'success': False,
                'error': result.get('error', '连接失败'),
                'connection_status': data_source.connection_status,
            }, status=status.HTTP_400_BAD_REQUEST)
    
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

