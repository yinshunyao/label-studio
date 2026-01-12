# Generated migration for enable_status field

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0003_datasourcefile_and_data_count'),
    ]

    operations = [
        migrations.AddField(
            model_name='datasource',
            name='enable_status',
            field=models.CharField(
                choices=[('disabled', '已停用'), ('scanning', '扫描中'), ('enabled', '已启用')],
                default='disabled',
                help_text='数据源启用状态：已停用、扫描中、已启用',
                max_length=20,
                verbose_name='启用状态'
            ),
        ),
    ]

