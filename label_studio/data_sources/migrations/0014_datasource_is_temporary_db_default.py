from django.db import migrations, models


def backfill_null_is_temporary(apps, schema_editor):
    DataSource = apps.get_model('data_sources', 'DataSource')
    DataSource.objects.filter(is_temporary__isnull=True).update(is_temporary=False)


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0013_datasource_is_temporary_bimpreviewasset'),
    ]

    operations = [
        migrations.RunPython(backfill_null_is_temporary, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='datasource',
            name='is_temporary',
            field=models.BooleanField(
                db_default=False,
                default=False,
                help_text='仅用于创建流程中的文件预览，正式保存后置为否',
                verbose_name='是否临时数据源',
            ),
        ),
    ]
