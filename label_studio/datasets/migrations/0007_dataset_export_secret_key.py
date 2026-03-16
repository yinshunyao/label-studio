import uuid

from django.db import migrations, models

import datasets.models


def fill_dataset_export_secret_keys(apps, schema_editor):
    Dataset = apps.get_model('datasets', 'Dataset')
    for dataset in Dataset.objects.filter(export_secret_key__isnull=True).iterator():
        dataset.export_secret_key = uuid.uuid4().hex
        dataset.save(update_fields=['export_secret_key'])
    for dataset in Dataset.objects.filter(export_secret_key='').iterator():
        dataset.export_secret_key = uuid.uuid4().hex
        dataset.save(update_fields=['export_secret_key'])


class Migration(migrations.Migration):
    dependencies = [
        ('datasets', '0006_dataset_offline_import_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='dataset',
            name='export_secret_key',
            field=models.CharField(
                blank=True,
                db_index=True,
                help_text='数据集导出鉴权密钥（用于 export-dataset 链接校验）',
                max_length=64,
                null=True,
                verbose_name='导出密钥',
            ),
        ),
        migrations.RunPython(fill_dataset_export_secret_keys, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='dataset',
            name='export_secret_key',
            field=models.CharField(
                db_index=True,
                default=datasets.models.generate_dataset_export_secret_key,
                help_text='数据集导出鉴权密钥（用于 export-dataset 链接校验）',
                max_length=64,
                verbose_name='导出密钥',
            ),
        ),
    ]
