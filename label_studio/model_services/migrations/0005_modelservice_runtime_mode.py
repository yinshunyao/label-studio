from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('model_services', '0004_modelservice_startup_phase'),
    ]

    operations = [
        migrations.AddField(
            model_name='modelservice',
            name='runtime_mode',
            field=models.CharField(
                choices=[('local', 'local'), ('docker', 'docker')],
                default='local',
                max_length=16,
                verbose_name='runtime_mode',
            ),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='docker_container_id',
            field=models.CharField(blank=True, max_length=128, null=True, verbose_name='docker_container_id'),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='docker_compose_project',
            field=models.CharField(blank=True, max_length=128, null=True, verbose_name='docker_compose_project'),
        ),
    ]
