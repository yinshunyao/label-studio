from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("tasks", "0065_pre_annotate_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name='task',
            name='quality_check_records',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='顺序质检记录，记录每个质检员的质检结果',
                verbose_name='quality check records',
            ),
        ),
        migrations.AlterField(
            model_name='task',
            name='task_status',
            field=models.CharField(
                choices=[
                    ('标注中', '标注中'),
                    ('一致性计算', '一致性计算'),
                    ('整改中', '整改中'),
                    ('质检中', '质检中'),
                    ('复检中', '复检中'),
                    ('审核中', '审核中'),
                    ('复核中', '复核中'),
                    ('已完成', '已完成'),
                ],
                default='标注中',
                help_text='任务状态',
                max_length=50,
                verbose_name='task status',
            ),
        ),
    ]
