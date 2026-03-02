import json
import re
from pathlib import Path
from django.db import migrations, models
import django.db.models.deletion


def _to_tag_list(value):
    if value is None:
        return []
    if isinstance(value, list):
        items = value
    elif isinstance(value, str):
        items = re.split(r'[,，、;；\n]', value)
    else:
        items = [str(value)]

    normalized = []
    for item in items:
        text = str(item).strip()
        if text and text not in normalized:
            normalized.append(text)
    return normalized


def load_scenarios_from_json(apps, schema_editor):
    BusinessScenario = apps.get_model('data_sources', 'BusinessScenario')
    scenario_path = Path(__file__).resolve().parents[2] / 'core' / 'scenario.json'
    if not scenario_path.exists():
        return

    try:
        scenarios = json.loads(scenario_path.read_text(encoding='utf-8'))
    except (json.JSONDecodeError, OSError):
        return

    if not isinstance(scenarios, list):
        return

    created_map = {}

    # First pass: create records without parent relation
    for item in scenarios:
        if not isinstance(item, dict):
            continue
        sid = str(item.get('id') or '').strip()
        if not sid:
            continue

        code = str(item.get('code') or '').strip() or f"scenario_{sid.lower().replace('-', '_')}"
        level = int(item.get('level') or 1)
        name = str(item.get('name') or sid).strip() or sid

        obj, _ = BusinessScenario.objects.get_or_create(
            scenario_id=sid,
            defaults={
                'code': code,
                'name': name,
                'level': level,
                'definition': str(item.get('definition') or '').strip(),
                'server_business': _to_tag_list(item.get('server_business')),
                'data_composition': _to_tag_list(item.get('data_composition')),
                'sort_order': 0,
            },
        )
        created_map[sid] = obj

    # Second pass: patch parent relation and sort order
    sibling_counter = {}
    for item in scenarios:
        if not isinstance(item, dict):
            continue
        sid = str(item.get('id') or '').strip()
        if not sid or sid not in created_map:
            continue
        obj = created_map[sid]
        parent_sid = str(item.get('parent_scenario') or '').strip() or None
        parent_obj = created_map.get(parent_sid) if parent_sid else None
        sibling_key = parent_sid or '__root__'
        sibling_counter[sibling_key] = sibling_counter.get(sibling_key, 0) + 1
        obj.parent_id = parent_obj.id if parent_obj else None
        obj.sort_order = sibling_counter[sibling_key]
        obj.save(update_fields=['parent', 'sort_order'])


class Migration(migrations.Migration):
    dependencies = [
        ('users', '0018_add_expert_role'),
        ('data_sources', '0007_datasource_business_scenario_ids'),
    ]

    operations = [
        migrations.CreateModel(
            name='BusinessScenario',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('scenario_id', models.CharField(db_index=True, help_text='如 L1-01 或 L1-01-01', max_length=32, unique=True, verbose_name='场景编号')),
                ('code', models.CharField(db_index=True, help_text='系统内部英文代码', max_length=128, unique=True, verbose_name='场景代码')),
                ('name', models.CharField(help_text='面向用户展示的名称', max_length=255, verbose_name='场景名称')),
                ('level', models.PositiveSmallIntegerField(help_text='层级：1=一级，2=二级', verbose_name='场景层级')),
                ('definition', models.TextField(blank=True, default='', help_text='场景定义', verbose_name='场景定义')),
                ('server_business', models.JSONField(blank=True, default=list, help_text='标签列表', verbose_name='支撑业务系统')),
                ('data_composition', models.JSONField(blank=True, default=list, help_text='标签列表', verbose_name='核心数据要素')),
                ('sort_order', models.PositiveIntegerField(default=0, help_text='同级排序序号（自动生成）', verbose_name='排序')),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='创建时间')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='更新时间')),
                ('created_by', models.ForeignKey(blank=True, help_text='创建人', null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='created_business_scenarios', to='users.user')),
                ('parent', models.ForeignKey(blank=True, help_text='上级场景', null=True, on_delete=django.db.models.deletion.PROTECT, related_name='children', to='data_sources.businessscenario', verbose_name='上级场景')),
                ('updated_by', models.ForeignKey(blank=True, help_text='更新人', null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='updated_business_scenarios', to='users.user')),
            ],
            options={
                'verbose_name': '业务场景',
                'verbose_name_plural': '业务场景',
                'db_table': 'business_scenarios',
                'ordering': ['scenario_id'],
            },
        ),
        migrations.AddIndex(
            model_name='businessscenario',
            index=models.Index(fields=['level', 'scenario_id'], name='business_sce_level_c869ff_idx'),
        ),
        migrations.AddIndex(
            model_name='businessscenario',
            index=models.Index(fields=['parent', 'sort_order'], name='business_sce_parent__052f7f_idx'),
        ),
        migrations.RunPython(load_scenarios_from_json, migrations.RunPython.noop),
    ]
