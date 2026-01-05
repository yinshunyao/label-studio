# Generated migration for task config fields

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0033_projects_soft_delete_indexes_async'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='task_number_code',
            field=models.CharField(blank=True, help_text='任务编号', max_length=100, null=True, verbose_name='task number code'),
        ),
        migrations.AddField(
            model_name='project',
            name='planned_start_time',
            field=models.DateTimeField(blank=True, help_text='计划启动时间', null=True, verbose_name='planned start time'),
        ),
        migrations.AddField(
            model_name='project',
            name='planned_end_time',
            field=models.DateTimeField(blank=True, help_text='计划完成时间', null=True, verbose_name='planned end time'),
        ),
        migrations.AddField(
            model_name='project',
            name='task_config',
            field=models.JSONField(blank=True, default=dict, help_text='任务配置信息，包括数据集、模板、标注配置、质检配置、审核配置等', null=True, verbose_name='task config'),
        ),
        migrations.AddField(
            model_name='project',
            name='task_config_draft',
            field=models.JSONField(blank=True, default=dict, help_text='任务配置草稿', null=True, verbose_name='task config draft'),
        ),
    ]

