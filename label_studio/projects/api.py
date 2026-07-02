"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license."""

import logging
import os
import pathlib

from core.feature_flags import flag_set
from core.filters import ListFilter
from core.label_config import config_essential_data_has_changed
from core.mixins import GetParentObjectMixin
from core.permissions import ViewClassPermission, all_permissions
from core.redis import start_job_async_or_sync
from core.utils.common import paginator, paginator_help, temporary_disconnect_all_signals
from core.utils.exceptions import LabelStudioDatabaseException, ProjectExistException
from core.utils.filterset_to_openapi_params import filterset_to_openapi_params
from core.utils.io import get_annotation_templates_dir, iter_annotation_template_configs, read_yaml
from core.utils.serializer_to_openapi_params import serializer_to_openapi_params
from data_manager.actions.next_task import _qc_progress_for_project
from data_manager.functions import filters_ordering_selected_items_exist, get_prepared_queryset
from django.conf import settings
from django.db import IntegrityError
from django.db.models import F
from django.http import Http404
from django.utils.decorators import method_decorator
from django_filters import CharFilter, FilterSet
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema
from label_studio_sdk.label_interface.interface import LabelInterface
from ml.serializers import MLBackendSerializer
from projects.functions.next_task import get_next_task
from projects.functions.stream_history import get_label_stream_history
from projects.functions.utils import recalculate_created_annotations_and_labels_from_scratch
from projects.models import Project, ProjectImport, ProjectManager, ProjectReimport, ProjectSummary
from projects.serializers import (
    GetFieldsSerializer,
    ProjectCountsSerializer,
    ProjectImportSerializer,
    ProjectLabelConfigSerializer,
    ProjectModelVersionExtendedSerializer,
    ProjectModelVersionParamsSerializer,
    ProjectReimportSerializer,
    ProjectSerializer,
    ProjectSummarySerializer,
)
from rest_framework import filters, generics, status
from rest_framework.exceptions import NotFound
from rest_framework.exceptions import ValidationError as RestValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import exception_handler
from tasks.models import Annotation, Task
from tasks.serializers import (
    NextTaskSerializer,
    TaskSerializer,
    TaskSimpleSerializer,
    TaskWithAnnotationsAndPredictionsAndDraftsSerializer,
)
from users.models import User
from users.serializers import UserSimpleSerializer
from webhooks.models import WebhookAction
from webhooks.utils import api_webhook, api_webhook_for_delete, emit_webhooks_for_instance

from label_studio.core.utils.common import load_func

logger = logging.getLogger(__name__)

ProjectImportPermission = load_func(settings.PROJECT_IMPORT_PERMISSION)

_result_schema = {
    'title': 'Labeling result',
    'description': 'Labeling result (choices, labels, bounding boxes, etc.)',
    'type': 'object',
    'properties': {
        'from_name': {
            'type': 'string',
            'description': 'The name of the labeling tag from the project config',
        },
        'to_name': {
            'type': 'string',
            'description': 'The name of the labeling tag from the project config',
        },
        'value': {
            'type': 'object',
            'description': 'Labeling result value. Format depends on chosen ML backend',
        },
    },
    'example': {'from_name': 'image_class', 'to_name': 'image', 'value': {'labels': ['Cat']}},
}

_task_data_schema = {
    'title': 'Task data',
    'description': 'Task data',
    'type': 'object',
    'example': {'id': 1, 'my_image_url': '/static/samples/kittens.jpg'},
}


class ProjectListPagination(PageNumberPagination):
    page_size = 30
    page_size_query_param = 'page_size'
    max_page_size = 100


