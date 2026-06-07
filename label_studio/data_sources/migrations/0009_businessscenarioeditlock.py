from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ('users', '0018_add_expert_role'),
        ('data_sources', '0008_businessscenario'),
    ]

    operations = [
        migrations.CreateModel(
            name='BusinessScenarioEditLock',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('lock_key', models.CharField(default='business_scenarios', max_length=64, unique=True, verbose_name='锁键')),
                ('acquired_at', models.DateTimeField(blank=True, null=True, verbose_name='获取时间')),
                ('expires_at', models.DateTimeField(blank=True, null=True, verbose_name='过期时间')),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='创建时间')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='更新时间')),
                ('holder', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='business_scenario_edit_locks', to='users.user', verbose_name='持锁用户')),
            ],
            options={
                'verbose_name': '业务场景编辑锁',
                'verbose_name_plural': '业务场景编辑锁',
                'db_table': 'business_scenario_edit_locks',
            },
        ),
    ]
