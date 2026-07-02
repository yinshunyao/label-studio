# Generated migration for adding General Admin role

from django.db import migrations


def add_general_admin_role(apps, schema_editor):
    """添加普通管理员角色，权限与管理员一致"""
    Permission = apps.get_model('users', 'Permission')
    Role = apps.get_model('users', 'Role')

    admin_permission_codes = [
        'user_management',
        'role_management',
    ]
    permission_ids = list(
        Permission.objects.filter(code__in=admin_permission_codes).values_list('id', flat=True)
    )

    role, _ = Role.objects.get_or_create(
        code='general_admin',
        defaults={
            'name': '普通管理员',
            'role_type': 'system',
            'description': '具备用户与角色管理权限，不可编辑标注界面 XML 代码',
        },
    )
    if permission_ids:
        role.permissions.set(permission_ids)


def reverse_add_general_admin_role(apps, schema_editor):
    """回滚：删除普通管理员角色"""
    Role = apps.get_model('users', 'Role')
    Role.objects.filter(code='general_admin').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0018_add_expert_role'),
    ]

    operations = [
        migrations.RunPython(add_general_admin_role, reverse_add_general_admin_role),
    ]
