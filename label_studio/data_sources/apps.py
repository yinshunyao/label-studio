"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
from django.apps import AppConfig


class DataSourcesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'data_sources'
    verbose_name = 'Data Sources'

