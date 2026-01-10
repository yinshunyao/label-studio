"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

任务中心API - 支持不同角色查看任务列表
"""
from django.db.models import Q
from django_filters.rest_framework import CharFilter, DjangoFilterBackend, FilterSet
from drf_spectacular.utils import extend_schema, OpenApiResponse
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import all_permissions, ViewClassPermission
from core.utils.common import get_attr_or_item
from projects.api import ProjectListPagination
from projects.models import Project, ProjectMember
from projects.serializers import ProjectSerializer, TaskConfigSerializer
from users.models import User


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


@extend_schema(
    tags=['Tasks Center'],
    summary='创建任务配置',
    description='创建新任务或保存任务配置草稿',
    request=TaskConfigSerializer,
    responses={
        201: OpenApiResponse(description='任务创建成功'),
        200: OpenApiResponse(description='草稿保存成功'),
    },
)
class TaskConfigCreateAPI(generics.CreateAPIView):
    """创建任务配置API"""
    serializer_class = TaskConfigSerializer
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_create)

    def create(self, request, *args, **kwargs):
        # 判断是保存草稿还是创建任务
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 构建任务配置对象
        task_config = {
            'dataset_id': data.get('dataset_id'),
            'template_category': data.get('template_category'),
            'template_id': data.get('template_id'),
            'preannotation_enabled': data.get('preannotation_enabled', False),
            'preannotation_model_id': data.get('preannotation_model_id'),
            'confidence_threshold': data.get('confidence_threshold'),
            'annotation_mode': data.get('annotation_mode'),
            'annotation_precision': data.get('annotation_precision'),
            'label_system_id': data.get('label_system_id'),
            'quality_check_items': data.get('quality_check_items', []),
            'manual_check_percentage': data.get('manual_check_percentage'),
            'quality_checkers': data.get('quality_checkers', []),
            # 步骤6: 审核配置
            'review_mode': data.get('review_mode'),
            'min_reviewers': data.get('min_reviewers'),
            'require_manager_approval': data.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage'),
            'reject_action': data.get('reject_action'),
            'correction_limit': data.get('correction_limit'),
            'require_reject_reason': data.get('require_reject_reason', True),
            'review_manual_only': data.get('review_manual_only', False),
            'review_completed_only': data.get('review_completed_only', True),
            'review_sort_mode': data.get('review_sort_mode'),
            'show_consistency_diff': data.get('show_consistency_diff', True),
            'show_standard_ref': data.get('show_standard_ref', True),
        }
        
        if is_draft:
            # 保存草稿
            project = Project.objects.create(
                title=data.get('task_name', '未命名任务'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config_draft=task_config,
                is_draft=True,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            # 保存草稿时也保存任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            return Response({'id': project.id, 'message': '草稿保存成功'}, status=status.HTTP_200_OK)
        else:
            # 创建正式任务
            project = Project.objects.create(
                title=data.get('task_name'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config=task_config,
                is_draft=False,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            
            # 添加任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            
            return Response({'id': project.id, 'message': '任务创建成功'}, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=['Tasks Center'],
    summary='更新任务配置',
    description='更新已有任务的配置或保存草稿',
    request=TaskConfigSerializer,
    responses={
        200: OpenApiResponse(description='任务配置更新成功'),
    },
)
class TaskConfigUpdateAPI(generics.UpdateAPIView):
    """更新任务配置API"""
    serializer_class = TaskConfigSerializer
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(PATCH=all_permissions.projects_change, PUT=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        # 判断是保存草稿还是更新配置
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, partial=partial, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 更新基本信息
        instance.title = data.get('task_name', instance.title)
        instance.description = data.get('task_description', instance.description)
        instance.task_number_code = data.get('task_number_code', instance.task_number_code)
        instance.planned_start_time = data.get('planned_start_time', instance.planned_start_time)
        instance.planned_end_time = data.get('planned_end_time', instance.planned_end_time)
        
        # 构建任务配置对象
        task_config = {
            'dataset_id': data.get('dataset_id'),
            'template_category': data.get('template_category'),
            'template_id': data.get('template_id'),
            'preannotation_enabled': data.get('preannotation_enabled', False),
            'preannotation_model_id': data.get('preannotation_model_id'),
            'confidence_threshold': data.get('confidence_threshold'),
            'annotation_mode': data.get('annotation_mode'),
            'annotation_precision': data.get('annotation_precision'),
            'label_system_id': data.get('label_system_id'),
            'quality_check_items': data.get('quality_check_items', []),
            'manual_check_percentage': data.get('manual_check_percentage'),
            'quality_checkers': data.get('quality_checkers', []),
            # 步骤6: 审核配置
            'review_mode': data.get('review_mode'),
            'min_reviewers': data.get('min_reviewers'),
            'require_manager_approval': data.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage'),
            'reject_action': data.get('reject_action'),
            'correction_limit': data.get('correction_limit'),
            'require_reject_reason': data.get('require_reject_reason', True),
            'review_manual_only': data.get('review_manual_only', False),
            'review_completed_only': data.get('review_completed_only', True),
            'review_sort_mode': data.get('review_sort_mode'),
            'show_consistency_diff': data.get('show_consistency_diff', True),
            'show_standard_ref': data.get('show_standard_ref', True),
        }
        
        if is_draft:
            instance.task_config_draft = task_config
        else:
            instance.task_config = task_config
            instance.is_draft = False
        
        instance.save()
        
        # 更新任务负责人（0109变更：从所有用户中选择）
        if data.get('task_managers') is not None:
            managers = User.objects.filter(
                id__in=data.get('task_managers'),
                active_organization=request.user.active_organization
            )
            # 删除现有的成员关系
            ProjectMember.objects.filter(project=instance).delete()
            # 创建新的成员关系
            if managers.exists():
                ProjectMember.objects.bulk_create([
                    ProjectMember(project=instance, user=manager, enabled=True)
                    for manager in managers
                ])
        
        return Response({'id': instance.id, 'message': '任务配置更新成功'}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务配置',
    description='获取任务的配置信息',
    responses={
        200: OpenApiResponse(description='任务配置信息'),
    },
)
class TaskConfigRetrieveAPI(generics.RetrieveAPIView):
    """获取任务配置API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        
        # 从task_config或task_config_draft中获取配置
        config = instance.task_config or instance.task_config_draft or {}
        
        # 获取任务负责人ID列表（从ProjectMember获取）
        task_managers = list(instance.members.values_list('user__id', flat=True))
        
        response_data = {
            'id': instance.id,
            'task_name': instance.title,
            'task_number_code': instance.task_number_code,
            'task_description': instance.description,
            'planned_start_time': instance.planned_start_time,
            'planned_end_time': instance.planned_end_time,
            'task_managers': task_managers,
            **config,
        }
        
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取用户列表',
    description='获取所有用户列表（用于任务负责人选择等）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AnnotatorsListAPI(generics.ListAPIView):
    """获取用户列表API（用于任务负责人选择等）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 0109变更：从所有用户里面选择，而不仅仅是标注员
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='获取审核员列表',
    description='获取可选的审核员列表',
    responses={
        200: OpenApiResponse(description='审核员列表'),
    },
)
class ReviewersListAPI(generics.ListAPIView):
    """获取审核员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 查询审核员角色，使用 select_related 优化查询
        reviewers = User.objects.filter(
            role__code='reviewer',
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        reviewers_list = list(reviewers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not reviewers_list:
            # 如果没有找到审核员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(reviewers_list)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取所有用户列表（用于添加成员）',
    description='获取所有用户列表，排除任务负责人（用于添加成员弹窗）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AllUsersForMembersAPI(generics.ListAPIView):
    """获取所有用户列表API（用于添加成员弹窗）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 获取所有用户
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        # 获取任务负责人ID列表（从请求参数中获取）
        task_managers = request.query_params.getlist('task_managers', [])
        if task_managers:
            try:
                task_manager_ids = [int(id) for id in task_managers]
                # 不过滤任务负责人，让前端处理显示和禁用
                # users = users.exclude(id__in=task_manager_ids)
            except ValueError:
                pass
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='获取质检员列表',
    description='获取可选的质检员列表',
    responses={
        200: OpenApiResponse(description='质检员列表'),
    },
)
class QualityCheckersListAPI(generics.ListAPIView):
    """获取质检员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 尝试多种可能的角色代码：quality_inspector, quality_checker, qc
        quality_checkers = User.objects.filter(
            role__code__in=['quality_inspector', 'quality_checker', 'qc'],
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        quality_checkers_list = list(quality_checkers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not quality_checkers_list:
            # 如果没有找到质检员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(quality_checkers_list)

