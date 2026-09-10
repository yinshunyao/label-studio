"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from core.views import spa_view


def task_page(request, pk):
    return spa_view(request, pk=pk)