class ProjectFilterSet(FilterSet):
    ids = ListFilter(field_name='id', lookup_expr='in')
    title = CharFilter(field_name='title', lookup_expr='icontains')


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary='List your projects',
        description="""
    Return a list of the projects that you've created.

    To perform most tasks with the Label Studio API, you must specify the project ID, sometimes referred to as the `pk`.
    To retrieve a list of your Label Studio projects, update the following command to match your own environment.
    Replace the domain name, port, and authorization token, then run the following from the command line:
    ```bash
    curl -X GET {}/api/projects/ -H 'Authorization: Token abc123'
    ```
    """.format(
            settings.HOSTNAME or 'https://localhost:8080'
        ),
        parameters=[
            *serializer_to_openapi_params(GetFieldsSerializer),
            *filterset_to_openapi_params(ProjectFilterSet),
        ],
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'counts',
            'x-fern-audiences': ['public'],
            'x-fern-pagination': {
                'offset': '$request.page',
                'results': '$response.results',
            },
        },
    ),
)
@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Create new project',
        description="""
    Create a project and set up the labeling interface in Label Studio using the API.

    ```bash
    curl -H Content-Type:application/json -H 'Authorization: Token abc123' -X POST '{}/api/projects' \
    --data '{{"title": "My project", "label_config": "<View></View>"}}'
    ```
    """.format(
            settings.HOSTNAME or 'https://localhost:8080'
        ),
        request=ProjectSerializer,
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'create',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectListAPI(generics.ListCreateAPIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    serializer_class = ProjectSerializer
    filter_backends = [filters.OrderingFilter, DjangoFilterBackend]
    filterset_class = ProjectFilterSet
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
    )
    pagination_class = ProjectListPagination

    def get_queryset(self):
        serializer = GetFieldsSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data.get('include')
        filter = serializer.validated_data.get('filter')
        projects = Project.objects.filter(organization=self.request.user.active_organization).order_by(
            F('pinned_at').desc(nulls_last=True), '-created_at'
        )
        if filter in ['pinned_only', 'exclude_pinned']:
            projects = projects.filter(pinned_at__isnull=filter == 'exclude_pinned')
        projects = ProjectManager.with_counts_annotate(projects, fields=fields)

        # Only annotate FSM state for UI/API consumption when both feature flags are enabled
        if flag_set('fflag_feat_fit_568_finite_state_management', user=self.request.user) and flag_set(
            'fflag_feat_fit_710_fsm_state_fields', user=self.request.user
        ):
            projects = projects.with_state()

        return projects.prefetch_related('members', 'created_by')

    def get_serializer_context(self):
        context = super(ProjectListAPI, self).get_serializer_context()
        context['created_by'] = self.request.user
        return context

    def perform_create(self, ser):
        try:
            ser.save(organization=self.request.user.active_organization)
        except IntegrityError as e:
            if str(e) == 'UNIQUE constraint failed: project.title, project.created_by_id':
                raise ProjectExistException(
                    'Project with the same name already exists: {}'.format(ser.validated_data.get('title', ''))
                )
            raise LabelStudioDatabaseException('Database error during project creation. Try again.')

    def get(self, request, *args, **kwargs):
        return super(ProjectListAPI, self).get(request, *args, **kwargs)

    @api_webhook(WebhookAction.PROJECT_CREATED)
    def post(self, request, *args, **kwargs):
        return super(ProjectListAPI, self).post(request, *args, **kwargs)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary="List projects' counts",
        parameters=[
            *serializer_to_openapi_params(GetFieldsSerializer),
            *filterset_to_openapi_params(ProjectFilterSet),
        ],
        description='Returns a list of projects with their counts. For example, task_number which is the total task number in project',
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'list_counts',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectCountsListAPI(generics.ListAPIView):
    serializer_class = ProjectCountsSerializer
    filterset_class = ProjectFilterSet
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    pagination_class = ProjectListPagination

    def get_queryset(self):
        serializer = GetFieldsSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data.get('include')
        projects = Project.objects.with_counts(fields=fields).filter(
            organization=self.request.user.active_organization
        )

        # Only annotate FSM state for UI/API consumption when both feature flags are enabled
        if flag_set('fflag_feat_fit_568_finite_state_management', user=self.request.user) and flag_set(
            'fflag_feat_fit_710_fsm_state_fields', user=self.request.user
        ):
            projects = projects.with_state()

        return projects


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Get project by ID',
        description='Retrieve information about a project by project ID.',
        responses={
            '200': OpenApiResponse(
                description='Project information',
                response=ProjectSerializer,
                examples=[
                    OpenApiExample(
                        name='response',
                        value={
                            'id': 1,
                            'title': 'My project',
                            'description': 'My first project',
                            'label_config': '<View>[...]</View>',
                            'expert_instruction': 'Label all cats',
                            'show_instruction': True,
                            'show_skip_button': True,
                            'enable_empty_annotation': True,
                            'show_annotation_history': True,
                            'organization': 1,
                            'color': '#FF0000',
                            'maximum_annotations': 1,
                            'is_published': True,
                            'model_version': '1.0.0',
                            'is_draft': False,
                            'created_by': {
                                'id': 1,
                                'first_name': 'Jo',
                                'last_name': 'Doe',
                                'email': 'manager@humansignal.com',
                            },
                            'created_at': '2023-08-24T14:15:22Z',
                            'min_annotations_to_start_training': 0,
                            'start_training_on_annotation_update': True,
                            'show_collab_predictions': True,
                            'num_tasks_with_annotations': 10,
                            'task_number': 100,
                            'useful_annotation_number': 10,
                            'ground_truth_number': 5,
                            'skipped_annotations_number': 0,
                            'total_annotations_number': 10,
                            'total_predictions_number': 0,
                            'sampling': 'Sequential sampling',
                            'show_ground_truth_first': True,
                            'show_overlap_first': True,
                            'overlap_cohort_percentage': 100,
                            'task_data_login': 'user',
                            'task_data_password': 'secret',
                            'control_weights': {},
                            'parsed_label_config': '{"tag": {...}}',
                            'evaluate_predictions_automatically': False,
                            'config_has_control_tags': True,
                            'skip_queue': 'REQUEUE_FOR_ME',
                            'reveal_preannotations_interactively': True,
                            'pinned_at': '2023-08-24T14:15:22Z',
                            'finished_task_number': 10,
                            'queue_total': 10,
                            'queue_done': 100,
                        },
                        media_type='application/json',
                    )
                ],
            )
        },
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'get',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='delete',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Delete project',
        description='Delete a project by specified project ID.',
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'delete',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='patch',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Update project',
        description='Update the project settings for a specific project.',
        request=ProjectSerializer,
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'update',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectAPI(generics.RetrieveUpdateDestroyAPIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    queryset = Project.objects.with_counts()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        DELETE=all_permissions.projects_delete,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        POST=all_permissions.projects_create,
    )
    serializer_class = ProjectSerializer

    redirect_route = 'projects:project-detail'
    redirect_kwarg = 'pk'

    def get_queryset(self):
        serializer = GetFieldsSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data.get('include')
        projects = Project.objects.with_counts(fields=fields).filter(
            organization=self.request.user.active_organization
        )

        # Only annotate FSM state for UI/API consumption when both feature flags are enabled
        if flag_set('fflag_feat_fit_568_finite_state_management', user=self.request.user) and flag_set(
            'fflag_feat_fit_710_fsm_state_fields', user=self.request.user
        ):
            projects = projects.with_state()

        return projects

    def get(self, request, *args, **kwargs):
        return super(ProjectAPI, self).get(request, *args, **kwargs)

    @api_webhook_for_delete(WebhookAction.PROJECT_DELETED)
    def delete(self, request, *args, **kwargs):
        return super(ProjectAPI, self).delete(request, *args, **kwargs)

    @api_webhook(WebhookAction.PROJECT_UPDATED)
    def patch(self, request, *args, **kwargs):
        project = self.get_object()
        label_config = self.request.data.get('label_config')

        # config changes can break view, so we need to reset them
        if label_config:
            try:
                _has_changes = config_essential_data_has_changed(label_config, project.label_config)
            except KeyError:
                pass

        return super(ProjectAPI, self).patch(request, *args, **kwargs)

    def perform_destroy(self, instance):
        # we don't need to relaculate counters if we delete whole project
        with temporary_disconnect_all_signals():
            instance.delete()

    @extend_schema(exclude=True)
    @api_webhook(WebhookAction.PROJECT_UPDATED)
    def put(self, request, *args, **kwargs):
        return super(ProjectAPI, self).put(request, *args, **kwargs)


