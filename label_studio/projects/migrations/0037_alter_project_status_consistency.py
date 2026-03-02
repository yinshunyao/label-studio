from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("projects", "0036_pre_annotate_fields"),
    ]

    operations = [
        migrations.AlterField(
            model_name='project',
            name='project_status',
            field=models.CharField(
                choices=[
                    ('草稿', '草稿'),
                    ('启动中', '启动中'),
                    ('预标注', '预标注'),
                    ('标注中', '标注中'),
                    ('一致性计算', '一致性计算'),
                    ('整改中', '整改中'),
                    ('质检中', '质检中'),
                    ('复检中', '复检中'),
                    ('审核中', '审核中'),
                    ('复核中', '复核中'),
                    ('已完成', '已完成'),
                ],
                default='草稿',
                help_text='标注任务状态',
                max_length=50,
                verbose_name='project status',
            ),
        ),
    ]
