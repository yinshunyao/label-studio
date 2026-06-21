from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('projects', '0001_initial'),
        ('tasks', '0066_task_quality_check_records_and_status'),
    ]

    operations = [
        migrations.CreateModel(
            name='TaskOperationLog',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('action', models.CharField(
                    choices=[
                        ('annotation_submitted', '标注提交'),
                        ('annotation_updated', '标注更新'),
                        ('annotation_correction', '标注整改'),
                        ('qc_approved', '质检接受'),
                        ('qc_approved_with_modification', '质检修改接受'),
                        ('qc_rejected', '质检驳回'),
                    ],
                    db_index=True,
                    help_text='操作类型',
                    max_length=50,
                )),
                ('reject_reason', models.TextField(blank=True, default='', help_text='整改原因（仅驳回时有值）')),
                ('extra_data', models.JSONField(blank=True, default=dict, help_text='额外信息')),
                ('created_at', models.DateTimeField(auto_now_add=True, db_index=True, help_text='操作时间')),
                ('project', models.ForeignKey(
                    help_text='关联的标注任务',
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='operation_logs',
                    to='projects.project',
                )),
                ('task', models.ForeignKey(
                    help_text='关联的子任务',
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='operation_logs',
                    to='tasks.task',
                )),
                ('user', models.ForeignKey(
                    help_text='操作人',
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='operation_logs',
                    to=settings.AUTH_USER_MODEL,
                )),
            ],
            options={
                'db_table': 'task_operation_log',
                'ordering': ['-created_at'],
                'indexes': [
                    models.Index(fields=['task', '-created_at'], name='task_operat_task_id_created_idx'),
                    models.Index(fields=['project', '-created_at'], name='task_operat_project_created_idx'),
                ],
            },
        ),
    ]
