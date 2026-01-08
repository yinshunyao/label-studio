"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
from django.db.models import Q
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from core.permissions import ViewClassPermission, all_permissions
from .models import DataStandard, StandardSeries, StandardItem
from .serializers import (
    DataStandardSerializer,
    DataStandardListSerializer,
    StandardSeriesSerializer,
    StandardItemSerializer,
)

logger = logging.getLogger(__name__)


class DataStandardViewSet(viewsets.ModelViewSet):
    """ViewSet for DataStandard CRUD operations"""
    
    queryset = DataStandard.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DataStandardListSerializer
        return DataStandardSerializer
    
    def get_queryset(self):
        """Filter queryset based on search and filters"""
        queryset = DataStandard.objects.all()
        
        # Search by name
        search = self.request.query_params.get('search', '')
        if search:
            queryset = queryset.filter(name__icontains=search)
        
        # Filter by status
        status_filter = self.request.query_params.get('status', '')
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        
        # Filter by category
        category_filter = self.request.query_params.get('category', '')
        if category_filter:
            queryset = queryset.filter(category=category_filter)
        
        return queryset.order_by('-created_at')
    
    def create(self, request, *args, **kwargs):
        """Create a new data standard"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        # Handle series data if provided
        series_data = request.data.get('series', [])
        
        instance = serializer.save()
        
        # Create series if provided
        if series_data:
            for series_item in series_data:
                StandardSeries.objects.create(
                    data_standard=instance,
                    english_name=series_item.get('english_name', ''),
                    chinese_name=series_item.get('chinese_name', ''),
                    series_type=series_item.get('series_type', 'standard'),
                    data_type=series_item.get('data_type', 'string'),
                    length=series_item.get('length'),
                    precision=series_item.get('precision'),
                    allow_null=series_item.get('allow_null', False),
                    description=series_item.get('description', ''),
                    enum_values=series_item.get('enum_values', ''),
                    created_by=request.user if request.user.is_authenticated else None,
                )
        
        return Response(DataStandardSerializer(instance).data, status=status.HTTP_201_CREATED)
    
    def update(self, request, *args, **kwargs):
        """Update a data standard"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        
        # Handle series data if provided
        series_data = request.data.get('series', None)
        
        instance = serializer.save()
        
        # Update series if provided
        if series_data is not None:
            # Get existing series IDs (convert to set of ints)
            existing_series_ids = set(int(id) for id in instance.series.values_list('id', flat=True))
            incoming_series_ids = set()
            
            # Update or create series
            for series_item in series_data:
                series_id = series_item.get('id')
                # Convert to int if it's a string or number, and ensure it's a valid database ID
                if series_id:
                    try:
                        series_id = int(series_id)
                        # Only use if it's a reasonable database ID (not a temporary timestamp)
                        if series_id > 1000000000000:  # Likely a temporary ID from Date.now()
                            series_id = None
                    except (ValueError, TypeError):
                        series_id = None
                
                if series_id and series_id in existing_series_ids:
                    # Update existing series
                    incoming_series_ids.add(series_id)
                    series_obj = StandardSeries.objects.get(id=series_id, data_standard=instance)
                    series_obj.english_name = series_item.get('english_name', '')
                    series_obj.chinese_name = series_item.get('chinese_name', '')
                    series_obj.series_type = series_item.get('series_type', 'standard')
                    series_obj.data_type = series_item.get('data_type', 'string')
                    series_obj.length = series_item.get('length')
                    series_obj.precision = series_item.get('precision')
                    series_obj.allow_null = series_item.get('allow_null', False)
                    series_obj.description = series_item.get('description', '')
                    series_obj.enum_values = series_item.get('enum_values', '')
                    series_obj.save()
                else:
                    # Create new series
                    new_series = StandardSeries.objects.create(
                        data_standard=instance,
                        english_name=series_item.get('english_name', ''),
                        chinese_name=series_item.get('chinese_name', ''),
                        series_type=series_item.get('series_type', 'standard'),
                        data_type=series_item.get('data_type', 'string'),
                        length=series_item.get('length'),
                        precision=series_item.get('precision'),
                        allow_null=series_item.get('allow_null', False),
                        description=series_item.get('description', ''),
                        enum_values=series_item.get('enum_values', ''),
                        created_by=request.user if request.user.is_authenticated else None,
                    )
                    incoming_series_ids.add(new_series.id)
            
            # Delete series that are not in the incoming data
            series_to_delete = existing_series_ids - incoming_series_ids
            if series_to_delete:
                StandardSeries.objects.filter(id__in=series_to_delete, data_standard=instance).delete()
            
            # Refresh instance from database to get updated series with correct IDs
            # Force reload series relationship to get correct IDs
            instance = DataStandard.objects.prefetch_related('series').get(pk=instance.pk)
        
        return Response(DataStandardSerializer(instance).data)
    
    def partial_update(self, request, *args, **kwargs):
        """Partially update a data standard"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        
        # Handle series data if provided
        series_data = request.data.get('series', None)
        
        instance = serializer.save()
        
        # Update series if provided
        if series_data is not None:
            # Get existing series IDs (convert to set of ints)
            existing_series_ids = set(int(id) for id in instance.series.values_list('id', flat=True))
            incoming_series_ids = set()
            
            # Update or create series
            for series_item in series_data:
                series_id = series_item.get('id')
                # Convert to int if it's a string or number
                if series_id:
                    try:
                        series_id = int(series_id)
                    except (ValueError, TypeError):
                        series_id = None
                
                if series_id and series_id in existing_series_ids:
                    # Update existing series
                    incoming_series_ids.add(series_id)
                    series_obj = StandardSeries.objects.get(id=series_id, data_standard=instance)
                    series_obj.english_name = series_item.get('english_name', '')
                    series_obj.chinese_name = series_item.get('chinese_name', '')
                    series_obj.series_type = series_item.get('series_type', 'standard')
                    series_obj.data_type = series_item.get('data_type', 'string')
                    series_obj.length = series_item.get('length')
                    series_obj.precision = series_item.get('precision')
                    series_obj.allow_null = series_item.get('allow_null', False)
                    series_obj.description = series_item.get('description', '')
                    series_obj.enum_values = series_item.get('enum_values', '')
                    series_obj.save()
                else:
                    # Create new series
                    new_series = StandardSeries.objects.create(
                        data_standard=instance,
                        english_name=series_item.get('english_name', ''),
                        chinese_name=series_item.get('chinese_name', ''),
                        series_type=series_item.get('series_type', 'standard'),
                        data_type=series_item.get('data_type', 'string'),
                        length=series_item.get('length'),
                        precision=series_item.get('precision'),
                        allow_null=series_item.get('allow_null', False),
                        description=series_item.get('description', ''),
                        enum_values=series_item.get('enum_values', ''),
                        created_by=request.user if request.user.is_authenticated else None,
                    )
                    incoming_series_ids.add(new_series.id)
            
            # Delete series that are not in the incoming data
            series_to_delete = existing_series_ids - incoming_series_ids
            if series_to_delete:
                StandardSeries.objects.filter(id__in=series_to_delete, data_standard=instance).delete()
            
            # Refresh instance from database to get updated series with correct IDs
            # Force reload series relationship to get correct IDs
            instance = DataStandard.objects.prefetch_related('series').get(pk=instance.pk)
        
        return Response(DataStandardSerializer(instance).data)
    
    @action(detail=True, methods=['post'])
    def save_draft(self, request, pk=None):
        """Save data standard as draft"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        
        # Force status to draft
        instance = serializer.save(status=DataStandard.Status.DRAFT)
        
        # Handle series data if provided
        series_data = request.data.get('series', None)
        if series_data is not None:
            # Get existing series IDs (convert to set of ints)
            existing_series_ids = set(int(id) for id in instance.series.values_list('id', flat=True))
            incoming_series_ids = set()
            
            # Update or create series
            for series_item in series_data:
                series_id = series_item.get('id')
                # Convert to int if it's a string or number, and ensure it's a valid database ID
                if series_id:
                    try:
                        series_id = int(series_id)
                        # Only use if it's a reasonable database ID (not a temporary timestamp)
                        if series_id > 1000000000000:  # Likely a temporary ID from Date.now()
                            series_id = None
                    except (ValueError, TypeError):
                        series_id = None
                
                if series_id and series_id in existing_series_ids:
                    # Update existing series
                    incoming_series_ids.add(series_id)
                    series_obj = StandardSeries.objects.get(id=series_id, data_standard=instance)
                    series_obj.english_name = series_item.get('english_name', '')
                    series_obj.chinese_name = series_item.get('chinese_name', '')
                    series_obj.series_type = series_item.get('series_type', 'standard')
                    series_obj.data_type = series_item.get('data_type', 'string')
                    series_obj.length = series_item.get('length')
                    series_obj.precision = series_item.get('precision')
                    series_obj.allow_null = series_item.get('allow_null', False)
                    series_obj.description = series_item.get('description', '')
                    series_obj.enum_values = series_item.get('enum_values', '')
                    series_obj.save()
                else:
                    # Create new series
                    new_series = StandardSeries.objects.create(
                        data_standard=instance,
                        english_name=series_item.get('english_name', ''),
                        chinese_name=series_item.get('chinese_name', ''),
                        series_type=series_item.get('series_type', 'standard'),
                        data_type=series_item.get('data_type', 'string'),
                        length=series_item.get('length'),
                        precision=series_item.get('precision'),
                        allow_null=series_item.get('allow_null', False),
                        description=series_item.get('description', ''),
                        enum_values=series_item.get('enum_values', ''),
                        created_by=request.user if request.user.is_authenticated else None,
                    )
                    incoming_series_ids.add(new_series.id)
            
            # Delete series that are not in the incoming data
            series_to_delete = existing_series_ids - incoming_series_ids
            if series_to_delete:
                StandardSeries.objects.filter(id__in=series_to_delete, data_standard=instance).delete()
            
            # Refresh instance from database to get updated series with correct IDs
            # Force reload series relationship to get correct IDs
            instance = DataStandard.objects.prefetch_related('series').get(pk=instance.pk)
        
        return Response(DataStandardSerializer(instance).data)
    
    @action(detail=True, methods=['get'])
    def related_datasets(self, request, pk=None):
        """Get related datasets for a data standard"""
        instance = self.get_object()
        datasets = instance.datasets.all()
        
        # Format response
        results = []
        for dataset in datasets:
            results.append({
                'id': dataset.id,
                'name': dataset.name,
                'quality_score': dataset.quality_score,
                'data_count': dataset.data_count,
            })
        
        return Response({
            'results': results,
            'count': len(results),
        })
    
    @action(detail=True, methods=['get'], url_path='series')
    def series_list(self, request, pk=None):
        """Get series list for a data standard"""
        instance = self.get_object()
        series = instance.series.all()
        serializer = StandardSeriesSerializer(series, many=True)
        return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_standard_series_list(request, standardId):
    """Get series list for a data standard (standalone view for custom URL pattern)"""
    try:
        instance = DataStandard.objects.get(pk=standardId)
    except DataStandard.DoesNotExist:
        return Response({'error': 'Data standard not found'}, status=status.HTTP_404_NOT_FOUND)
    
    series = instance.series.all()
    serializer = StandardSeriesSerializer(series, many=True)
    return Response(serializer.data)




