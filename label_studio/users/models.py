"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import datetime
from typing import Optional

from core.feature_flags import flag_set
from core.utils.common import load_func
from core.utils.db import fast_first
from django.conf import settings
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone
from django.utils.functional import cached_property
from django.utils.translation import gettext_lazy as _
from organizations.models import Organization
from rest_framework.authtoken.models import Token
from users.functions import hash_upload
from users.validators import username_validator
from users.functions.last_activity import get_user_last_activity, schedule_activity_sync, set_user_last_activity
from users.validators import username_validator

YEAR_START = 1980
YEAR_CHOICES = []
for r in range(YEAR_START, (datetime.datetime.now().year + 1)):
    YEAR_CHOICES.append((r, r))

year = models.IntegerField(_('year'), choices=YEAR_CHOICES, default=datetime.datetime.now().year)


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        """
        Create and save a user with the given email and password.
        """
        if not email:
            raise ValueError('Must specify an email address')

        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)

        user.set_password(password)
        user.save(using=self._db)

        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self._create_user(email, password, **extra_fields)


class UserLastActivityMixin(models.Model):
    last_activity = models.DateTimeField(_('last activity'), default=timezone.now, editable=False)

    def update_last_activity(self):
        """Update user's last activity timestamp using Redis caching."""
        current_time = timezone.now()

        if flag_set('fflag_fix_back_plt_840_redis_last_activity_29072025_short', user='auto'):
            redis_success = set_user_last_activity(self.id, current_time)

            if not redis_success:
                self.last_activity = current_time
                self.save(update_fields=['last_activity'])
            else:
                schedule_activity_sync()
        else:
            self.last_activity = current_time
            self.save(update_fields=['last_activity'])

    def get_last_activity(self):
        """Get user's last activity timestamp with Redis caching."""
        # Try Redis first, fallback to database
        cached_activity = get_user_last_activity(self.id)

        if cached_activity is not None:
            return cached_activity

        # If not in Redis, return database value
        return self.last_activity

    @property
    def last_activity_cached(self):
        """Property for accessing cached last activity."""
        return self.get_last_activity()

    class Meta:
        abstract = True


UserMixin = load_func(settings.USER_MIXIN)