# @method_decorator(
#     name='get',
#     decorator=extend_schema(
#         tags=['Projects'],
#         summary='Get next task to label',
#         description="""
#     Get the next task for labeling. If you enable Machine Learning in
#     your project, the response might include a "predictions"
#     field. It contains a machine learning prediction result for
#     this task.
#     """,
#         responses={200: TaskWithAnnotationsAndPredictionsAndDraftsSerializer()},
#     ),
# )
# leaving this method decorator info in case we put it back in swagger API docs
@extend_schema(exclude=True)
class ProjectNextTaskAPI(generics.RetrieveAPIView):
    permission_required = all_permissions.tasks_view
    serializer_class = TaskWithAnnotationsAndPredictionsAndDraftsSerializer
    queryset = Project.objects.all()

    def get(self, request, *args, **kwargs):
        project = self.get_object()
        dm_queue = filters_ordering_selected_items_exist(request.data)
        prepared_tasks = get_prepared_queryset(request, project)
        quality_check = request.GET.get('quality_check') == '1' or (
            isinstance(request.data, dict) and request.data.get('quality_check') == 1
        )

        next_task, queue_info = get_next_task(
            request.user, prepared_tasks, project, dm_queue, quality_check=quality_check
        )

        if next_task is None:
            raise NotFound(f'There are no tasks for {request.user}')

        # serialize task
        context = {'request': request, 'project': project, 'resolve_uri': True, 'annotations': False}
        serializer = NextTaskSerializer(next_task, context=context)
        response = serializer.data

        response['queue'] = queue_info
        if quality_check:
            quality_checked, total_tasks, manual_check_percentage, _quality_score = _qc_progress_for_project(project)
            response['quality_progress'] = quality_checked
            response['total_tasks'] = total_tasks
            response['manual_check_percentage'] = manual_check_percentage
        return Response(response)


@extend_schema(exclude=True)
class LabelStreamHistoryAPI(generics.RetrieveAPIView):
    permission_required = all_permissions.tasks_view
    queryset = Project.objects.all()

    def get(self, request, *args, **kwargs):
        project = self.get_object()

        history = get_label_stream_history(request.user, project)

        return Response(history)


@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Validate label config',
        description='Validate an arbitrary labeling configuration.',
        responses={
            204: OpenApiResponse(description='Validation success'),
            400: OpenApiResponse(description='Validation failed'),
        },
        request=ProjectLabelConfigSerializer,
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class LabelConfigValidateAPI(generics.CreateAPIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    permission_classes = (AllowAny,)
    serializer_class = ProjectLabelConfigSerializer

    def post(self, request, *args, **kwargs):
        return super(LabelConfigValidateAPI, self).post(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except RestValidationError as exc:
            context = self.get_exception_handler_context()
            response = exception_handler(exc, context)
            response = self.finalize_response(request, response)
            return response

        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Projects'],
        operation_id='api_projects_validate_label_config',
        summary='Validate project label config',
        description='Determine whether the label configuration for a specific project is valid.',
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.INT,
                location='path',
                description='A unique integer value identifying this project.',
            ),
        ],
        request=ProjectLabelConfigSerializer,
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'validate_label_config',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectLabelConfigValidateAPI(generics.RetrieveAPIView):
    """Validate label config"""

    parser_classes = (JSONParser, FormParser, MultiPartParser)
    serializer_class = ProjectLabelConfigSerializer
    permission_required = all_permissions.projects_change
    queryset = Project.objects.all()

    def post(self, request, *args, **kwargs):
        project = self.get_object()
        label_config = self.request.data.get('label_config')
        if not label_config:
            raise RestValidationError('Label config is not set or is empty')

        # check new config includes meaningful changes
        has_changed = config_essential_data_has_changed(label_config, project.label_config)
        project.validate_config(label_config, strict=True)
        return Response({'config_essential_data_has_changed': has_changed}, status=status.HTTP_200_OK)

    @extend_schema(exclude=True)
    def get(self, request, *args, **kwargs):
        return super(ProjectLabelConfigValidateAPI, self).get(request, *args, **kwargs)


class ProjectSummaryAPI(generics.RetrieveAPIView):
    parser_classes = (JSONParser,)
    serializer_class = ProjectSummarySerializer
    permission_required = all_permissions.projects_view
    queryset = ProjectSummary.objects.all()

    @extend_schema(exclude=True)
    def get(self, *args, **kwargs):
        return super(ProjectSummaryAPI, self).get(*args, **kwargs)


class ProjectSummaryResetAPI(GetParentObjectMixin, generics.CreateAPIView):
    """This API is useful when we need to reset project.summary.created_labels and created_labels_drafts
    and recalculate them from scratch. It's hard to correctly follow all changes in annotation region
    labels and these fields aren't calculated properly after some time. Label config changes are not allowed
    when these changes touch any labels from these created_labels* dictionaries.
    """

    parser_classes = (JSONParser,)
    parent_queryset = Project.objects.all()
    permission_required = ViewClassPermission(
        POST=all_permissions.projects_reset_cache,
    )

    @extend_schema(exclude=True)
    def post(self, *args, **kwargs):
        project = self.parent_object
        summary = project.summary
        start_job_async_or_sync(
            recalculate_created_annotations_and_labels_from_scratch,
            project,
            summary,
            organization_id=self.request.user.active_organization.id,
        )
        return Response(status=status.HTTP_200_OK)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Get project import info',
        description='Return data related to async project import operation',
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.INT,
                location='path',
                description='A unique integer value identifying this project import.',
            ),
        ],
        extensions={
            'x-fern-sdk-group-name': 'tasks',
            'x-fern-sdk-method-name': 'create_many_status',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectImportAPI(generics.RetrieveAPIView):
    permission_required = all_permissions.projects_change
    permission_classes = api_settings.DEFAULT_PERMISSION_CLASSES + [ProjectImportPermission]
    parser_classes = (JSONParser,)
    serializer_class = ProjectImportSerializer
    queryset = ProjectImport.objects.all()
    lookup_url_kwarg = 'import_pk'


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Get project reimport info',
        description='Return data related to async project reimport operation',
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.INT,
                location='path',
                description='A unique integer value identifying this project reimport.',
            ),
        ],
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class ProjectReimportAPI(generics.RetrieveAPIView):
    permission_required = all_permissions.projects_change
    permission_classes = api_settings.DEFAULT_PERMISSION_CLASSES + [ProjectImportPermission]
    parser_classes = (JSONParser,)
    serializer_class = ProjectReimportSerializer
    queryset = ProjectReimport.objects.all()
    lookup_url_kwarg = 'reimport_pk'


