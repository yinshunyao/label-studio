"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import api

app_name = 'data_sources'

router = DefaultRouter()
router.register(r'sources', api.DataSourceViewSet, basename='data-source')
router.register(r'business-scenarios', api.BusinessScenarioViewSet, basename='business-scenario')

urlpatterns = [
    path('api/data-sources/ingest/<str:ingest_token>/', api.DataSourceIngestAPI.as_view(), name='data-source-ingest'),
    path('api/data-sources/', include(router.urls)),
    path('api/data-sources/local-storage/browse/', api.LocalStorageBrowserAPI.as_view(), name='local-storage-browse'),
    path('api/data-sources/local-storage/preview/', api.LocalStorageFilePreviewAPI.as_view(), name='local-storage-preview'),
    path(
        'api/data-sources/local-storage/preview-path/<path:relative_path>',
        api.LocalStorageFilePreviewAPI.as_view(),
        name='local-storage-preview-path',
    ),
    path('api/data-sources/sources/<pk>/upload/', api.DataSourceFileUploadAPI.as_view(), name='data-source-upload'),
    path('api/data-sources/files/preview/', api.DataSourceFilePreviewAPI.as_view(), name='data-source-file-preview'),
    path(
        'api/data-sources/bim-preview/prepare/',
        api.BimPreviewPrepareAPI.as_view(),
        name='bim-preview-prepare',
    ),
    path(
        'api/data-sources/bim-preview/assets/<int:asset_id>/',
        api.BimPreviewStatusAPI.as_view(),
        name='bim-preview-status',
    ),
    path(
        'api/data-sources/bim-preview/assets/<int:asset_id>/info/',
        api.BimPreviewInfoAPI.as_view(),
        name='bim-preview-info',
    ),
    path(
        'api/data-sources/sources/<int:source_id>/temporary/',
        api.TemporaryDataSourceCleanupAPI.as_view(),
        name='temporary-data-source-cleanup',
    ),
    path('api/data-sources/files/point-cloud-meta/', api.DataSourcePointCloudMetaAPI.as_view(), name='data-source-point-cloud-meta'),
]

