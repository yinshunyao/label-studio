from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tasks', '0069_task_project_status_quality_indexes'),
    ]

    operations = [
        migrations.AddField(
            model_name='annotation',
            name='special_tag',
            field=models.CharField(
                blank=True,
                choices=[
                    ('难以判断', '难以判断'),
                    ('定义不清', '定义不清'),
                    ('数据问题', '数据问题'),
                    ('关键样本', '关键样本'),
                    ('其他情况', '其他情况'),
                ],
                default=None,
                help_text='人工标记的特殊样本类型，空表示未标记',
                max_length=32,
                null=True,
                verbose_name='special tag',
            ),
        ),
    ]