@method_decorator(
    name='delete',
    decorator=extend_schema(
        tags=['Projects'],
        summary='Delete all tasks',
        description='Delete all tasks from a specific project.',
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.INT,
                location='path',
                description='A unique integer value identifying this project.',
            ),
        ],
        extensions={
            'x-fern-sdk-group-name': 'tasks',
            'x-fern-sdk-method-name': 'delete_all_tasks',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],  # TODO: deprecate this endpoint in favor of tasks:tasks-list
        summary='List project tasks',
        description="""
            Retrieve a paginated list of tasks for a specific project. For example, use the following cURL command:
            ```bash
            curl -X GET {}/api/projects/{{id}}/tasks/?page=1&page_size=10 -H 'Authorization: Token abc123'
            ```
        """.format(
            settings.HOSTNAME or 'https://localhost:8080'
        ),
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.INT,
                location='path',
                description='A unique integer value identifying this project.',
            ),
        ]
        + paginator_help('tasks', 'Projects')['parameters'],
        extensions={
            'x-fern-audiences': ['internal'],  # TODO: deprecate this endpoint in favor of tasks:tasks-list
        },
    ),
)
class ProjectTaskListAPI(GetParentObjectMixin, generics.ListCreateAPIView, generics.DestroyAPIView):
    parser_classes = (JSONParser, FormParser)
    queryset = Task.objects.all()
    parent_queryset = Project.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.tasks_view,
        POST=all_permissions.tasks_change,
        DELETE=all_permissions.tasks_delete,
    )
    serializer_class = TaskSerializer
    redirect_route = 'projects:project-settings'
    redirect_kwarg = 'pk'

    def get_serializer_class(self):
        if self.request.method == 'GET':
            return TaskSimpleSerializer
        else:
            return TaskSerializer

    def filter_queryset(self, queryset):
        project = generics.get_object_or_404(Project.objects.for_user(self.request.user), pk=self.kwargs.get('pk', 0))
        # ordering is deprecated here
        tasks = Task.objects.filter(project=project).order_by('-updated_at')
        page = paginator(tasks, self.request)
        if page:
            return page
        else:
            raise Http404

    def delete(self, request, *args, **kwargs):
        project = generics.get_object_or_404(Project.objects.for_user(self.request.user), pk=self.kwargs['pk'])
        task_ids = list(Task.objects.filter(project=project).values('id'))
        Task.delete_tasks_without_signals(Task.objects.filter(project=project))
        logger.info(f'calling reset project_id={project.id} ProjectTaskListAPI.delete()')
        project.summary.reset()
        emit_webhooks_for_instance(request.user.active_organization, None, WebhookAction.TASKS_DELETED, task_ids)
        return Response(status=204)

    def get(self, *args, **kwargs):
        return super(ProjectTaskListAPI, self).get(*args, **kwargs)

    @extend_schema(exclude=True)
    def post(self, *args, **kwargs):
        return super(ProjectTaskListAPI, self).post(*args, **kwargs)

    def get_serializer_context(self):
        context = super(ProjectTaskListAPI, self).get_serializer_context()
        context['project'] = self.parent_object
        return context

    def perform_create(self, serializer):
        project = self.parent_object
        instance = serializer.save(project=project)
        emit_webhooks_for_instance(
            self.request.user.active_organization, project, WebhookAction.TASKS_CREATED, [instance]
        )
        return instance


# 模板分组英文到中文的汉化映射（用于 /api/templates 接口返回）
GROUP_LABELS_ZH = {
    'Computer Vision': '计算机视觉',
    'Natural Language Processing': '自然语言处理',
    'Audio/Speech Processing': '音频/语音处理',
    'Conversational AI': '对话式人工智能',
    'Chat': '对话/聊天',
    'Ranking & Scoring': '排名与评分',
    'Structured Data Parsing': '结构化数据解析',
    'Time Series Analysis': '时间序列分析',
    'Videos': '视频',
    'Generative AI': '生成式人工智能',
    'BIM Model': 'BIM模型',
    'Point Cloud': '3D点阵',
    'Community Contributions': '社区贡献',
    'Custom Template': '自定义模板',
}

# 仅在「标注模板管理」页隐藏的分组（英文 group 键，大小写不敏感匹配）
# 不影响 /api/templates（任务创建等场景仍可见完整列表，除非另有 VERSION_EDITION 等逻辑）
TEMPLATE_MANAGEMENT_HIDDEN_GROUPS = frozenset({'community contributions', 'custom template'})


