# Remove user/role management permissions from general_admin

from django.db import migrations


def remove_general_admin_system_permissions(apps, schema_editor):
    Role = apps.get_model('users', 'Role')
    Permission = apps.get_model('users', 'Permission')

    role = Role.objects.filter(code='general_admin').first()
    if not role:
        return

    permission_codes = ['user_management', 'role_management']
    permission_ids = list(
        Permission.objects.filter(code__in=permission_codes).values_list('id', flat=True)
    )
    if permission_ids:
        role.permissions.remove(*permission_ids)

    if role.description and '用户与角色管理' in role.description:
        role.description = '具备标注与任务管理等权限，不可访问系统设置与用户/角色管理'
        role.save(update_fields=['description'])


def restore_general_admin_system_permissions(apps, schema_editor):
    Role = apps.get_model('users', 'Role')
    Permission = apps.get_model('users', 'Permission')

    role = Role.objects.filter(code='general_admin').first()
    if not role:
        return

    permission_codes = ['user_management', 'role_management']
    permissions = Permission.objects.filter(code__in=permission_codes)
    if permissions.exists():
        role.permissions.add(*permissions)


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0019_add_general_admin_role'),
    ]

    operations = [
        migrations.RunPython(
            remove_general_admin_system_permissions,
            restore_general_admin_system_permissions,
        ),
    ]
