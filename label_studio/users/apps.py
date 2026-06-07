"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging

from django.apps import AppConfig

logger = logging.getLogger(__name__)


class UsersConfig(AppConfig):
    name = 'users'

    def ready(self):
        """应用启动时执行初始化逻辑"""
        try:
            # 只有在数据库表已创建后才执行初始化
            from django.db import connection
            from django.db.utils import OperationalError
            
            # 检查数据库连接是否正常
            connection.ensure_connection()
            
            # 检查User模型是否已经迁移
            from django.contrib.contenttypes.models import ContentType
            try:
                ContentType.objects.get(app_label='users', model='user')
            except ContentType.DoesNotExist:
                # 如果User模型还没有迁移，跳过初始化
                return
            
            # 检查Organization模型是否已经迁移
            try:
                ContentType.objects.get(app_label='organizations', model='organization')
            except ContentType.DoesNotExist:
                # 如果Organization模型还没有迁移，跳过初始化
                return
            
            # 导入模型（延迟导入以避免循环依赖）
            from users.models import User, Role
            from organizations.models import Organization, OrganizationMember
            
            # 如果用户表为空，创建admin超级管理员账号
            if not User.objects.exists():
                logger.info('User table is empty, creating admin user...')
                # 创建超级管理员用户
                admin_user = User.objects.create_superuser(
                    email='admin@system.local',
                    password='ls123456',
                    username='admin'
                )
                
                # 尝试设置超级管理员角色（如果角色表已经初始化）
                try:
                    super_admin_role = Role.objects.filter(code='super_admin').first()
                    if super_admin_role:
                        admin_user.role = super_admin_role
                        admin_user.save()
                except Exception as e:
                    logger.debug(f'Could not set super_admin role: {e}')
                
                # 创建或加入组织
                try:
                    # 检查是否存在组织
                    org = Organization.objects.first()
                    if org:
                        # 如果存在组织，将用户添加到组织
                        org.add_user(admin_user)
                        logger.info(f'Added admin user to existing organization: {org.title}')
                    else:
                        # 如果不存在组织，创建新组织并将用户设置为创建者
                        org = Organization.create_organization(
                            created_by=admin_user,
                            title='Label Studio'
                        )
                        logger.info(f'Created organization: {org.title}')
                    
                    # 设置用户的活跃组织
                    admin_user.active_organization = org
                    admin_user.save(update_fields=['active_organization'])
                    logger.info('Admin user initialized successfully')
                except Exception as e:
                    logger.error(f'Failed to create organization for admin user: {e}', exc_info=True)
            else:
                # 用户表不为空，检查admin用户是否有组织成员关系
                logger.info('User table is not empty, checking admin user...')
                admin_user = User.objects.filter(email='admin@system.local').first()
                if admin_user:
                    try:
                        # 检查admin用户是否有组织成员关系
                        has_membership = OrganizationMember.objects.filter(user=admin_user).exists()
                        
                        if not has_membership:
                            logger.info('Admin user has no organization membership, creating...')
                            # 检查是否存在组织
                            org = Organization.objects.first()
                            if org:
                                # 如果存在组织，将admin用户添加到组织
                                org.add_user(admin_user)
                                logger.info(f'Added admin user to existing organization: {org.title}')
                            else:
                                # 如果不存在组织，创建新组织并将admin用户设置为创建者
                                org = Organization.create_organization(
                                    created_by=admin_user,
                                    title='Label Studio'
                                )
                                logger.info(f'Created organization: {org.title}')
                            
                            # 设置用户的活跃组织
                            if not admin_user.active_organization:
                                admin_user.active_organization = org
                                admin_user.save(update_fields=['active_organization'])
                                logger.info('Admin user organization membership fixed')
                        else:
                            logger.debug('Admin user already has organization membership')
                            
                        # 确保所有没有组织成员关系的用户都被添加到组织
                        # 查找所有用户
                        all_users = User.objects.all()
                        users_without_org = []
                        
                        for user in all_users:
                            # 检查用户是否有有效的组织成员关系（未删除）
                            has_membership = OrganizationMember.objects.filter(
                                user=user,
                                deleted_at__isnull=True
                            ).exists()
                            if not has_membership:
                                users_without_org.append(user)
                        
                        if users_without_org:
                            logger.info(f'Found {len(users_without_org)} users without organization membership')
                            # 获取或创建默认组织
                            org = Organization.objects.first()
                            if not org:
                                # 如果不存在组织，使用admin用户创建组织
                                org = Organization.create_organization(
                                    created_by=admin_user,
                                    title='Label Studio'
                                )
                                logger.info(f'Created default organization: {org.title}')
                            
                            # 将没有组织的用户添加到组织
                            for user in users_without_org:
                                if not org.has_user(user):
                                    org.add_user(user)
                                    logger.info(f'Added user {user.email} to organization')
                            
                            # 为没有活跃组织的用户设置活跃组织
                            users_without_active_org = User.objects.filter(
                                active_organization__isnull=True
                            )
                            
                            for user in users_without_active_org:
                                # 查找用户的第一个有效组织（未删除的成员关系）
                                membership = OrganizationMember.objects.filter(
                                    user=user,
                                    deleted_at__isnull=True
                                ).select_related('organization').first()
                                
                                if membership:
                                    user.active_organization = membership.organization
                                    user.save(update_fields=['active_organization'])
                                    logger.info(f'Set active organization for user {user.email}')
                    except Exception as e:
                        logger.error(f'Failed to fix admin user organization membership: {e}', exc_info=True)
                
        except OperationalError:
            # 数据库未就绪，跳过初始化
            logger.debug('Database not ready, skipping initialization')
        except Exception as e:
            # 其他异常，记录但不影响应用启动
            logger.error(f'Error during user initialization: {e}', exc_info=True)
