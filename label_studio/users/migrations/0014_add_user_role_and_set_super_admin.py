# Generated migration for adding user role field and setting first user as super admin

from django.db import migrations, models
import django.db.models.deletion


def set_first_user_as_super_admin(apps, schema_editor):
    """将第一个用户设置为超级管理员"""
    User = apps.get_model('users', 'User')
    Role = apps.get_model('users', 'Role')

    # 获取第一个用户（按ID排序）
    first_user = User.objects.order_by('id').first()
    if first_user:
        # 获取超级管理员角色
        super_admin_role = Role.objects.filter(code='super_admin').first()
        if super_admin_role:
            first_user.role = super_admin_role
            first_user.save()


def reverse_set_first_user_as_super_admin(apps, schema_editor):
    """回滚：移除第一个用户的角色"""
    User = apps.get_model('users', 'User')
    first_user = User.objects.order_by('id').first()
    if first_user:
        first_user.role = None
        first_user.save()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0013_create_roles_and_permissions_data'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='role',
            field=models.ForeignKey(
                blank=True,
                help_text='用户角色',
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='users',
                to='users.role',
            ),
        ),
        migrations.RunPython(set_first_user_as_super_admin, reverse_set_first_user_as_super_admin),
    ]

