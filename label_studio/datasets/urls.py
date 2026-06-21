"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import api

app_name = 'datasets'

router = DefaultRouter()
router.register(r'datasets', api.DatasetViewSet, basename='dataset')

urlpatterns = [
    path('api/', include(router.urls)),
    # 批量删除接口
    path('api/datasets/batch/', api.DatasetViewSet.as_view({'delete': 'batch_delete'}), name='datasets-batch-delete'),
]

