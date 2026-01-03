"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

任务中心API - 支持不同角色查看任务列表
"""
from django.db.models import Q
from django_filters.rest_framework import CharFilter, DjangoFilterBackend, FilterSet
from drf_spectacular.utils import extend_schema, OpenApiResponse
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import all_permissions
from core.utils.common import get_attr_or_item
from projects.api import ProjectListPagination
from projects.models import Project
from projects.serializers import ProjectSerializer


class TasksCenterFilterSet(FilterSet):
    """任务中心筛选器"""
    title = CharFilter(field_name='title', lookup_expr='icontains', help_text='搜索任务名称')
    search = CharFilter(method='filter_search', help_text='搜索任务名称或ID')
    status = CharFilter(method='filter_status', help_text='状态筛选')

    def filter_search(self, queryset, name, value):
        """搜索任务名称或ID"""
        if not value:
            return queryset
        try:
            # 尝试将搜索值转换为整数（任务ID）
            task_id = int(value)
            return queryset.filter(Q(id=task_id) | Q(title__icontains=value))
        except ValueError:
            # 如果不是数字，只搜索名称
            return queryset.filter(title__icontains=value)

    def filter_status(self, queryset, name, value):
        """根据状态筛选 - 状态筛选逻辑根据用户角色在视图中处理"""
        # 这里先不做筛选，在视图中根据用户角色处理
        return queryset

    class Meta:
        model = Project
        fields = ['title', 'search', 'status']


def get_user_role(user):
    """
    获取用户角色
    这里假设用户角色可以通过以下方式获取：
    1. 用户模型的role字段
    2. 或者通过权限判断
    3. 或者通过组织成员关系判断
    
    默认返回'admin'，实际使用时需要根据业务逻辑实现
    """
    # 尝试从用户对象获取role属性
    if hasattr(user, 'role') and user.role:
        # 如果role是关联对象，获取role的code
        if hasattr(user.role, 'code'):
            return user.role.code
        # 如果role是字符串或其他类型，直接返回
        return str(user.role)
    
    # 如果没有role字段，可以根据权限判断
    # 这里简化处理，实际应该根据业务逻辑实现
    if user.is_staff or user.is_superuser:
        return 'admin'
    
    # 默认返回admin，实际使用时需要根据业务逻辑修改
    return 'admin'


def get_status_filters_for_role(role):
    """
    根据用户角色返回可用的状态筛选选项
    """
    status_filters = {
        'all': '全部',
    }
    
    if role == 'annotator':  # 标注员
        status_filters.update({
            'draft': '草稿',
            'pending_annotation': '待标注',
            'annotating': '标注中',
            'completed': '已完成',
        })
    elif role == 'quality_checker':  # 质检员
        status_filters.update({
            'pending_quality_check': '待质检',
            'quality_checking': '质检中',
            'reviewing': '复核中',
            'completed': '已完成',
        })
    elif role == 'reviewer':  # 审核员
        status_filters.update({
            'pending_review': '待审核',
            'pending_recheck': '待复核',
            'completed': '已完成',
        })
    elif role == 'admin':  # 管理员
        status_filters.update({
            'draft': '草稿',
            'pending_annotation': '待标注',
            'annotating': '标注中',
            'pending_quality_check': '待质检',
            'quality_checking': '质检中',
            'pending_review': '待审核',
            'reviewing': '复核中',
            'completed': '已完成',
        })
    # 外部用户默认只显示全部
    
    return status_filters


def filter_projects_by_status(queryset, status, role):
    """
    根据状态和角色筛选项目
    这里简化处理，实际应该根据项目的实际状态字段进行筛选
    """
    if not status or status == 'all':
        return queryset
    
    # 这里需要根据实际的项目状态字段进行筛选
    # 假设Project模型有state字段或通过FSM管理状态
    # 实际使用时需要根据业务逻辑修改
    
    # 示例：如果项目有state字段
    # if hasattr(Project, 'state'):
    #     return queryset.filter(state=status)
    
    # 暂时返回原queryset，实际使用时需要根据业务逻辑实现
    return queryset


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务中心列表',
    description='根据用户角色返回任务列表，支持筛选和搜索',
    responses={
        200: OpenApiResponse(
            description='任务列表',
            response={
                'type': 'object',
                'properties': {
                    'count': {'type': 'integer'},
                    'results': {'type': 'array', 'items': {'type': 'object'}},
                    'user_role': {'type': 'string'},
                    'status_filters': {'type': 'object'},
                },
            },
        )
    },
)
class TasksCenterListAPI(generics.ListAPIView):
    """
    任务中心列表API
    支持：
    1. 根据用户角色返回不同的任务列表
    2. 状态筛选（根据角色不同显示不同选项）
    3. 搜索（任务名称/ID）
    """
    serializer_class = ProjectSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = TasksCenterFilterSet
    permission_classes = [IsAuthenticated]
    pagination_class = ProjectListPagination

    def get_queryset(self):
        """获取查询集"""
        user = self.request.user
        organization = user.active_organization
        
        # 获取用户角色
        role = get_user_role(user)
        
        # 基础查询：获取组织下的所有项目
        queryset = Project.objects.filter(organization=organization).order_by(
            '-created_at'
        )
        
        # 添加统计信息
        from projects.models import ProjectManager
        queryset = ProjectManager.with_counts_annotate(queryset, fields=[
            'id',
            'title',
            'task_number',
            'finished_task_number',
            'total_annotations_number',
        ])
        
        # 根据状态筛选
        status = self.request.query_params.get('status', 'all')
        queryset = filter_projects_by_status(queryset, status, role)
        
        # 应用其他筛选（搜索等）
        filterset = self.filterset_class(self.request.GET, queryset=queryset)
        queryset = filterset.qs
        
        return queryset.prefetch_related('members', 'created_by')

    def list(self, request, *args, **kwargs):
        """重写list方法，添加角色和筛选选项信息"""
        user = request.user
        role = get_user_role(user)
        status_filters = get_status_filters_for_role(role)
        
        # 获取查询结果
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            response = self.get_paginated_response(serializer.data)
            # 添加额外信息
            response.data['user_role'] = role
            response.data['status_filters'] = status_filters
            return response
        
        serializer = self.get_serializer(queryset, many=True)
        response_data = {
            'count': len(serializer.data),
            'results': serializer.data,
            'user_role': role,
            'status_filters': status_filters,
        }
        return Response(response_data)

