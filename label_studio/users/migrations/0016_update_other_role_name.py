# Generated migration for updating 'other' role name

from django.db import migrations


def update_other_role_name(apps, schema_editor):
    """将'其他'角色名称更新为'外部用户'"""
    Role = apps.get_model('users', 'Role')
    
    # 查找code为'other'的角色
    other_role = Role.objects.filter(code='other').first()
    if other_role:
        other_role.name = '外部用户'
        other_role.description = '外部用户'
        other_role.save()


def reverse_update_other_role_name(apps, schema_editor):
    """回滚：将'外部用户'角色名称还原为'其他'"""
    Role = apps.get_model('users', 'Role')
    
    # 查找code为'other'的角色
    other_role = Role.objects.filter(code='other').first()
    if other_role:
        other_role.name = '其他'
        other_role.description = '其他角色'
        other_role.save()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0015_alter_user_username'),
    ]

    operations = [
        migrations.RunPython(update_other_role_name, reverse_update_other_role_name),
    ]