class User(UserMixin, AbstractBaseUser, PermissionsMixin, UserLastActivityMixin):
    """
    An abstract base class implementing a fully featured User model with
    admin-compliant permissions.

    Username and password are required. Other fields are optional.
    """

    username = models.CharField(
        _('username'), max_length=256, validators=[username_validator], help_text='用户名只能包含英文、数字或下划线'
    )
    email = models.EmailField(_('email address'), unique=True, blank=True)

    first_name = models.CharField(_('first name'), max_length=256, blank=True)
    last_name = models.CharField(_('last name'), max_length=256, blank=True)
    phone = models.CharField(_('phone'), max_length=256, blank=True)
    avatar = models.ImageField(upload_to=hash_upload, blank=True)
    custom_hotkeys = models.JSONField(
        _('custom hotkeys'),
        default=dict,
        blank=True,
        null=True,
        help_text=_('Custom keyboard shortcuts configuration for the user interface'),
    )

    is_staff = models.BooleanField(
        _('staff status'), default=False, help_text=_('Designates whether the user can log into this admin site.')
    )

    is_active = models.BooleanField(
        _('active'),
        default=True,
        help_text=_('Designates whether to treat this user as active. Unselect this instead of deleting accounts.'),
    )

    date_joined = models.DateTimeField(_('date joined'), default=timezone.now)

    activity_at = models.DateTimeField(_('last annotation activity'), auto_now=True)

    active_organization = models.ForeignKey(
        'organizations.Organization', null=True, on_delete=models.SET_NULL, related_name='active_users'
    )

    allow_newsletters = models.BooleanField(
        _('allow newsletters'), null=True, default=None, help_text=_('Allow sending newsletters to user')
    )

    role = models.ForeignKey(
        'users.Role', null=True, blank=True, on_delete=models.SET_NULL, related_name='users', help_text='用户角色'
    )

    # 用户标签，用于业务系统参考（如：桥隧结构专家、路面病害等）
    tags = models.JSONField(
        _('user tags'),
        default=list,
        blank=True,
        help_text=_('User tags for business reference, stored as list of strings'),
    )

    objects = UserManager()

    EMAIL_FIELD = 'email'
    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ()

    class Meta:
        db_table = 'htx_user'
        verbose_name = _('user')
        verbose_name_plural = _('users')
        indexes = [
            models.Index(fields=['username']),
            models.Index(fields=['email']),
            models.Index(fields=['first_name']),
            models.Index(fields=['last_name']),
            models.Index(fields=['date_joined']),
        ]

    @cached_property
    def avatar_url(self):
        if self.avatar:
            if settings.CLOUD_FILE_STORAGE_ENABLED:
                return self.avatar.url
            else:
                return settings.HOSTNAME + self.avatar.url

    def is_organization_admin(self, org_pk):
        return True

    def active_organization_annotations(self):
        return self.annotations.filter(project__organization=self.active_organization)

    def active_organization_contributed_project_number(self):
        annotations = self.active_organization_annotations()
        return annotations.values_list('project').distinct().count()

    @cached_property
    def own_organization(self) -> Optional[Organization]:
        return fast_first(Organization.objects.filter(created_by=self))

    @cached_property
    def has_organization(self):
        return Organization.objects.filter(created_by=self).exists()

    def clean(self):
        super().clean()
        self.email = self.__class__.objects.normalize_email(self.email)

    def name_or_email(self):
        name = self.get_full_name()
        if len(name) == 0:
            name = self.email

        return name

    def get_full_name(self):
        """
        Return the first_name and the last_name for a given user with a space in between.
        """
        full_name = '%s %s' % (self.first_name, self.last_name)
        return full_name.strip()

    def get_short_name(self):
        """Return the short name for the user."""
        return self.first_name

    def get_token(self) -> Token:
        return Token.objects.filter(user=self).first()

    def reset_token(self) -> Token:
        Token.objects.filter(user=self).delete()
        return Token.objects.create(user=self)

    def get_initials(self, is_deleted=False):
        initials = '?'

        if is_deleted:
            return 'DU'

        if not self.first_name and not self.last_name:
            initials = self.email[0:2]
        elif self.first_name and not self.last_name:
            initials = self.first_name[0:1]
        elif self.last_name and not self.first_name:
            initials = self.last_name[0:1]
        elif self.first_name and self.last_name:
            initials = self.first_name[0:1] + self.last_name[0:1]
        return initials


@receiver(post_save, sender=User)
def init_user(sender, instance=None, created=False, **kwargs):
    if created:
        # create token for user
        Token.objects.create(user=instance)


# =============================================================================
# Role and Permission Models
# =============================================================================


class Permission(models.Model):
    """权限模型"""
    code = models.CharField(_('permission code'), max_length=100, unique=True, help_text='权限代码')
    name = models.CharField(_('permission name'), max_length=200, help_text='权限名称')
    description = models.TextField(_('description'), blank=True, null=True, help_text='权限描述')
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)

    class Meta:
        db_table = 'htx_permission'
        verbose_name = _('permission')
        verbose_name_plural = _('permissions')
        ordering = ['code']

    def __str__(self):
        return self.name


class Role(models.Model):
    """角色模型"""
    ROLE_TYPE_CHOICES = [
        ('system', _('系统预设')),
        ('custom', _('自定义')),
    ]

    name = models.CharField(_('role name'), max_length=100, help_text='角色名称')
    code = models.CharField(_('role code'), max_length=50, unique=True, help_text='角色代码')
    role_type = models.CharField(
        _('role type'), max_length=20, choices=ROLE_TYPE_CHOICES, default='custom', help_text='角色类型'
    )
    description = models.TextField(_('description'), blank=True, null=True, help_text='角色描述')
    permissions = models.ManyToManyField(Permission, related_name='roles', blank=True, help_text='权限列表')
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)

    class Meta:
        db_table = 'htx_role'
        verbose_name = _('role')
        verbose_name_plural = _('roles')
        ordering = ['name']

    def __str__(self):
        return self.name
