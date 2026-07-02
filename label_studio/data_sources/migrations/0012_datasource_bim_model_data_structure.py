# Generated manually for bim_model data structure (choice-only, no schema change)

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0011_datasource_api_interface_storage'),
    ]

    operations = [
        migrations.AlterField(
            model_name='datasource',
            name='data_structure',
            field=models.CharField(
                choices=[
                    ('structured', '结构化数据'),
                    ('media', '媒体文件'),
                    ('time_series', '时间序列'),
                    ('time_series_multi', '时间序列（多个）'),
                    ('text_info', '文本文件'),
                    ('point_matrix_3d', '3D点阵'),
                    ('bim_model', 'BIM模型'),
                ],
                default='media',
                help_text='数据结构类型：结构化、媒体、时间序列、时间序列（多个）、文本文件、3D点阵',
                max_length=32,
                verbose_name='数据结构',
            ),
        ),
    ]