class StandardItemViewSet(viewsets.ModelViewSet):
    """ViewSet for StandardItem CRUD operations"""
    
    queryset = StandardItem.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        return StandardItemSerializer
    
    def get_queryset(self):
        """Filter queryset based on series and search"""
        queryset = StandardItem.objects.all()
        
        # Filter by series
        series_id = self.request.query_params.get('seriesId')
        if series_id:
            queryset = queryset.filter(series_id=series_id)
        
        # Search by name
        name = self.request.query_params.get('name', '')
        if name:
            queryset = queryset.filter(name__icontains=name)
        
        # Search by code
        code = self.request.query_params.get('code', '')
        if code:
            queryset = queryset.filter(code__icontains=code)
        
        return queryset.order_by('-created_at')
    
    def create(self, request, *args, **kwargs):
        """Create a new standard item"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save(created_by=request.user if request.user.is_authenticated else None)
        return Response(StandardItemSerializer(instance).data, status=status.HTTP_201_CREATED)
    
    def partial_update(self, request, *args, **kwargs):
        """Update a standard item"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(StandardItemSerializer(instance).data)
    
    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch delete standard items"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': 'No IDs provided'}, status=status.HTTP_400_BAD_REQUEST)
        
        deleted_count, _ = StandardItem.objects.filter(id__in=ids).delete()
        
        return Response({
            'message': f'Successfully deleted {deleted_count} items',
            'deleted_count': deleted_count,
        }, status=status.HTTP_200_OK)
