"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging

from asgiref.sync import async_to_sync, sync_to_async
from core.feature_flags import flag_set
from core.permissions import ViewClassPermission, all_permissions
from core.utils.common import int_from_request, load_func
from core.utils.params import bool_from_request
from data_manager.actions import get_action_form, get_all_actions, perform_action
from data_manager.functions import evaluate_predictions, get_prepare_params
from data_manager.managers import get_fields_for_evaluation
from data_manager.models import View
from data_manager.prepare_params import filters_schema, ordering_schema, prepare_params_schema
from data_manager.serializers import (
    DataManagerTaskSerializer,
    ViewOrderSerializer,
    ViewResetSerializer,
    ViewSerializer,
)
from django.conf import settings
from django.db.models import Sum
from django.db.models.functions import Coalesce
from django.utils.decorators import method_decorator
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema
from projects.models import Project
from projects.serializers import ProjectSerializer
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from tasks.models import Annotation, Prediction, Task

logger = logging.getLogger(__name__)

_view_request_body = {
    'application/json': {
        'type': 'object',
        'properties': {
            'data': {
                'type': 'object',
                'description': 'Custom view data',
                'properties': {'filters': filters_schema, 'ordering': ordering_schema},
            },
            'project': {'type': 'integer', 'description': 'Project ID'},
        },
    },
}


@method_decorator(
    name='list',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='List views',
        description='List all views for a specific project.',
        parameters=[
            OpenApiParameter(name='project', type=OpenApiTypes.INT, location='query', description='Project ID'),
        ],
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'list',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='create',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Create view',
        description='Create a view for a specific project.',
        request=_view_request_body,
        responses={201: ViewSerializer},
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'create',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='retrieve',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Get view details',
        description='Get the details about a specific view in the data manager',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.STR, location='path', description='View ID'),
        ],
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'get',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='update',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Put view',
        description='Overwrite view data with updated filters and other information for a specific project.',
        request=_view_request_body,
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.STR, location='path', description='View ID'),
        ],
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
@method_decorator(
    name='partial_update',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Update view',
        description='Update view data with additional filters and other information for a specific project.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.STR, location='path', description='View ID'),
        ],
        request=_view_request_body,
        responses={200: ViewSerializer},
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'update',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='destroy',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Delete view',
        description='Delete a specific view by ID.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.STR, location='path', description='View ID'),
        ],
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'delete',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ViewAPI(viewsets.ModelViewSet):
    serializer_class = ViewSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['project']
    permission_required = ViewClassPermission(
        GET=all_permissions.views_view,
        POST=all_permissions.views_create,
        PATCH=all_permissions.views_change,
        PUT=all_permissions.views_change,
        DELETE=all_permissions.views_delete,
    )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @extend_schema(
        tags=['Data Manager'],
        summary='Delete all project views',
        description='Delete all views for a specific project.',
        parameters=[
            OpenApiParameter(
                name='project',
                type=OpenApiTypes.INT,
                location='query',
                description='Project ID',
                required=True,
            ),
        ],
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'delete_all',
            'x-fern-audiences': ['public'],
        },
    )
    @action(detail=False, methods=['delete'], permission_required=all_permissions.views_reset)
    def reset(self, request):
        # Note: OpenAPI 3.0 does not support request body for DELETE requests
        # see https://github.com/tfranzel/drf-spectacular/issues/431#issuecomment-862738643
        # as a hack for the SDK, fallback to query params if request body is empty
        serializer = ViewResetSerializer(
            data=request.data if 'project' in request.data else {'project': request.query_params.get('project')}
        )
        serializer.is_valid(raise_exception=True)
        project = generics.get_object_or_404(
            Project.objects.for_user(request.user), pk=serializer.validated_data['project'].id
        )
        queryset = self.filter_queryset(self.get_queryset()).filter(project=project)
        queryset.all().delete()
        return Response(status=204)

    @extend_schema(
        tags=['Data Manager'],
        summary='Update order of views',
        description='Update the order field of views based on the provided list of view IDs',
        request=ViewOrderSerializer,
        responses={200: OpenApiResponse(description='View order updated successfully')},
        extensions={
            'x-fern-sdk-group-name': 'views',
            'x-fern-sdk-method-name': 'update_order',
            'x-fern-audiences': ['public'],
        },
    )
    @action(detail=False, methods=['post'], url_path='order')
    def update_order(self, request):
        serializer = ViewOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        project_id = serializer.validated_data['project']
        view_ids = serializer.validated_data['ids']

        project = generics.get_object_or_404(Project.objects.for_user(request.user), pk=project_id)

        queryset = self.filter_queryset(self.get_queryset()).filter(project=project)
        views = list(queryset.filter(id__in=view_ids))

        # Update the order field for each view
        view_dict = {view.id: view for view in views}
        for order, view_id in enumerate(view_ids):
            if view_id in view_dict:
                view_dict[view_id].order = order

        # Bulk update views
        View.objects.bulk_update(views, ['order'])

        return Response(status=200)

    def get_queryset(self):
        return View.objects.filter(project__organization=self.request.user.active_organization).order_by('order', 'id')