def read_templates_and_groups():
    from core.utils.io import get_annotation_templates_dir

    annotation_templates_dir = get_annotation_templates_dir()
    configs = []
    for config_file in iter_annotation_template_configs(annotation_templates_dir):
        config = read_yaml(config_file)
        # 稳定标识：模板目录名，不随 title 汉化变化；供提示词/配置 API 使用
        config['template_key'] = config_file.parent.name

        if settings.VERSION_EDITION != 'Community':
            if config.get('group', '').lower() == 'community contributions':
                continue

        if config.get('image', '').startswith('/static') and settings.HOSTNAME:
            # if hostname set manually, create full image urls
            config['image'] = settings.HOSTNAME + config['image']
        # 为每个模板添加汉化后的分组显示名（保留 group 英文键供前端筛选使用）
        group_key = config.get('group', '')
        config['group_label'] = GROUP_LABELS_ZH.get(group_key, group_key)
        configs.append(config)
    from core.utils.io import get_annotation_template_groups_file

    template_groups_file = get_annotation_template_groups_file()
    with open(template_groups_file, encoding='utf-8') as f:
        groups = f.read().splitlines()

    if settings.VERSION_EDITION != 'Community':
        groups = [group for group in groups if group.lower() != 'community contributions']

    # 汉化后的分组列表（与 groups 顺序一致，供展示使用）
    groups_labels = [GROUP_LABELS_ZH.get(g, g) for g in groups]

    logger.debug(f'{len(configs)} templates found.')
    return {'templates': configs, 'groups': groups, 'groups_labels': groups_labels}


def read_templates_and_groups_for_management():
    """
    系统标注模板管理页（GET /api/tasks-center/system-templates/）专用列表。
    在 read_templates_and_groups 结果上移除「社区贡献」「自定义」两类分组及下属模板。
    """
    from projects.template_preview import management_preview_image_url

    data = read_templates_and_groups()
    groups = [g for g in data['groups'] if g.strip().lower() not in TEMPLATE_MANAGEMENT_HIDDEN_GROUPS]
    groups_labels = [GROUP_LABELS_ZH.get(g, g) for g in groups]
    templates = []
    for template in data['templates']:
        if (template.get('group') or '').strip().lower() in TEMPLATE_MANAGEMENT_HIDDEN_GROUPS:
            continue
        enriched = dict(template)
        template_id = enriched.get('template_key') or enriched.get('title') or enriched.get('name') or ''
        if template_id:
            try:
                from projects.template_prompts import find_system_template_yaml

                config_file, template_config = find_system_template_yaml(str(template_id))
                if config_file and template_config is not None:
                    enriched['preview_image_url'] = management_preview_image_url(
                        str(template_id),
                        template_config,
                        pathlib.Path(config_file).parent,
                    )
            except Exception:
                logger.debug('Failed to build preview_image_url for template %s', template_id, exc_info=True)
        templates.append(enriched)
    return {**data, 'groups': groups, 'groups_labels': groups_labels, 'templates': templates}


@extend_schema(exclude=True)
class TemplateListAPI(generics.ListAPIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    permission_required = all_permissions.projects_view

    def list(self, request, *args, **kwargs):
        # 实时读取模板目录，确保导入后新任务可立即看到最新系统模板
        return Response(read_templates_and_groups())


@extend_schema(exclude=True)
class ProjectSampleTask(generics.RetrieveAPIView):
    parser_classes = (JSONParser,)
    queryset = Project.objects.all()
    permission_required = all_permissions.projects_view
    serializer_class = ProjectSerializer

    def post(self, request, *args, **kwargs):
        label_config = self.request.data.get('label_config')
        include_annotation_and_prediction = self.request.data.get('include_annotation_and_prediction', False)

        if not label_config:
            raise RestValidationError('Label config is not set or is empty')

        project = self.get_object()

        if include_annotation_and_prediction:
            try:
                label_interface = LabelInterface(label_config)
                complete_task = label_interface.generate_complete_sample_task(raise_on_failure=True)
                # set the annotation's user id to the current user instead of -1
                user_id = request.user.id
                for annotation in complete_task['annotations']:
                    annotation['completed_by'] = user_id
                return Response({'sample_task': complete_task}, status=200)
            except Exception as e:
                logger.error(
                    f'Error generating enhanced sample task, falling back to original method: {str(e)}. Label config: {label_config}'
                )
                # Fallback to project.get_sample_task if LabelInterface.generate_complete_sample_task failed
                return Response({'sample_task': project.get_sample_task(label_config)}, status=200)
        else:
            # Use the simple sample task generation method
            return Response({'sample_task': project.get_sample_task(label_config)}, status=200)


@extend_schema(exclude=True)
class ProjectModelVersions(generics.RetrieveAPIView):
    parser_classes = (JSONParser,)
    permission_required = all_permissions.projects_view

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def get(self, request, *args, **kwargs):
        project = self.get_object()
        serializer = ProjectModelVersionParamsSerializer(data=self.request.query_params)
        serializer.is_valid(raise_exception=True)
        extended = serializer.validated_data.get('extended', False)
        include_live_models = serializer.validated_data.get('include_live_models', False)
        limit = serializer.validated_data.get('limit', None)
        data = project.get_model_versions(with_counters=True, extended=extended, limit=limit)

        if extended:
            serializer_models = None
            serializer = ProjectModelVersionExtendedSerializer(data, many=True)

            if include_live_models:
                ml_models = project.get_ml_backends()
                serializer_models = MLBackendSerializer(ml_models, many=True)

            return Response({'static': serializer.data, 'live': serializer_models and serializer_models.data})
        else:
            return Response(data=data)

    def delete(self, request, *args, **kwargs):
        project = self.get_object()
        model_version = request.data.get('model_version', None)

        if not model_version:
            raise RestValidationError('model_version param is required')

        count = project.delete_predictions(model_version=model_version)

        return Response(data=count)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Projects'],
        summary='List unique annotators for project',
        description='Return unique users who have submitted annotations in the specified project.',
        responses={
            200: OpenApiResponse(
                description='List of annotator users',
                response=UserSimpleSerializer(many=True),
            )
        },
        extensions={
            'x-fern-sdk-group-name': 'projects',
            'x-fern-sdk-method-name': 'list_unique_annotators',
            'x-fern-audiences': ['public'],
        },
    ),
)
class ProjectAnnotatorsAPI(generics.RetrieveAPIView):
    permission_required = all_permissions.projects_view
    queryset = Project.objects.all()

    def get(self, request, *args, **kwargs):
        project = self.get_object()
        annotator_ids = list(
            Annotation.objects.filter(project=project, completed_by_id__isnull=False)
            .values_list('completed_by_id', flat=True)
            .distinct()
        )
        users = User.objects.filter(id__in=annotator_ids).prefetch_related('om_through').order_by('id')
        data = UserSimpleSerializer(users, many=True, context={'request': request}).data
        return Response(data)


