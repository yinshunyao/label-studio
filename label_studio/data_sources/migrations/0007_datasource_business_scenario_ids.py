# Generated migration for adding business_scenario_ids field to DataSource model

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0006_datasource_server_path'),
    ]

    operations = [
        migrations.AddField(
            model_name='datasource',
            name='business_scenario_ids',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='业务场景二级分类ID列表，如 ["L2-01-01", "L2-01-02"]',
                verbose_name='业务场景分类'
            ),
        ),
    ]
