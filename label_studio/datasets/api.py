"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
from django.db.models import Q
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from core.permissions import ViewClassPermission, all_permissions
from .models import Dataset, DatasetTask
from .serializers import DatasetSerializer, DatasetListSerializer

logger = logging.getLogger(__name__)


class DatasetViewSet(viewsets.ModelViewSet):
    """ViewSet for Dataset CRUD operations"""
    
    queryset = Dataset.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DatasetListSerializer
        return DatasetSerializer
    
    def get_queryset(self):
        """Filter queryset based on search and filters"""
        user = self.request.user
        queryset = Dataset.objects.select_related('data_source', 'data_standard', 'created_by').all()
        
        # Filter by user/organization: show datasets created by the user or accessible by the organization
        # Since Dataset model doesn't have direct organization field, we filter by created_by's organization
        # If the user has an active organization, show all datasets created by users in that organization
        if user.active_organization:
            from organizations.models import OrganizationMember
            org_member_ids = OrganizationMember.objects.filter(
                organization=user.active_organization,
                deleted_at__isnull=True
            ).values_list('user_id', flat=True)
            queryset = queryset.filter(created_by_id__in=org_member_ids)
        else:
            # If no active organization, only show datasets created by the current user
            queryset = queryset.filter(created_by=user)
        
        # Search by name
        search = self.request.query_params.get('search', '')
        if search:
            queryset = queryset.filter(name__icontains=search)
        
        # Filter by group
        group_filter = self.request.query_params.get('group', '')
        if group_filter:
            queryset = queryset.filter(group=group_filter)
        
        # Filter by quality
        quality_filter = self.request.query_params.get('quality', '')
        if quality_filter:
            if quality_filter == "excellent":
                queryset = queryset.filter(quality_score__gte=90)
            elif quality_filter == "good":
                queryset = queryset.filter(quality_score__gte=80, quality_score__lt=90)
            elif quality_filter == "poor" or quality_filter == "needs_improvement":
                queryset = queryset.filter(quality_score__lt=80)
        
        # Filter by task
        task_id = self.request.query_params.get('task_id', '')
        if task_id:
            queryset = queryset.filter(dataset_tasks__task_id=task_id).distinct()
        
        return queryset.order_by('-created_at')
    
    def create(self, request, *args, **kwargs):
        """Create a new dataset"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data, status=status.HTTP_201_CREATED)
    
    def update(self, request, *args, **kwargs):
        """Update a dataset"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)
    
    def partial_update(self, request, *args, **kwargs):
        """Partially update a dataset"""
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)
    
    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch delete datasets"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': 'No IDs provided'}, status=status.HTTP_400_BAD_REQUEST)
        
        deleted_count, _ = Dataset.objects.filter(id__in=ids).delete()
        
        return Response({
            'message': f'Successfully deleted {deleted_count} datasets',
            'deleted_count': deleted_count,
        }, status=status.HTTP_200_OK)
