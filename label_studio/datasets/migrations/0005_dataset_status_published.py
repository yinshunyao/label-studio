from django.db import migrations, models


def migrate_generated_to_published(apps, schema_editor):
    Dataset = apps.get_model("datasets", "Dataset")
    Dataset.objects.filter(status="generated").update(status="published")


class Migration(migrations.Migration):
    dependencies = [
        ("datasets", "0004_hq_dataset_fields_soft_delete"),
    ]

    operations = [
        migrations.RunPython(migrate_generated_to_published, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="dataset",
            name="status",
            field=models.CharField(
                choices=[("draft", "草稿"), ("published", "已发布")],
                default="published",
                help_text="数据集生成状态",
                max_length=20,
                verbose_name="生成状态",
            ),
        ),
    ]
