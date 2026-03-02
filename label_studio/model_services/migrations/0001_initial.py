from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('organizations', '0006_alter_organizationmember_deleted_at'),
    ]

    operations = [
        migrations.CreateModel(
            name='ModelService',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=255, verbose_name='name')),
                ('model_type', models.CharField(max_length=64, verbose_name='model_type')),
                ('data_types', models.JSONField(blank=True, default=list, verbose_name='data_types')),
                ('model_file', models.FileField(blank=True, null=True, upload_to='model_services/', verbose_name='model_file')),
                ('service_dir', models.TextField(blank=True, null=True, verbose_name='service_dir')),
                ('api_url', models.TextField(blank=True, null=True, verbose_name='api_url')),
                (
                    'service_status',
                    models.CharField(
                        choices=[('stopped', 'Stopped'), ('running', 'Running'), ('error', 'Error')],
                        default='stopped',
                        max_length=16,
                        verbose_name='service_status',
                    ),
                ),
                ('process_pid', models.IntegerField(blank=True, null=True, verbose_name='process_pid')),
                ('process_port', models.IntegerField(blank=True, null=True, verbose_name='process_port')),
                ('last_error', models.TextField(blank=True, null=True, verbose_name='last_error')),
                ('last_started_at', models.DateTimeField(blank=True, null=True, verbose_name='last_started_at')),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='created_at')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='updated_at')),
                (
                    'created_by',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='created_model_services',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    'organization',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='model_services',
                        to='organizations.organization',
                    ),
                ),
            ],
            options={
                'ordering': ['-updated_at', '-id'],
            },
        ),
    ]