@extend_schema(
    tags=['Projects'],
    summary='获取质检报告详情',
    description='获取项目的质检报告详情，包括合规性检查、质检报告详情和任务统计',
    responses={
        200: OpenApiResponse(
            description='质检报告详情',
            response={
                'type': 'object',
                'properties': {
                    'project': {'type': 'object'},
                    'compliance': {'type': 'object'},
                    'report_details': {'type': 'object'},
                    'task_statistics': {'type': 'object'},
                },
            },
        )
    },
)
class ProjectQualityReportAPI(generics.RetrieveAPIView):
    """质检报告详情API"""
    permission_required = all_permissions.projects_view
    queryset = Project.objects.all()

    def get(self, request, *args, **kwargs):
        from tasks.choices import TaskStatusChoices
        from projects.choices import ProjectStatusChoices

        project = self.get_object()

        # 从task_config中获取质检报告数据（非草稿用 task_config，否则合并 task_config_draft 以读取抽样检查比例）
        task_config = project.task_config or {}
        task_config_draft = getattr(project, 'task_config_draft', None) or {}
        quality_report = task_config.get('quality_report', {})

        # 子任务总数（用于抽检比例计算）
        total_tasks = getattr(project, 'task_number', None)
        if total_tasks is None:
            total_tasks = Task.objects.filter(project=project).count()
        total_tasks = total_tasks or 0
        # 已经质检的子任务数 / 质量分数（口径与任务中心一致）
        # quality_score = 质检首次通过率；分母见 tasks.quality_stats.quality_score_denominator_q
        from tasks.quality_stats import (
            quality_report_accepted_q,
            quality_report_rejected_q,
            quality_score_denominator_q,
            quality_score_first_pass_q,
        )

        quality_checked_qs = Task.objects.filter(project=project).filter(quality_score_denominator_q())
        quality_checked_count = quality_checked_qs.count()
        first_pass_count = Task.objects.filter(project=project).filter(quality_score_first_pass_q()).count()
        quality_score_value = round(float(first_pass_count) / quality_checked_count * 100, 2) if quality_checked_count else None
        # 抽检样本数/接受/驳回：与 quality_score_denominator 一致；任务结束后子任务为「已完成」时仍统计，不依赖「审核中/整改中」瞬时状态
        accepted_count = Task.objects.filter(project=project).filter(quality_report_accepted_q()).count()
        rejected_count = Task.objects.filter(project=project).filter(quality_report_rejected_q()).count()
        total_samples = accepted_count + rejected_count
        # 抽检比例实际值 = 已经质检的子任务数 / 子任务总数 * 100；要求仅依据任务配置「抽样检查比例」（存于 manual_check_percentage）
        # manual_check_percentage 不可为 null，默认 100 表示 100%；0 为有效值（不用 or 判断）
        _raw_pct = task_config.get('manual_check_percentage')
        if _raw_pct is None:
            _raw_pct = task_config_draft.get('manual_check_percentage')
        if _raw_pct is None:
            _raw_pct = 100
        if _raw_pct is not None and isinstance(_raw_pct, (int, float)) and 0 < _raw_pct <= 1:
            sampling_requirement_pct = int(round(_raw_pct * 100))
        elif _raw_pct is not None:
            try:
                sampling_requirement_pct = int(float(_raw_pct))
            except (TypeError, ValueError):
                sampling_requirement_pct = None
        else:
            sampling_requirement_pct = None  # 未配置，不随意展示
        sampling_actual_pct = round(quality_checked_count / total_tasks * 100, 2) if total_tasks else 0
        sampling_checked = (
            sampling_actual_pct >= sampling_requirement_pct
            if sampling_requirement_pct is not None
            else False
        )
        sampling_requirement_text = f'≥{sampling_requirement_pct}%' if sampling_requirement_pct is not None else '未配置'
        sampling_rate_computed = {
            'actual': f'{sampling_actual_pct}%',
            'requirement': sampling_requirement_text,
            'checked': sampling_checked,
        }

        # 质量分数合规性：要求来自任务质量配置 min_quality_score；实际来自质量分数统计口径
        min_quality_score = task_config.get('min_quality_score')
        if min_quality_score is None:
            min_quality_score = task_config_draft.get('min_quality_score')
        if min_quality_score is not None:
            try:
                min_quality_score = int(min_quality_score)
            except (TypeError, ValueError):
                min_quality_score = None

        def _fmt_pct(value):
            if value is None:
                return '-'
            try:
                v = float(value)
            except (TypeError, ValueError):
                return '-'
            if abs(v - int(v)) < 1e-9:
                return f'{int(v)}%'
            text = f'{v:.2f}'.rstrip('0').rstrip('.')
            return f'{text}%'

        quality_score_requirement_text = f'≥{min_quality_score}%' if min_quality_score is not None else '未配置'
        quality_score_actual_text = _fmt_pct(quality_score_value)
        quality_score_checked = (
            (quality_score_value is not None and min_quality_score is not None and quality_score_value >= min_quality_score)
            if min_quality_score is not None
            else False
        )
        quality_score_computed = {
            'actual': quality_score_actual_text,
            'requirement': quality_score_requirement_text,
            'checked': quality_score_checked,
        }

        # 是否配置专家质检（用于合规性第4项与规范性权重）
        expert_quality_config = task_config.get('expert_quality_config') or task_config_draft.get('expert_quality_config') or []
        has_expert_quality = bool(expert_quality_config and isinstance(expert_quality_config, list) and len(expert_quality_config) > 0)

        # 合规性检查结果：抽检比例由后端计算且不可编辑；其余从 quality_report 读取；专家质检结果按是否配置
        compliance_stored = quality_report.get('compliance', {
            'scoring_basis': {'checked': False, 'actual': '符合', 'requirement': '符合GB/T 42755-2023'},
            'participant_role': {'checked': False, 'actual': '符合', 'requirement': '普通质检员'},
            'expert_result': {'checked': False, 'actual': '符合', 'requirement': '专家质检通过率 ≥ 95%'},
        })
        expert_result_stored = compliance_stored.get('expert_result', {'checked': False, 'actual': '符合', 'requirement': '专家质检通过率 ≥ 95%'})
        if has_expert_quality:
            expert_result_computed = {
                'requirement': '专家质检通过率 ≥ 95%',
                'actual': expert_result_stored.get('actual', '符合'),
                'checked': expert_result_stored.get('checked', False),
            }
        else:
            expert_result_computed = {
                'requirement': '专家质检通过率 ≥ 95%',
                'actual': '不涉及',
                'checked': True,  # 不涉及时结论视为通过，不拉低合规性结论
            }
        compliance = {
            'sampling_rate': sampling_rate_computed,
            'quality_score': quality_score_computed,
            'scoring_basis': compliance_stored.get('scoring_basis', {'checked': False, 'actual': '符合', 'requirement': '符合GB/T 42755-2023'}),
            'participant_role': compliance_stored.get('participant_role', {'checked': False, 'actual': '符合', 'requirement': '普通质检员'}),
            'expert_result': expert_result_computed,
        }

        # 规范性分数：按 4 项拆分计算，每项 25 分（专家质检暂时隐藏，不参与规范性计算）
        normative_score = (
            (25 if sampling_rate_computed.get('checked') else 0)
            + (25 if quality_score_computed.get('checked') else 0)
            + (25 if compliance_stored.get('scoring_basis', {}).get('checked') else 0)
            + (25 if compliance_stored.get('participant_role', {}).get('checked') else 0)
        )

        # 质检报告详情（规范性由合规性计算；准确性由最终通过/抽检样本数计算）
        report_details_stored = quality_report.get('report_details', {
            'normative_score': None,
            'accuracy_score': None,
            'conclusion': '',
        })
        # 准确性 = 最终通过个数 / 抽检样本数 * 100，保留2位四舍五入，不支持填写、直接展示
        total_samples_for_report = accepted_count + rejected_count
        accuracy_score = round(accepted_count / total_samples_for_report * 100, 2) if total_samples_for_report else None
        report_details = {
            'normative_score': normative_score,
            'accuracy_score': accuracy_score,
            'conclusion': report_details_stored.get('conclusion', ''),
        }

        # 项目基本信息
        project_data = {
            'id': project.id,
            'title': project.title,
            'project_status': project.project_status,
            'task_number_code': project.task_number_code,
            'planned_end_time': project.planned_end_time.isoformat() if project.planned_end_time else None,
        }

        # 审核报告页头信息：统一展示“数据源/数据源类型”。
        # 注意：历史/兼容场景里，task_config.dataset_id 可能存的是 Dataset.id 或 DataSource.id
        # （并且 data_source_id 与 dataset_id 可能会互相同步）。
        data_source_name = ''
        data_source_type = ''
        data_source_type_label = ''
        try:
            config_for_header = task_config if isinstance(task_config, dict) and task_config else task_config_draft
            related_id = (config_for_header or {}).get('data_source_id') or (config_for_header or {}).get('dataset_id')

            if related_id:
                from datasets.models import Dataset
                from data_sources.models import DataSource

                dataset = Dataset.objects.select_related('data_source').filter(id=related_id).first()
                if dataset and dataset.data_source:
                    ds = dataset.data_source
                else:
                    # fallback: treat related_id as DataSource.id
                    ds = DataSource.objects.filter(id=related_id).first()

                if ds:
                    data_source_name = getattr(ds, 'name', '') or ''
                    data_source_type = getattr(ds, 'storage_type', '') or ''
                    try:
                        data_source_type_label = ds.get_storage_type_display() or data_source_type
                    except Exception:
                        data_source_type_label = data_source_type
        except Exception:
            # 头部信息不应阻塞报告接口返回
            pass

        # 获取任务总数：如果project有task_number注解则使用，否则直接计算
        total_tasks = getattr(project, 'task_number', None)
        if total_tasks is None:
            total_tasks = Task.objects.filter(project=project).count()
        project_data.update({
            'data_source_name': data_source_name,
            'data_source_type': data_source_type,
            'data_source_type_label': data_source_type_label,
            'total_samples': total_tasks or 0,
        })

        data = {
            'project': project_data,
            'has_expert_quality': has_expert_quality,
            'compliance': compliance,
            'report_details': report_details,
            'task_statistics': {
                'total_samples': total_samples,
                'accepted_count': accepted_count,
                'rejected_count': rejected_count,
            },
            'quality_checker_note': quality_report.get('quality_checker_note', ''),
            'reviewer_note': quality_report.get('reviewer_note', ''),
        }

        return Response(data)


