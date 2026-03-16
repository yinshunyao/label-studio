from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tasks', '0068_rename_task_operat_task_id_created_idx_task_operat_task_id_a2fbd4_idx_and_more'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='task',
            index=models.Index(fields=['project', 'task_status'], name='task_project_status_idx'),
        ),
        migrations.AddIndex(
            model_name='task',
            index=models.Index(fields=['project', 'quality_result'], name='task_project_quality_idx'),
        ),
    ]
