"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
# Generated migration for data_sources app

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='DataSource',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(help_text='数据源名称', max_length=255, verbose_name='数据源名称')),
                ('code', models.CharField(help_text='数据源编号，系统自动生成或手动设置', max_length=100, unique=True, verbose_name='数据源编号')),
                ('description', models.TextField(blank=True, help_text='数据源描述信息', null=True, verbose_name='数据源描述')),
                ('category', models.CharField(choices=[('image', '图像'), ('text', '文本'), ('audio', '音频'), ('video', '视频'), ('table', '表格'), ('point_cloud', '点云')], help_text='数据源分类', max_length=50, verbose_name='数据源分类')),
                ('storage_type', models.CharField(choices=[('local', '本地存储'), ('minio', 'MinIO 对象存储'), ('s3', 'AWS S3'), ('oss', '阿里云 OSS'), ('cos', '腾讯云 COS'), ('sftp', 'SFTP'), ('ftp', 'FTP'), ('webdav', 'WebDAV'), ('mysql', 'MySQL'), ('postgresql', 'PostgreSQL'), ('client', '客户端上传')], help_text='存储类型', max_length=50, verbose_name='存储类型')),
                ('connection_config', models.JSONField(default=dict, help_text='存储连接配置信息', verbose_name='连接配置')),
                ('connection_status', models.CharField(choices=[('not_tested', '未测试'), ('success', '连接成功'), ('failed', '连接失败')], default='not_tested', help_text='连接测试状态', max_length=20, verbose_name='连接状态')),
                ('last_connection_test', models.DateTimeField(blank=True, help_text='最后连接测试时间', null=True, verbose_name='最后连接测试时间')),
                ('connection_error', models.TextField(blank=True, help_text='连接失败时的错误信息', null=True, verbose_name='连接错误信息')),
                ('created_at', models.DateTimeField(auto_now_add=True, help_text='创建时间', verbose_name='创建时间')),
                ('updated_at', models.DateTimeField(auto_now=True, help_text='更新时间', verbose_name='更新时间')),
                ('remark', models.TextField(blank=True, help_text='备注信息', null=True, verbose_name='备注')),
                ('created_by', models.ForeignKey(help_text='创建人', null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='created_data_sources', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': '数据源',
                'verbose_name_plural': '数据源',
                'db_table': 'data_sources',
                'ordering': ['-created_at'],
            },
        ),
    ]