@extend_schema(
    tags=['Projects'],
    summary='更新合规性检查结果',
    description='质检员更新合规性检查结果',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'sampling_rate': {'type': 'object'},
                'scoring_basis': {'type': 'object'},
                'participant_role': {'type': 'object'},
            },
        },
    },
)
class ProjectQualityReportComplianceAPI(generics.UpdateAPIView):
    """更新合规性检查结果API"""
    permission_required = all_permissions.projects_change
    queryset = Project.objects.all()
    http_method_names = ['patch']

    def patch(self, request, *args, **kwargs):
        project = self.get_object()
        task_config = project.task_config or {}
        
        if 'quality_report' not in task_config:
            task_config['quality_report'] = {}

        compliance = task_config['quality_report'].get('compliance', {})
        # 抽检比例合规性/质量分数要求由后端计算，不允许前端修改；
        # 仅更新 scoring_basis、participant_role、expert_result（仅当配置了专家质检时）
        data = {k: v for k, v in (request.data or {}).items() if k not in ('sampling_rate', 'quality_score')}
        expert_config = task_config.get('expert_quality_config') or []
        has_expert_quality = bool(expert_config and isinstance(expert_config, list) and len(expert_config) > 0)
        if not has_expert_quality and 'expert_result' in data:
            data.pop('expert_result', None)
        compliance.update(data)
        task_config['quality_report']['compliance'] = compliance

        project.task_config = task_config
        project.save(update_fields=['task_config'])

        return Response({'message': '更新成功', 'compliance': compliance})


