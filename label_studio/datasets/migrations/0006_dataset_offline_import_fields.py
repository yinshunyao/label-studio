from django.db import migrations, models

import datasets.models


class Migration(migrations.Migration):
    dependencies = [
        ('datasets', '0005_dataset_status_published'),
    ]

    operations = [
        migrations.AlterField(
            model_name='dataset',
            name='source_type',
            field=models.CharField(
                choices=[
                    ('annotation_task', '从标注任务'),
                    ('offline_dataset', '导入离线数据集'),
                    ('data_platform', '从数据平台'),
                ],
                default='annotation_task',
                help_text='数据集导入方式',
                max_length=50,
                verbose_name='导入方式',
            ),
        ),
        migrations.AlterField(
            model_name='dataset',
            name='status',
            field=models.CharField(
                choices=[
                    ('draft', '草稿'),
                    ('importing', '导入中'),
                    ('published', '已发布'),
                    ('exception', '异常'),
                ],
                default='published',
                help_text='数据集生成状态',
                max_length=20,
                verbose_name='生成状态',
            ),
        ),
        migrations.AddField(
            model_name='dataset',
            name='offline_format',
            field=models.CharField(blank=True, help_text='离线压缩包导入所选格式', max_length=64, null=True, verbose_name='离线导入格式'),
        ),
        migrations.AddField(
            model_name='dataset',
            name='offline_zip',
            field=models.FileField(blank=True, help_text='离线导入压缩包文件', null=True, upload_to=datasets.models.dataset_offline_zip_upload_path, verbose_name='离线压缩包'),
        ),
        migrations.AddField(
            model_name='dataset',
            name='import_error',
            field=models.TextField(blank=True, help_text='导入失败的错误信息', null=True, verbose_name='导入异常信息'),
        ),
    ]