class TaskPagination(PageNumberPagination):
    page_size = 100
    page_size_query_param = 'page_size'
    total_annotations = 0
    total_predictions = 0
    max_page_size = settings.TASK_API_PAGE_SIZE_MAX

    @async_to_sync
    async def async_paginate_queryset(self, queryset, request, view=None):
        predictions_count_qs = Prediction.objects.filter(task_id__in=queryset)
        self.total_predictions = await sync_to_async(predictions_count_qs.count, thread_sensitive=True)()

        annotations_count_qs = Annotation.objects.filter(task_id__in=queryset, was_cancelled=False)
        self.total_annotations = await sync_to_async(annotations_count_qs.count, thread_sensitive=True)()
        return await sync_to_async(super().paginate_queryset, thread_sensitive=True)(queryset, request, view)

    def sync_paginate_queryset(self, queryset, request, view=None):
        self.total_predictions = Prediction.objects.filter(task_id__in=queryset).count()
        self.total_annotations = Annotation.objects.filter(task_id__in=queryset, was_cancelled=False).count()
        return super().paginate_queryset(queryset, request, view)

    def paginate_totals_queryset(self, queryset, request, view=None):
        totals = queryset.values('id').aggregate(
            total_annotations=Coalesce(Sum('total_annotations'), 0),
            total_predictions=Coalesce(Sum('total_predictions'), 0),
        )
        self.total_annotations = totals['total_annotations']
        self.total_predictions = totals['total_predictions']
        return super().paginate_queryset(queryset, request, view)

    def paginate_queryset(self, queryset, request, view=None):
        if flag_set('fflag_fix_back_optic_1407_optimize_tasks_api_pagination_counts'):
            return self.paginate_totals_queryset(queryset, request, view)
        return self.sync_paginate_queryset(queryset, request, view)

    def get_paginated_response_schema(self, schema):
        return {
            'type': 'object',
            'properties': {
                'tasks': schema,
                'total': {
                    'type': 'integer',
                    'description': 'Total number of tasks',
                    'example': 123,
                },
                'total_annotations': {
                    'type': 'integer',
                    'description': 'Total number of annotations',
                    'example': 456,
                },
                'total_predictions': {
                    'type': 'integer',
                    'description': 'Total number of predictions',
                    'example': 78,
                },
            },
            'required': ['tasks', 'total', 'total_annotations', 'total_predictions'],
        }

    def get_paginated_response(self, data):
        return Response(
            {
                'total_annotations': self.total_annotations,
                'total_predictions': self.total_predictions,
                'total': self.page.paginator.count,
                'tasks': data,
            }
        )


