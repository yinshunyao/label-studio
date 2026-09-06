# Generated manually for BlackHole-backed BIM preview assets.

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0012_datasource_bim_model_data_structure'),
    ]

    operations = [
        migrations.AddField(
            model_name='datasource',
            name='is_temporary',
            field=models.BooleanField(
                default=False,
                help_text='仅用于创建流程中的文件预览，正式保存后置为否',
                verbose_name='是否临时数据源',
            ),
        ),
        migrations.CreateModel(
            name='BimPreviewAsset',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('source_path', models.CharField(max_length=1000, verbose_name='源文件路径')),
                ('source_fingerprint', models.CharField(blank=True, default='', max_length=64, verbose_name='源文件版本指纹')),
                ('source_size', models.BigIntegerField(blank=True, null=True, verbose_name='源文件大小')),
                (
                    'status',
                    models.CharField(
                        choices=[
                            ('pending', '等待处理'),
                            ('uploading', '上传中'),
                            ('converting', '转换中'),
                            ('ready', '可预览'),
                            ('failed', '处理失败'),
                            ('cleanup_pending', '等待清理'),
                        ],
                        default='pending',
                        max_length=20,
                        verbose_name='处理状态',
                    ),
                ),
                ('progress', models.PositiveSmallIntegerField(default=0, verbose_name='当前阶段进度')),
                ('blackhole_file_id', models.CharField(blank=True, default='', max_length=255, verbose_name='黑洞文件ID')),
                ('blackhole_dataset_id', models.CharField(blank=True, default='', max_length=255, verbose_name='黑洞数据集ID')),
                ('error_message', models.TextField(blank=True, default='', verbose_name='错误信息')),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='创建时间')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='更新时间')),
                (
                    'data_source',
                    models.ForeignKey(
                        help_text='来源数据源',
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='bim_preview_assets',
                        to='data_sources.datasource',
                    ),
                ),
            ],
            options={
                'verbose_name': 'BIM预览资产',
                'verbose_name_plural': 'BIM预览资产',
                'db_table': 'bim_preview_assets',
                'indexes': [
                    models.Index(fields=['data_source', 'status'], name='bim_asset_source_status_idx'),
                ],
                'constraints': [
                    models.UniqueConstraint(
                        fields=('data_source', 'source_path'),
                        name='uniq_bim_preview_source_file',
                    ),
                ],
            },
        ),
    ]
