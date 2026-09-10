"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging

from core.views import spa_view

logger = logging.getLogger(__name__)


def project_list(request):
    return spa_view(request)


def project_settings(request, pk, sub_path):
    return spa_view(request, pk=pk, sub_path=sub_path)


def project_quality_report(request, pk):
    return spa_view(request, pk=pk)