class TaskListAPI(generics.ListCreateAPIView):
    task_serializer_class = DataManagerTaskSerializer
    permission_required = ViewClassPermission(
        GET=all_permissions.tasks_view,
        POST=all_permissions.tasks_change,
        PATCH=all_permissions.tasks_change,
        PUT=all_permissions.tasks_change,
        DELETE=all_permissions.tasks_delete,
    )
    pagination_class = TaskPagination

    def get_task_serializer_context(self, request, project, queryset):
        all_fields = request.GET.get('fields', None) == 'all'  # false by default
        
        # 检查用户角色，如果是标注员、质检员、审核员，或者URL参数包含quality_check，自动包含annotations
        # 这样可以支持显示标注框功能
        user = request.user
        user_role = None
        
        # 尝试多种方式获取用户角色
        if hasattr(user, 'role') and user.role:
            if hasattr(user.role, 'code'):
                user_role = user.role.code
            elif hasattr(user.role, 'name'):
                # 如果role是对象，尝试获取name并转换为code
                role_name = str(user.role.name).lower()
                if 'annotator' in role_name or '标注' in role_name:
                    user_role = 'annotator'
                elif 'quality' in role_name or '质检' in role_name:
                    user_role = 'quality_inspector'
                elif 'expert' in role_name or '专家' in role_name:
                    user_role = 'expert'
                elif 'reviewer' in role_name or '审核' in role_name:
                    user_role = 'reviewer'
            else:
                user_role = str(user.role).lower()
        
        # 如果还没有获取到角色，尝试从用户属性获取
        if not user_role:
            if hasattr(user, 'role_code'):
                user_role = user.role_code
            elif hasattr(user, 'get_role_code'):
                user_role = user.get_role_code()
        
        # 检查URL参数（包括quality_check）
        quality_check_mode = request.GET.get('quality_check') == '1' or request.GET.get('quality_check') == 'true'
        
        # 如果是标注员、质检员、专家、审核员，或者质检模式，自动包含annotations
        # 这样可以支持显示标注框功能（专家复用质检员界面进行质检）
        needs_annotations = (
            all_fields or
            (user_role and user_role.lower() in ['annotator', 'an', 'quality_inspector', 'quality_checker', 'qc', 'expert', 'reviewer']) or
            quality_check_mode
        )

        from data_manager.grid_batch_lock import get_grid_lock_info_map

        task_ids = []
        if queryset is not None:
            if hasattr(queryset, 'values_list'):
                task_ids = list(queryset.values_list('id', flat=True))
            else:
                task_ids = [getattr(t, 'id', t) for t in queryset]

        return {
            'resolve_uri': bool_from_request(request.GET, 'resolve_uri', True),
            'request': request,
            'project': project,
            'drafts': all_fields,
            # 卡片/列表预标注预览需 predictions，与角色无关；annotations 仍按标注/质检场景下发
            'predictions': True,
            'annotations': needs_annotations,
            'grid_lock_map': get_grid_lock_info_map(task_ids, project, request.user),
        }

    def get_task_queryset(self, request, prepare_params, project):
        queryset = Task.prepared.only_filtered(prepare_params=prepare_params)
        # 专家进入数据管理时，仅展示其需要质检的标签对应的任务（按 label_bitmap 过滤）
        from projects.tasks_center_api import get_user_role, get_expert_tag_bitmask
        if project and get_user_role(request.user) == 'expert':
            bitmask = get_expert_tag_bitmask(project, request.user)
            if bitmask is not None:
                queryset = queryset.extra(where=['(label_bitmap & %s) != 0'], params=[bitmask])
        from data_manager.functions import filter_annotator_grid_annotate_tasks, is_grid_annotate_mode
        from data_manager.grid_batch_lock import filter_exclude_others_grid_locks
        from projects.tasks_center_api import is_annotator_role

        if is_grid_annotate_mode(request, prepare_params) and is_annotator_role(request.user):
            queryset = filter_annotator_grid_annotate_tasks(queryset, request.user)
            queryset = filter_exclude_others_grid_locks(queryset, request.user, project)
            from data_manager.grid_batch_lock import prioritize_self_grid_locks

            queryset = prioritize_self_grid_locks(queryset, request.user, project)
        return queryset

    @staticmethod
    def prefetch(queryset):
        return queryset.prefetch_related(
            'annotations',
            'predictions',
            'annotations__completed_by',
            'project',
            'io_storages_azureblobimportstoragelink',
            'io_storages_gcsimportstoragelink',
            'io_storages_localfilesimportstoragelink',
            'io_storages_redisimportstoragelink',
            'io_storages_s3importstoragelink',
            'file_upload',
        )

    def get(self, request):
        # get project
        view_pk = int_from_request(request.GET, 'view', 0) or int_from_request(request.data, 'view', 0)
        project_pk = int_from_request(request.GET, 'project', 0) or int_from_request(request.data, 'project', 0)
        if project_pk:
            project = generics.get_object_or_404(Project, pk=project_pk)
            self.check_object_permissions(request, project)
        elif view_pk:
            view = generics.get_object_or_404(View, pk=view_pk)
            project = view.project
            self.check_object_permissions(request, project)
        else:
            return Response({'detail': 'Neither project nor view id specified'}, status=404)
        # get prepare params (from view or from payload directly)
        prepare_params = get_prepare_params(request, project)
        queryset = self.get_task_queryset(request, prepare_params, project)

        # paginated tasks
        page = self.paginate_queryset(queryset)

        # get request params
        all_fields = 'all' if request.GET.get('fields', None) == 'all' else None
        fields_for_evaluation = get_fields_for_evaluation(prepare_params, request.user)
        review = bool_from_request(self.request.GET, 'review', False)

        if review:
            fields_for_evaluation = ['annotators', 'reviewed']
            all_fields = None
        if page is not None:
            ids = [task.id for task in page]  # page is a list already
            tasks = self.prefetch(
                Task.prepared.annotate_queryset(
                    Task.objects.filter(id__in=ids),
                    fields_for_evaluation=fields_for_evaluation,
                    all_fields=all_fields,
                    request=request,
                )
            )

            tasks_by_ids = {task.id: task for task in tasks}
            # keep ids ordering
            page = [tasks_by_ids[_id] for _id in ids]

            # retrieve ML predictions if tasks don't have them
            if not review and project.evaluate_predictions_automatically:
                # TODO MM TODO this needs a discussion, because I'd expect
                # people to retrieve manually instead on DM load, plus it
                # will slow down initial DM load
                # if project.retrieve_predictions_automatically is deprecated now and no longer used
                tasks_for_predictions = Task.objects.filter(id__in=ids, predictions__isnull=True)
                evaluate_predictions(tasks_for_predictions)
                [tasks_by_ids[_id].refresh_from_db() for _id in ids]

            context = self.get_task_serializer_context(self.request, project, tasks)
            serializer = self.task_serializer_class(page, many=True, context=context)
            return self.get_paginated_response(serializer.data)
        # all tasks
        if project.evaluate_predictions_automatically:
            evaluate_predictions(queryset.filter(predictions__isnull=True))
        queryset = Task.prepared.annotate_queryset(
            queryset, fields_for_evaluation=fields_for_evaluation, all_fields=all_fields, request=request
        )
        context = self.get_task_serializer_context(self.request, project, queryset)
        serializer = self.task_serializer_class(queryset, many=True, context=context)
        return Response(serializer.data)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Get data manager columns',
        description=(
            'Retrieve the data manager columns available for the tasks in a specific project. '
            'For more details, see [GET api/actions](#/Data%20Manager/get_api_actions).'
        ),
        parameters=[
            OpenApiParameter(
                name='project',
                type=OpenApiTypes.INT,
                location='query',
                description='Project ID',
                required=True,
            )
        ],
        responses={
            200: OpenApiResponse(
                description='Columns retrieved successfully',
                examples=[
                    OpenApiExample(
                        name='response',
                        value={
                            'columns': [
                                {
                                    'id': 'id',
                                    'title': 'ID',
                                    'type': 'Number',
                                    'help': 'Task ID',
                                    'target': 'tasks',
                                    'visibility_defaults': {'explore': True, 'labeling': False},
                                    'project_defined': False,
                                },
                                {
                                    'id': 'completed_at',
                                    'title': 'Completed',
                                    'type': 'Datetime',
                                    'target': 'tasks',
                                    'help': 'Last annotation date',
                                    'visibility_defaults': {'explore': True, 'labeling': False},
                                    'project_defined': False,
                                },
                                # ... other columns ...
                            ]
                        },
                        media_type='application/json',
                    )
                ],
            ),
            400: OpenApiResponse(description='Invalid project ID supplied'),
            404: OpenApiResponse(description='Project not found'),
        },
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class ProjectColumnsAPI(APIView):
    permission_required = all_permissions.projects_view

    def get(self, request):
        pk = int_from_request(request.GET, 'project', 1)
        project = generics.get_object_or_404(Project, pk=pk)
        self.check_object_permissions(request, project)
        GET_ALL_COLUMNS = load_func(settings.DATA_MANAGER_GET_ALL_COLUMNS)
        data = GET_ALL_COLUMNS(project, request.user)
        return Response(data)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Get project state',
        description='Retrieve the project state for the data manager.',
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class ProjectStateAPI(APIView):
    permission_required = all_permissions.projects_view

    def get(self, request):
        pk = int_from_request(request.GET, 'project', 1)  # replace 1 to None, it's for debug only
        project = generics.get_object_or_404(Project, pk=pk)
        self.check_object_permissions(request, project)
        data = ProjectSerializer(project).data

        from projects.label_config_utils import project_config_ready_for_labeling

        extra = {
            'can_delete_tasks': True,
            'can_manage_annotations': True,
            'can_manage_tasks': True,
            'source_syncing': False,
            'target_syncing': False,
            'task_count': project.tasks.count(),
            'annotation_count': Annotation.objects.filter(project=project).count(),
            'config_has_control_tags': project_config_ready_for_labeling(project),
        }
        # 标注任务（有 task_number）：返回标注进度、质检进度、质量分数供数据管理页展示
        total_tasks = getattr(project, 'task_number', None)
        if total_tasks is not None and total_tasks > 0:
            from tasks.choices import TaskStatusChoices
            from tasks.quality_stats import quality_score_denominator_q, quality_score_first_pass_q
            total_tasks = int(total_tasks)
            annotated_count = Task.objects.filter(
                project=project,
                task_status__in=[
                    TaskStatusChoices.QUALITY_CHECKING,
                    TaskStatusChoices.RECHECK,
                    TaskStatusChoices.REVIEWING,
                    TaskStatusChoices.RECHECKING,
                    TaskStatusChoices.COMPLETED,
                ],
            ).count()
            quality_checked_count = (
                Task.objects.filter(project=project)
                .filter(quality_score_denominator_q())
                .count()
            )
            first_pass_count = (
                Task.objects.filter(project=project)
                .filter(quality_score_first_pass_q())
                .count()
            )
            if quality_checked_count > 0:
                quality_score = round(float(first_pass_count) / quality_checked_count * 100, 2)
            else:
                quality_score = None
            config = project.task_config or project.task_config_draft or {}
            min_quality_score = config.get('min_quality_score')
            if min_quality_score is not None:
                try:
                    min_quality_score = int(min_quality_score)
                except (TypeError, ValueError):
                    min_quality_score = None
            extra['total_tasks'] = total_tasks
            extra['annotation_progress'] = annotated_count
            extra['quality_progress'] = quality_checked_count
            extra['quality_score'] = quality_score  # 未启动质检为 None
            extra['min_quality_score'] = min_quality_score  # 最低质量分数，用于绿/红展示
        data.update(extra)
        return Response(data)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Get actions',
        description='Retrieve all the registered actions with descriptions that data manager can use.',
        parameters=[
            OpenApiParameter(
                name='project',
                type=OpenApiTypes.INT,
                location='query',
                description='Project ID',
                required=True,
            ),
        ],
        responses={
            200: OpenApiResponse(
                description='Actions retrieved successfully',
                response={
                    'type': 'array',
                    'title': 'Action list',
                    'description': 'List of available actions',
                    'items': {
                        'type': 'object',
                        'title': 'Action',
                        'properties': {
                            'id': {'type': 'string', 'title': 'Action ID'},
                            'title': {'type': 'string', 'title': 'Title'},
                            'order': {'type': 'integer', 'title': 'Order'},
                            'permission': {
                                'oneOf': [
                                    {'type': 'string'},
                                    {
                                        'type': 'array',
                                        'items': {'type': 'string'},
                                        'description': 'List of permissions (user needs any all of them)',
                                    },
                                ]
                            },
                            'experimental': {'type': 'boolean', 'title': 'Experimental'},
                            'dialog': {
                                'type': 'object',
                                'title': 'Dialog',
                                'properties': {
                                    'title': {'type': 'string', 'title': 'Title', 'nullable': True},
                                    'text': {'type': 'string', 'title': 'Text', 'nullable': True},
                                    'type': {'type': 'string', 'title': 'Type', 'nullable': True},
                                    'form': {
                                        'type': 'array',
                                        'title': 'Form',
                                        'items': {'type': 'object'},
                                        'nullable': True,
                                    },
                                },
                            },
                        },
                    },
                },
                examples=[
                    OpenApiExample(
                        name='response',
                        value=[
                            {
                                'id': 'predictions_to_annotations',
                                'title': '从预测结果创建标注',
                                'order': 91,
                                'permission': 'tasks.change',
                                'experimental': False,
                                'dialog': {
                                    'title': '从预测结果创建标注',
                                    'text': '为每个所选任务，使用其选定的预测结果创建标注。这些标注的所有者将设置为您当前账户。',
                                    'type': 'confirm',
                                    'form': None,
                                },
                            }
                        ],
                        media_type='application/json',
                    ),
                ],
            )
        },
        extensions={
            'x-fern-sdk-group-name': 'actions',
            'x-fern-sdk-method-name': 'list',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Post actions',
        description=(
            'Perform a Data Manager action with the selected tasks and filters. '
            'Note: More complex actions require additional parameters in the request body. '
            'Call `GET api/actions?project=<id>` to explore them. <br>'
            'Example: `GET api/actions?id=delete_tasks&project=1`'
        ),
        request={
            'application/json': prepare_params_schema,
        },
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.STR,
                location='query',
                description='Action name ID, see the full list of actions in the `GET api/actions` request',
                enum=[
                    'retrieve_tasks_predictions',
                    'predictions_to_annotations',
                    'remove_duplicates',
                    'delete_tasks',
                    'delete_ground_truths',
                    'delete_tasks_annotations',
                    'delete_tasks_reviews',
                    'delete_tasks_predictions',
                    'delete_reviewers',
                    'delete_annotators',
                ],
                required=True,
            ),
            OpenApiParameter(
                name='project',
                type=OpenApiTypes.INT,
                location='query',
                description='Project ID',
                required=True,
            ),
            OpenApiParameter(
                name='view',
                type=OpenApiTypes.INT,
                location='query',
                description='View ID (optional, it has higher priority than filters, '
                'selectedItems and ordering from the request body payload)',
            ),
        ],
        responses={200: OpenApiResponse(description='Action performed successfully')},
        extensions={
            'x-fern-sdk-group-name': 'actions',
            'x-fern-sdk-method-name': 'create',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectActionsAPI(APIView):
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_view,
    )

    def get(self, request):
        pk = int_from_request(request.GET, 'project', 0)
        project = generics.get_object_or_404(Project, pk=pk)
        self.check_object_permissions(request, project)
        return Response(get_all_actions(request.user, project))

    def post(self, request):
        pk = int_from_request(request.GET, 'project', 0)
        project = generics.get_object_or_404(Project, pk=pk)
        self.check_object_permissions(request, project)

        # keep ordering only when needed, otherwise drop to avoid expensive sorts/annotations
        action_id = request.GET.get('id', None)
        prepare_params = get_prepare_params(request, project)
        if not flag_set(
            'fflag_root_223_optimize_delete_predictions', organization=project.organization
        ) or action_id in ['next_task', 'remove_duplicates']:
            queryset = Task.prepared.only_filtered(prepare_params=prepare_params)
        else:
            prepare_params.ordering = []
            queryset = Task.prepared.only_filtered(prepare_params=prepare_params)
            queryset = queryset.order_by()
        # 质检模式：分发范围见 quality_check_policy.qc_distribution_task_statuses
        if getattr(prepare_params, 'quality_check', False):
            from projects.quality_check_policy import qc_distribution_task_statuses

            before_qc_filter = queryset.count()
            queryset = queryset.filter(task_status__in=qc_distribution_task_statuses(project))
            after_qc_filter = queryset.count()
            logger.debug(
                f'next_task quality_check: project={project.id}, '
                f'tasks before QC status filter={before_qc_filter}, after={after_qc_filter}'
            )

        # 标注员整改模式：项目处于质检中/复检中，非质检模式的 next_task 请求，仅分发整改中的子任务
        if action_id == 'next_task' and not getattr(prepare_params, 'quality_check', False):
            from projects.choices import ProjectStatusChoices
            from tasks.choices import TaskStatusChoices

            project_status = project.project_status
            if project_status in [ProjectStatusChoices.QUALITY_CHECKING, ProjectStatusChoices.RECHECK]:
                before_correction_filter = queryset.count()
                queryset = queryset.filter(task_status=TaskStatusChoices.CORRECTION)
                after_correction_filter = queryset.count()
                logger.info(
                    f'next_task correction_mode: project={project.id}, project_status={project_status}, '
                    f'tasks before 整改中 filter={before_correction_filter}, after={after_correction_filter}'
                )

        # wrong action id
        if action_id is None:
            response = {'detail': 'No action id "' + str(action_id) + '", use ?id=<action-id>'}
            return Response(response, status=422)

        # perform action and return the result dict
        kwargs = {'request': request}  # pass advanced params to actions
        result = perform_action(action_id, project, queryset, request.user, **kwargs)
        code = result.pop('response_code', 200)

        return Response(result, status=code)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Data Manager'],
        summary='Get action form',
        description='Get the form configuration for a specific action.',
        parameters=[
            OpenApiParameter(
                name='project',
                type=OpenApiTypes.INT,
                location='query',
                description='Project ID',
                required=True,
            )
        ],
        responses={
            200: OpenApiResponse(
                description='Action form configuration returned successfully',
                response={
                    'type': 'object',
                    'description': 'Form configuration object',
                },
            )
        },
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class ProjectActionsFormAPI(APIView):
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )

    def get(self, request, action_id):
        pk = int_from_request(request.GET, 'project', 0)
        project = generics.get_object_or_404(Project, pk=pk)
        self.check_object_permissions(request, project)

        form = get_action_form(action_id, project, request.user)
        return Response(form)
