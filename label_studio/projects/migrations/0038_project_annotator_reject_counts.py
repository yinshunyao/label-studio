from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0037_alter_project_status_consistency'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='annotator_reject_counts',
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text='标注员被退回次数 {user_id: count}，每次驳回对该条子任务有效提交人员各 +1',
                null=True,
                verbose_name='annotator reject counts',
            ),
        ),
    ]
