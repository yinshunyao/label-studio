# Generated migration for adding annotation_status and quality_status fields to Task model

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tasks', '0060_add_allow_skip_to_task'),
    ]

    operations = [
        migrations.AddField(
            model_name='task',
            name='annotation_status',
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text='标注状态，记录每个标注员的标注状态和文件级的标注状态',
                null=True,
                verbose_name='annotation status',
            ),
        ),
        migrations.AddField(
            model_name='task',
            name='quality_status',
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text='质检状态，记录质检结果',
                null=True,
                verbose_name='quality status',
            ),
        ),
    ]
