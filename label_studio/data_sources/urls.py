"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import api

app_name = 'data_sources'

router = DefaultRouter()
router.register(r'sources', api.DataSourceViewSet, basename='data-source')

urlpatterns = [
    path('api/data-sources/', include(router.urls)),
]

