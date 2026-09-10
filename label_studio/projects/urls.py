"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.urls import include, path, re_path

from . import api, task_stats_api, tasks_center_api, views

app_name = 'projects'

# reverse for projects:name
_urlpatterns = [
    path('', views.project_list, name='project-index'),
    path('<int:pk>/settings/', views.project_settings, name='project-settings', kwargs={'sub_path': ''}),
    path('<int:pk>/settings/<sub_path>', views.project_settings, name='project-settings-anything'),
    path('<int:pk>/quality-report/', views.project_quality_report, name='project-quality-report'),
]

# reverse for projects:api:name
_api_urlpatterns = [
    # CRUD
    path('', api.ProjectListAPI.as_view(), name='project-list'),
    path('<int:pk>/', api.ProjectAPI.as_view(), name='project-detail'),
    path('counts/', api.ProjectCountsListAPI.as_view(), name='project-counts-list'),
    # Get next task
    path('<int:pk>/next/', api.ProjectNextTaskAPI.as_view(), name='project-next'),
    # Label stream history
    path('<int:pk>/label-stream-history/', api.LabelStreamHistoryAPI.as_view(), name='label-stream-history'),
    # Validate label config in general
    path('validate/', api.LabelConfigValidateAPI.as_view(), name='label-config-validate'),
    # Validate label config for project
    path('<int:pk>/validate/', api.ProjectLabelConfigValidateAPI.as_view(), name='project-label-config-validate'),
    # Project summary
    path('<int:pk>/summary/', api.ProjectSummaryAPI.as_view(), name='project-summary'),
    # Project summary
    path(
        '<int:pk>/summary/reset/',
        api.ProjectSummaryResetAPI.as_view(),
        name='project-summary-reset',
    ),
    # Project import
    path('<int:pk>/imports/<int:import_pk>/', api.ProjectImportAPI.as_view(), name='project-imports'),
    # Project reimport
    path('<int:pk>/reimports/<int:reimport_pk>/', api.ProjectReimportAPI.as_view(), name='project-reimports'),
    # Tasks list for the project: get and destroy
    path('<int:pk>/tasks/', api.ProjectTaskListAPI.as_view(), name='project-tasks-list'),
    # Generate sample task for this project
    path('<int:pk>/sample-task/', api.ProjectSampleTask.as_view(), name='project-sample-task'),
    # List available model versions
    path('<int:pk>/model-versions/', api.ProjectModelVersions.as_view(), name='project-model-versions'),
    # List all annotators for project
    path('<int:pk>/annotators/', api.ProjectAnnotatorsAPI.as_view(), name='project-annotators'),
    # Quality report APIs
    path('<int:pk>/quality-report/', api.ProjectQualityReportAPI.as_view(), name='project-quality-report'),
    path('<int:pk>/quality-report/compliance/', api.ProjectQualityReportComplianceAPI.as_view(), name='project-quality-report-compliance'),
    path('<int:pk>/quality-report/details/', api.ProjectQualityReportDetailsAPI.as_view(), name='project-quality-report-details'),
    path('<int:pk>/quality-report/submit/', api.ProjectQualityReportSubmitAPI.as_view(), name='project-quality-report-submit'),
    path('<int:pk>/quality-report/review/', api.ProjectQualityReportReviewAPI.as_view(), name='project-quality-report-review'),
]

