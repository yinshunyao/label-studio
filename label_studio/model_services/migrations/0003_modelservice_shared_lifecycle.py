from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0037_alter_project_status_consistency'),
        ('model_services', '0002_modelservice_model_name_and_inference_task'),
    ]

    operations = [
        migrations.AddField(
            model_name='modelservice',
            name='source_project',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='created_model_services',
                to='projects.project',
            ),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='is_shared',
            field=models.BooleanField(default=False, verbose_name='is_shared'),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='auto_stop_enabled',
            field=models.BooleanField(default=False, verbose_name='auto_stop_enabled'),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='runtime_env',
            field=models.JSONField(blank=True, default=dict, verbose_name='runtime_env'),
        ),
    ]
