# Generated migration for roles and permissions data

from django.db import migrations


def create_permissions_and_roles(apps, schema_editor):
    """创建预置的权限和角色"""
    Permission = apps.get_model('users', 'Permission')
    Role = apps.get_model('users', 'Role')

    # 定义所有权限
    permissions_data = [
        # 标注员权限
        {'code': 'annotation_execute', 'name': '标注执行', 'description': '执行标注任务'},
        {'code': 'view_my_tasks', 'name': '查看我的任务', 'description': '查看分配给自己的任务'},
        {'code': 'submit_quality_check', 'name': '提交质检', 'description': '提交任务进行质检'},
        
        # 质检员权限
        {'code': 'quality_check', 'name': '抽检', 'description': '对任务进行抽检'},
        {'code': 'quality_approve_all', 'name': '一键通过', 'description': '一键通过所有任务'},
        {'code': 'quality_reject_all', 'name': '一键驳回', 'description': '一键驳回所有任务'},
        {'code': 'initiate_correction', 'name': '发起整改', 'description': '发起整改流程'},
        
        # 审核员权限
        {'code': 'review', 'name': '审核', 'description': '审核任务'},
        {'code': 'recheck', 'name': '复核', 'description': '复核任务'},
        {'code': 'publish', 'name': '发布', 'description': '发布任务'},
        {'code': 'freeze', 'name': '冻结', 'description': '冻结任务'},
        {'code': 'arbitrate', 'name': '仲裁', 'description': '仲裁任务'},
        
        # 管理员权限
        {'code': 'user_management', 'name': '用户管理', 'description': '管理用户'},
        {'code': 'role_management', 'name': '角色管理', 'description': '管理角色'},
    ]

    # 创建权限
    permissions = {}
    for perm_data in permissions_data:
        perm, created = Permission.objects.get_or_create(
            code=perm_data['code'],
            defaults={
                'name': perm_data['name'],
                'description': perm_data.get('description', ''),
            }
        )
        permissions[perm_data['code']] = perm

    # 定义角色及其权限
    roles_data = [
        {
            'name': '标注员',
            'code': 'annotator',
            'role_type': 'system',
            'description': '负责执行标注任务',
            'permissions': [
                'annotation_execute',
                'view_my_tasks',
                'submit_quality_check',
            ],
        },
        {
            'name': '质检员',
            'code': 'quality_inspector',
            'role_type': 'system',
            'description': '负责质检任务',
            'permissions': [
                'quality_check',
                'quality_approve_all',
                'quality_reject_all',
                'initiate_correction',
            ],
        },
        {
            'name': '审核员',
            'code': 'reviewer',
            'role_type': 'system',
            'description': '负责审核任务',
            'permissions': [
                'review',
                'recheck',
                'publish',
                'freeze',
                'arbitrate',
            ],
        },
        {
            'name': '管理员',
            'code': 'admin',
            'role_type': 'system',
            'description': '负责系统管理',
            'permissions': [
                'user_management',
                'role_management',
            ],
        },
        {
            'name': '外部用户',
            'code': 'other',
            'role_type': 'system',
            'description': '外部用户',
            'permissions': [],
        },
        {
            'name': '超级管理员',
            'code': 'super_admin',
            'role_type': 'system',
            'description': '拥有所有权限',
            'permissions': list(permissions.keys()),  # 所有权限
        },
    ]

    # 创建角色
    for role_data in roles_data:
        role, created = Role.objects.get_or_create(
            code=role_data['code'],
            defaults={
                'name': role_data['name'],
                'role_type': role_data['role_type'],
                'description': role_data.get('description', ''),
            }
        )
        
        # 添加权限
        if role_data['permissions']:
            role_permissions = [permissions[code] for code in role_data['permissions'] if code in permissions]
            role.permissions.set(role_permissions)


def reverse_create_permissions_and_roles(apps, schema_editor):
    """回滚：删除预置的角色和权限"""
    Permission = apps.get_model('users', 'Permission')
    Role = apps.get_model('users', 'Role')
    
    # 删除系统预设角色
    Role.objects.filter(role_type='system').delete()
    
    # 删除所有权限（可选，如果不想删除权限可以注释掉）
    # Permission.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0012_create_role_permission_models'),
    ]

    operations = [
        migrations.RunPython(create_permissions_and_roles, reverse_create_permissions_and_roles),
    ]