# 任务中心API路由
_api_urlpatterns_tasks_center = [
    path('', tasks_center_api.TasksCenterListAPI.as_view(), name='tasks-center-list'),
    path('system-templates/', tasks_center_api.SystemTemplateListAPI.as_view(), name='system-template-list'),
    path(
        'system-templates/delete/',
        tasks_center_api.SystemTemplateDeleteAPI.as_view(),
        name='system-template-delete',
    ),
    path(
        'system-templates/clone/',
        tasks_center_api.SystemTemplateCloneAPI.as_view(),
        name='system-template-clone',
    ),
    path(
        'system-templates/config/',
        tasks_center_api.SystemTemplateConfigUpdateAPI.as_view(),
        name='system-template-config-update',
    ),
    re_path(
        r'^system-templates/prompts/?$',
        tasks_center_api.SystemTemplatePromptsAPI.as_view(),
        name='system-template-prompts',
    ),
    path(
        'system-templates/preview/',
        tasks_center_api.SystemTemplatePreviewUploadAPI.as_view(),
        name='system-template-preview-upload',
    ),
    path(
        'system-templates/preview-image/',
        tasks_center_api.SystemTemplatePreviewImageAPI.as_view(),
        name='system-template-preview-image',
    ),
    path('system-templates/export/', tasks_center_api.SystemTemplateExportAPI.as_view(), name='system-template-export'),
    path('system-templates/import/', tasks_center_api.SystemTemplateImportAPI.as_view(), name='system-template-import'),
    path('config/', tasks_center_api.TaskConfigCreateAPI.as_view(), name='task-config-create'),
    path('config/<int:pk>/', tasks_center_api.TaskConfigUpdateAPI.as_view(), name='task-config-update'),
    path('config/<int:pk>/retrieve/', tasks_center_api.TaskConfigRetrieveAPI.as_view(), name='task-config-retrieve'),
    path(
        'config/<int:pk>/annotation-import/upload/',
        tasks_center_api.TaskAnnotationImportUploadAPI.as_view(),
        name='task-annotation-import-upload',
    ),
    path(
        'config/label-config-smart-generate/preview/',
        tasks_center_api.TaskLabelConfigSmartGeneratePreviewAPI.as_view(),
        name='task-label-config-smart-generate-preview',
    ),
    path(
        'config/label-config-smart-generate/',
        tasks_center_api.TaskLabelConfigSmartGenerateAPI.as_view(),
        name='task-label-config-smart-generate',
    ),
    path(
        'config/<int:pk>/preannotation-prompt/generate/',
        tasks_center_api.TaskPreAnnotatePromptGenerateAPI.as_view(),
        name='task-preannotation-prompt-generate',
    ),
    path(
        'config/<int:pk>/preannotation-prompt/',
        tasks_center_api.TaskPreAnnotatePromptRetrieveAPI.as_view(),
        name='task-preannotation-prompt-retrieve',
    ),
    path('<int:pk>/start/', tasks_center_api.TaskStartAPI.as_view(), name='task-start'),
    path('<int:pk>/reset/', tasks_center_api.TaskResetAPI.as_view(), name='task-reset'),
    path('<int:pk>/clone/', tasks_center_api.TaskCloneAPI.as_view(), name='task-clone'),
    path('<int:pk>/delete/', tasks_center_api.TaskDeleteAPI.as_view(), name='task-delete'),
    path('<int:pk>/submit/', tasks_center_api.TaskSubmitAPI.as_view(), name='task-submit'),
    path('<int:pk>/stats/', task_stats_api.TaskProductionStatsAPI.as_view(), name='task-production-stats'),
    path('annotators/', tasks_center_api.AnnotatorsListAPI.as_view(), name='annotators-list'),
    path(
        'preannotation-llm-models/',
        tasks_center_api.PreannotationLlmModelsListAPI.as_view(),
        name='preannotation-llm-models-list',
    ),
    path('reviewers/', tasks_center_api.ReviewersListAPI.as_view(), name='reviewers-list'),
    path('quality-checkers/', tasks_center_api.QualityCheckersListAPI.as_view(), name='quality-checkers-list'),
    path('all-users-for-members/', tasks_center_api.AllUsersForMembersAPI.as_view(), name='all-users-for-members'),
    path('recommend-members/', tasks_center_api.RecommendMembersAPI.as_view(), name='recommend-members'),
    # 文件列表视图API
    path('<int:project_id>/files/', tasks_center_api.TaskFileListAPI.as_view(), name='task-file-list'),
    path(
        '<int:project_id>/classification-labels/',
        tasks_center_api.ProjectClassificationLabelAddAPI.as_view(),
        name='project-classification-label-add',
    ),
    path('<int:project_id>/files/batch-annotate/', tasks_center_api.BatchAnnotateAPI.as_view(), name='batch-annotate'),
    path('<int:project_id>/grid-batch-lock/', tasks_center_api.GridBatchLockAPI.as_view(), name='grid-batch-lock'),
    path('<int:project_id>/files/batch-quality-check/', tasks_center_api.BatchQualityCheckAPI.as_view(), name='batch-quality-check'),
    path('<int:project_id>/files/<int:task_id>/quality-check/', tasks_center_api.TaskQualityCheckAPI.as_view(), name='task-quality-check'),
    path('<int:project_id>/files/<int:task_id>/text-content/', tasks_center_api.TaskTextContentSaveAPI.as_view(), name='task-text-content-save'),
    path('<int:project_id>/files/<int:task_id>/operation-logs/', tasks_center_api.TaskOperationLogAPI.as_view(), name='task-operation-logs'),
    path('user-display-settings/', tasks_center_api.UserDisplaySettingsAPI.as_view(), name='user-display-settings'),
]

_api_urlpatterns_templates = [
    path('', api.TemplateListAPI.as_view(), name='template-list'),
]


urlpatterns = [
    path('projects/', include(_urlpatterns)),
    path('api/projects/', include((_api_urlpatterns, app_name), namespace='api')),
    path('api/templates/', include((_api_urlpatterns_templates, app_name), namespace='api-templates')),
    path('api/tasks-center/', include((_api_urlpatterns_tasks_center, app_name), namespace='api-tasks-center')),
]
