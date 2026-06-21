"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import api

app_name = 'data_standards'

router = DefaultRouter()
router.register(r'standards', api.DataStandardViewSet, basename='data-standard')

urlpatterns = [
    path('api/data-standards/', include(router.urls)),
    # 标准条目相关路由
    path('api/data-standards/items/', api.StandardItemViewSet.as_view({'get': 'list', 'post': 'create'}), name='standard-items-list'),
    path('api/data-standards/items/<int:pk>/', api.StandardItemViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'}), name='standard-item-detail'),
    path('api/data-standards/items/batch/', api.StandardItemViewSet.as_view({'delete': 'batch_delete'}), name='standard-items-batch-delete'),
    # 标准序列相关路由（匹配前端期望的路径格式）
    path('api/data-standards/<int:standardId>/series/', api.get_standard_series_list, name='standard-series-list'),
]

