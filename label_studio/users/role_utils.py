"""用户角色权限辅助函数（与前端 rolePermissions.js 对齐）"""

ORG_ADMIN_ROLE_CODES = frozenset({'admin', 'super_admin'})
TEMPLATE_MANAGER_ROLE_CODES = frozenset({'admin', 'super_admin'})
LABEL_CONFIG_SMART_GENERATE_ROLE_CODES = frozenset({'admin', 'super_admin', 'general_admin'})
PROJECT_ADMIN_ROLE_CODE = 'general_admin'


def get_role_code(user) -> str:
    if user is None:
        return ''
    role = getattr(user, 'role', None)
    if role is None:
        return ''
    return str(getattr(role, 'code', '') or '').strip().lower()


def is_super_admin(user) -> bool:
    return get_role_code(user) == 'super_admin'


def is_org_admin(user) -> bool:
    """组织级管理员（可查看全部任务、系统设置）。"""
    return get_role_code(user) in ORG_ADMIN_ROLE_CODES


def is_project_admin(user) -> bool:
    """项目管理员（general_admin）：仅管理本人创建的资源。"""
    return get_role_code(user) == PROJECT_ADMIN_ROLE_CODE


def is_template_manager(user) -> bool:
    """组织级模板管理（标注/模型模板管理页）。"""
    return get_role_code(user) in TEMPLATE_MANAGER_ROLE_CODES


def _resource_created_by_id(instance):
    created_by_id = getattr(instance, 'created_by_id', None)
    if created_by_id is not None:
        return created_by_id
    created_by = getattr(instance, 'created_by', None)
    return getattr(created_by, 'id', None) if created_by else None


def user_can_access_created_resource(user, instance) -> bool:
    """项目管理员仅限访问本人创建的资源；其他角色不在此函数收窄。"""
    if user is None or instance is None:
        return False
    if is_project_admin(user):
        return _resource_created_by_id(instance) == getattr(user, 'id', None)
    return True


def user_can_access_project(user, project) -> bool:
    return user_can_access_created_resource(user, project)


def filter_created_by_queryset_for_project_admin(queryset, user):
    """列表查询：项目管理员仅保留本人创建的记录。"""
    if is_project_admin(user):
        return queryset.filter(created_by=user)
    return queryset


def filter_projects_queryset_for_user(queryset, user):
    return filter_created_by_queryset_for_project_admin(queryset, user)


def can_edit_label_config_code(user) -> bool:
    return is_super_admin(user)


def can_use_label_config_smart_generate(user) -> bool:
    """管理员、项目管理员、超级管理员可使用代码智能生成并保存生成结果。"""
    return get_role_code(user) in LABEL_CONFIG_SMART_GENERATE_ROLE_CODES
