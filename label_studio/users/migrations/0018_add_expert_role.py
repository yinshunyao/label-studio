# Generated migration for adding Expert role

from django.db import migrations


def add_expert_role(apps, schema_editor):
    """添加专家角色，具备质检和审核权限"""
    Permission = apps.get_model('users', 'Permission')
    Role = apps.get_model('users', 'Role')

    # 专家权限：质检 + 审核
    expert_permission_codes = [
        # 质检员权限
        'quality_check',
        'quality_approve_all',
        'quality_reject_all',
        'initiate_correction',
        # 审核员权限
        'review',
        'recheck',
        'publish',
        'freeze',
        'arbitrate',
    ]

    permission_ids = list(
        Permission.objects.filter(code__in=expert_permission_codes).values_list('id', flat=True)
    )

    role, _ = Role.objects.get_or_create(
        code='expert',
        defaults={
            'name': '专家',
            'role_type': 'system',
            'description': '具备质检和审核权限',
        },
    )
    if permission_ids:
        role.permissions.set(permission_ids)


def reverse_add_expert_role(apps, schema_editor):
    """回滚：删除专家角色"""
    Role = apps.get_model('users', 'Role')
    Role.objects.filter(code='expert').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0017_user_tags'),
    ]

    operations = [
        migrations.RunPython(add_expert_role, reverse_add_expert_role),
    ]
