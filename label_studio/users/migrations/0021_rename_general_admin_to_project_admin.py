# Rename general_admin display name to 项目管理员

from django.db import migrations


def rename_general_admin_role(apps, schema_editor):
    Role = apps.get_model('users', 'Role')
    Role.objects.filter(code='general_admin').update(name='项目管理员')


def reverse_rename_general_admin_role(apps, schema_editor):
    Role = apps.get_model('users', 'Role')
    Role.objects.filter(code='general_admin').update(name='普通管理员')


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0020_general_admin_remove_system_settings_permissions'),
    ]

    operations = [
        migrations.RunPython(rename_general_admin_role, reverse_rename_general_admin_role),
    ]