@extend_schema(
    tags=['Projects'],
    summary='更新质检报告详情',
    description='质检员更新质检报告详情（规范性、准确性由合规性计算不可编辑，仅可更新质检结论）',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'conclusion': {'type': 'string'},
            },
        },
    },
)
class ProjectQualityReportDetailsAPI(generics.UpdateAPIView):
    """更新质检报告详情API（仅可更新质检结论）"""
    permission_required = all_permissions.projects_change
    queryset = Project.objects.all()
    http_method_names = ['patch']

    def patch(self, request, *args, **kwargs):
        project = self.get_object()
        task_config = project.task_config or {}
        
        if 'quality_report' not in task_config:
            task_config['quality_report'] = {}

        report_details = task_config['quality_report'].get('report_details', {})
        # 规范性、准确性由合规性计算，不支持填写；仅更新质检结论
        if 'conclusion' in (request.data or {}):
            report_details['conclusion'] = request.data.get('conclusion', '')
        task_config['quality_report']['report_details'] = report_details

        project.task_config = task_config
        project.save(update_fields=['task_config'])

        return Response({'message': '更新成功', 'report_details': report_details})


@extend_schema(
    tags=['Projects'],
    summary='提交审核',
    description='质检员提交质检报告，将项目状态切换为审核中',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'quality_checker_note': {'type': 'string'},
            },
        },
    },
)
class ProjectQualityReportSubmitAPI(generics.GenericAPIView):
    """提交审核API"""
    permission_required = all_permissions.projects_change
    queryset = Project.objects.all()

    def post(self, request, *args, **kwargs):
        from projects.choices import ProjectStatusChoices
        from django.db import transaction

        project = self.get_object()

        # 检查项目状态是否允许提交审核
        if project.project_status not in [ProjectStatusChoices.QUALITY_CHECKING, ProjectStatusChoices.RECHECK]:
            return Response(
                {'error': f'项目状态为{project.project_status}，不能提交审核'},
                status=status.HTTP_400_BAD_REQUEST
            )

        quality_checker_note = request.data.get('quality_checker_note', '')

        with transaction.atomic():
            # 更新质检报告备注
            task_config = project.task_config or {}
            if 'quality_report' not in task_config:
                task_config['quality_report'] = {}
            task_config['quality_report']['quality_checker_note'] = quality_checker_note
            project.task_config = task_config

            # 更新项目状态为审核中
            project.project_status = ProjectStatusChoices.REVIEWING
            project.save(update_fields=['task_config', 'project_status'])

        return Response({'message': '提交审核成功', 'project_status': project.project_status})


@extend_schema(
    tags=['Projects'],
    summary='审核操作',
    description='审核员审核质检报告，可以通过或打回',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'action': {'type': 'string', 'enum': ['approve', 'reject']},
                'reviewer_note': {'type': 'string'},
            },
        },
    },
)
class ProjectQualityReportReviewAPI(generics.GenericAPIView):
    """审核操作API"""
    permission_required = all_permissions.projects_change
    queryset = Project.objects.all()

    def post(self, request, *args, **kwargs):
        from projects.choices import ProjectStatusChoices
        from django.db import transaction

        project = self.get_object()

        # 检查项目状态是否允许审核
        if project.project_status not in [ProjectStatusChoices.REVIEWING, ProjectStatusChoices.RECHECKING]:
            return Response(
                {'error': f'项目状态为{project.project_status}，不能进行审核操作'},
                status=status.HTTP_400_BAD_REQUEST
            )

        action = request.data.get('action')
        reviewer_note = request.data.get('reviewer_note', '')

        if action not in ['approve', 'reject']:
            return Response(
                {'error': 'action参数必须是approve或reject'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from tasks.choices import TaskStatusChoices
        from tasks.models import Task

        with transaction.atomic():
            project = Project.objects.select_for_update().get(pk=project.pk)
            if project.project_status not in [ProjectStatusChoices.REVIEWING, ProjectStatusChoices.RECHECKING]:
                return Response(
                    {'error': f'项目状态为{project.project_status}，不能进行审核操作'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # 更新审核备注
            task_config = project.task_config or {}
            if 'quality_report' not in task_config:
                task_config['quality_report'] = {}
            task_config['quality_report']['reviewer_note'] = reviewer_note
            project.task_config = task_config

            # 根据操作更新项目状态（整任务审核，不按子任务）
            if action == 'approve':
                project.project_status = ProjectStatusChoices.COMPLETED
            elif action == 'reject':
                project.project_status = ProjectStatusChoices.RECHECK

            project.save(update_fields=['task_config', 'project_status'])

            # 已与质检结论同步提交、处于待整任务审核的子任务：与整任务审核结论对齐展示状态；标注中/整改中等不改
            pending_tasks = Task.objects.select_for_update().filter(
                project=project,
                task_status__in=[TaskStatusChoices.REVIEWING, TaskStatusChoices.RECHECKING],
            )
            if action == 'approve':
                pending_tasks.update(task_status=TaskStatusChoices.COMPLETED)
            else:
                for t in pending_tasks:
                    t.task_status = TaskStatusChoices.RECHECK
                    t.quality_check_records = []
                    t.save(update_fields=['task_status', 'quality_check_records'])

        return Response({
            'message': '审核操作成功',
            'project_status': project.project_status,
            'action': action,
        })
