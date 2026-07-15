"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import time
from datetime import timedelta

from core.permissions import ViewClassPermission, all_permissions
from django.conf import settings
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.db.models import Q
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from jwt_auth.auth import TokenAuthenticationPhaseout
from rest_framework import generics, viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import AccessToken
from users.functions import check_avatar
from users.models import User, Role, Permission
from users.serializers import (
    HotkeysSerializer,
    UserSerializer,
    UserSerializerUpdate,
    WhoAmIUserSerializer,
    RoleSerializer,
    PermissionSerializer,
)

# Fallback when org has no session policy (minutes → matches SessionTimeoutPolicy default 8d)
DINGO_BRIDGE_TOKEN_TTL_FALLBACK = timedelta(days=8)


class DingoBridgeAccessToken(AccessToken):
    """LS JWT for Dingo SSO jump + server-to-server calls; lifetime set per request."""

    lifetime = DINGO_BRIDGE_TOKEN_TTL_FALLBACK


def _org_session_max_age(user) -> timedelta:
    """Label Studio Web session hard limit (max_session_age)."""
    org = getattr(user, 'active_organization', None)
    if org is not None:
        try:
            policy = org.session_timeout_policy
            minutes = int(policy.max_session_age or 0)
            if minutes > 0:
                return timedelta(minutes=minutes)
        except Exception:
            pass
    # Global fallback (seconds)
    try:
        seconds = int(getattr(settings, 'MAX_SESSION_AGE', 0) or 0)
        if seconds > 0:
            return timedelta(seconds=seconds)
    except (TypeError, ValueError):
        pass
    return DINGO_BRIDGE_TOKEN_TTL_FALLBACK


def _bridge_token_lifetime_for_request(request) -> timedelta:
    """
    Align bridge JWT with remaining LS Web session lifetime.

    LS keeps the user "online" until max_session_age since last_login (and idle
    soft-expiry via session cookie). Bridge JWT issued at jump time uses the
    remaining max_session_age window so Dingo authorization ends with that login.
    """
    max_age = _org_session_max_age(request.user)
    remaining = max_age
    try:
        session = getattr(request, 'session', None)
        last_login = session.get('last_login') if session is not None else None
        if last_login is not None:
            elapsed = max(0.0, time.time() - float(last_login))
            remaining = max_age - timedelta(seconds=elapsed)
    except (TypeError, ValueError, AttributeError):
        remaining = max_age

    # Floor: avoid issuing already-expired tokens if session is about to die
    if remaining.total_seconds() < 60:
        return timedelta(seconds=60)
    return remaining


logger = logging.getLogger(__name__)


def _exclude_pre_annotate_system_users(queryset):
    """Exclude auto-created pre-annotation system users from generic user lists."""
    return queryset.exclude(
        Q(role__code='pre_annotator')
        | Q(role__name='预标注员')
        | Q(first_name='预标注员')
        | Q(username='预标注员')
        | (Q(email__istartswith='pre_annotate') & Q(email__iendswith='@system.local'))
    )

_user_schema = {
    'type': 'object',
    'properties': {
        'id': {
            'type': 'integer',
            'description': 'User ID',
        },
        'first_name': {
            'type': 'string',
            'description': 'First name of the user',
        },
        'last_name': {
            'type': 'string',
            'description': 'Last name of the user',
        },
        'username': {
            'type': 'string',
            'description': 'Username of the user',
        },
        'email': {
            'type': 'string',
            'description': 'Email of the user',
        },
        'avatar': {
            'type': 'string',
            'description': 'Avatar URL of the user',
        },
        'initials': {
            'type': 'string',
            'description': 'Initials of the user',
        },
        'phone': {
            'type': 'string',
            'description': 'Phone number of the user',
        },
        'allow_newsletters': {
            'type': 'boolean',
            'description': 'Whether the user allows newsletters',
        },
    },
}


@method_decorator(
    name='update',
    decorator=extend_schema(
        tags=['Users'],
        summary='Save user details',
        description="""
    Save details for a specific user, such as their name or contact information, in Label Studio.
    """,
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='User ID'),
        ],
        request=UserSerializer,
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
@method_decorator(
    name='list',
    decorator=extend_schema(
        tags=['Users'],
        summary='List users',
        description='List the users that exist on the Label Studio server.',
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'list',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='create',
    decorator=extend_schema(
        tags=['Users'],
        summary='Create new user',
        description='Create a user in Label Studio.',
        request={
            'application/json': _user_schema,
        },
        responses={201: UserSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'create',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='retrieve',
    decorator=extend_schema(
        tags=['Users'],
        summary='Get user info',
        description='Get info about a specific Label Studio user, based on the user ID.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='User ID'),
        ],
        request=None,
        responses={200: UserSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'get',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='partial_update',
    decorator=extend_schema(
        tags=['Users'],
        summary='Update user details',
        description="""
        Update details for a specific user, such as their name or contact information, in Label Studio.
        """,
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='User ID'),
        ],
        request={
            'application/json': _user_schema,
        },
        responses={200: UserSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'update',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='destroy',
    decorator=extend_schema(
        tags=['Users'],
        summary='Delete user',
        description='Delete a specific Label Studio user.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='User ID'),
        ],
        request=None,
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'delete',
            'x-fern-audiences': ['public'],
        },
    ),
)
class UserAPI(viewsets.ModelViewSet):
    serializer_class = UserSerializer
    permission_required = ViewClassPermission(
        GET=all_permissions.organizations_change,
        PUT=all_permissions.organizations_change,
        POST=all_permissions.organizations_change,
        PATCH=all_permissions.organizations_view,
        DELETE=all_permissions.organizations_change,
    )
    http_method_names = ['get', 'post', 'head', 'patch', 'delete']

    def check_admin_permission(self, user):
        """检查用户是否有管理员或超级管理员权限"""
        if not user or not user.is_authenticated:
            return False
        
        # 超级管理员有所有权限
        if hasattr(user, 'role') and user.role and user.role.code == 'super_admin':
            return True
        
        # 管理员有角色管理和用户管理权限
        if hasattr(user, 'role') and user.role and user.role.code == 'admin':
            return True
        
        return False

    def list(self, request, *args, **kwargs):
        """列表用户"""
        # 如果是任务中心添加成员场景，放宽权限要求
        is_for_task_members = request.query_params.get('for_task_members', '').lower() == 'true'
        include_system_users = request.query_params.get('include_system_users', '').lower() == 'true'
        
        if not is_for_task_members and not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限访问用户管理')
        
        # 获取查询参数
        search = request.query_params.get('search', '')
        role_code = request.query_params.get('role_code', '').strip()
        organization_id = request.query_params.get('organization_id', None)
        
        # 获取基础查询集
        if is_for_task_members:
            # 任务中心/数据列表场景：与 data_manager.get_annotators 一致，同时包含
            # organizations 成员与 active_organization 归属用户，避免 annotators 引用无法解析。
            organization = request.user.active_organization
            if organization:
                queryset = User.objects.filter(
                    Q(organizations=organization) | Q(active_organization_id=organization.id)
                ).select_related('role').distinct()
                # 默认排除预标注系统用户，避免被误选为任务成员；
                # 仅数据列表场景显式传 include_system_users=true 时包含系统用户，供标注人列展示与引用解析。
                if not include_system_users:
                    queryset = _exclude_pre_annotate_system_users(queryset)
            else:
                queryset = User.objects.none()
        else:
            # 管理员场景：使用原有的查询逻辑
            queryset = self.get_queryset()
            # 用户管理列表默认过滤预标注系统用户，避免误操作
            queryset = _exclude_pre_annotate_system_users(queryset)
        
        # 应用搜索过滤
        if search:
            queryset = queryset.filter(
                Q(username__icontains=search) |
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(email__icontains=search)
            )
        
        # 应用角色过滤
        if role_code:
            queryset = queryset.filter(role__code=role_code)
        
        # 应用组织过滤（如果指定）
        if organization_id:
            try:
                org_id = int(organization_id)
                queryset = queryset.filter(active_organization_id=org_id)
            except ValueError:
                pass
        
        # 分页处理
        # 如果是任务中心场景，不进行分页，返回所有用户
        if is_for_task_members:
            serializer = self.get_serializer(queryset, many=True)
            data = serializer.data
            if role_code and len(data) == 0:
                logger.debug(
                    'users list for_task_members with role_code=%r returned 0 results. '
                    'Ensure migration 0018_add_expert_role is applied and at least one org user has that role.',
                    role_code,
                )
            return Response(data)
        else:
            # 管理员场景：使用分页
            page = self.paginate_queryset(queryset)
            if page is not None:
                serializer = self.get_serializer(page, many=True)
                return self.get_paginated_response(serializer.data)
            
            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        """创建用户"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限创建用户')
        return super().create(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        """获取用户详情"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限查看用户详情')
        return super().retrieve(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        """更新用户"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限更新用户')
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        """部分更新用户"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限更新用户')
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        """删除用户"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限删除用户')
        return super().destroy(request, *args, **kwargs)

    def get_queryset(self):
        return User.objects.filter(organizations=self.request.user.active_organization)

    @extend_schema(exclude=True)
    @action(detail=True, methods=['delete', 'post'], permission_required=all_permissions.avatar_any)
    def avatar(self, request, pk):
        if request.method == 'POST':
            avatar = check_avatar(request.FILES)
            request.user.avatar = avatar
            request.user.save()
            return Response({'detail': 'avatar saved'}, status=200)

        elif request.method == 'DELETE':
            request.user.avatar = None
            request.user.save()
            return Response(status=204)

    @extend_schema(
        tags=['Users'],
        summary='Reset user password',
        description='Reset a user password to ls123456. Only administrators can perform this action.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='User ID'),
        ],
        request=None,
        responses={
            200: OpenApiResponse(
                description='Password reset successfully',
                response={
                    'type': 'object',
                    'properties': {'detail': {'type': 'string'}},
                },
            )
        },
        extensions={
            'x-fern-audiences': ['internal'],
        },
    )
    @action(detail=True, methods=['post'], permission_required=all_permissions.organizations_change, url_path='reset-password')
    def reset_password(self, request, pk=None):
        """重置用户密码为ls123456"""
        # 检查管理员权限
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限重置用户密码')
        
        # 获取要重置密码的用户
        user = self.get_object()
        
        # 重置密码为ls123456
        default_password = 'ls123456'
        user.set_password(default_password)
        user.save()
        
        logger.info(f'Password reset for user {user.id} by admin {request.user.id}')
        return Response({'detail': '密码已重置为ls123456'}, status=200)

    def get_serializer_class(self):
        if self.request.method in {'PUT', 'PATCH'}:
            return UserSerializerUpdate
        return super().get_serializer_class()

    def get_serializer_context(self):
        context = super(UserAPI, self).get_serializer_context()
        context['user'] = self.request.user
        return context

    def perform_create(self, serializer):
        # 获取验证后的数据
        validated_data = serializer.validated_data.copy()
        username = validated_data.get('username', '').strip()
        
        if not username:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'username': ['用户名不能为空']})
        
        # 检查用户名是否已存在
        if User.objects.filter(username=username).exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'username': ['用户名已存在']})
        
        # 如果没有提供email，使用username@system.local作为默认email
        email = validated_data.get('email', '').strip()
        if not email:
            email = f"{username}@system.local"
        
        # 创建用户实例（使用临时密码，然后立即更改）
        temp_password = 'temp_password_for_creation'
        instance = User.objects.create_user(
            email=email,
            password=temp_password,
            username=username,
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
        )
        
        # 设置角色（如果有）
        if validated_data.get('role'):
            instance.role = validated_data['role']
        
        # 设置用户标签（如果有）
        tags = validated_data.get('tags')
        if tags is not None:
            instance.tags = tags if isinstance(tags, list) else []
        
        # 设置默认密码为ls123456
        default_password = 'ls123456'
        instance.set_password(default_password)
        instance.save()
        
        # 添加到当前用户的组织
        self.request.user.active_organization.add_user(instance)
        
        # 将创建的实例设置到 serializer，这样 to_representation 才能正确工作
        serializer.instance = instance

    def retrieve(self, request, *args, **kwargs):
        return super(UserAPI, self).retrieve(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        result = super(UserAPI, self).partial_update(request, *args, **kwargs)

        # throw MethodNotAllowed if read-only fields are attempted to be updated
        read_only_fields = self.get_serializer_class().Meta.read_only_fields
        for field in read_only_fields:
            if field in request.data:
                raise MethodNotAllowed('PATCH', detail=f'Cannot update read-only field: {field}')

        # newsletters
        if 'allow_newsletters' in request.data:
            user = User.objects.get(id=request.user.id)  # we need an updated user
            request.user.advanced_json = {  # request.user instance will be unchanged in request all the time
                'email': user.email,
                'allow_newsletters': user.allow_newsletters,
                'update-notifications': 1,
                'new-user': 0,
            }
        return result

    def destroy(self, request, *args, **kwargs):
        return super(UserAPI, self).destroy(request, *args, **kwargs)


@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Users'],
        summary='Reset user token',
        description='Reset the user token for the current user.',
        request=None,
        responses={
            201: OpenApiResponse(
                description='User token response',
                response={
                    'type': 'object',
                    'properties': {'token': {'type': 'string'}},
                },
            )
        },
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'reset_token',
            'x-fern-audiences': ['public'],
        },
    ),
)
class UserResetTokenAPI(APIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    queryset = User.objects.all()
    permission_required = all_permissions.users_token_any

    def post(self, request, *args, **kwargs):
        user = request.user
        token = user.reset_token()
        logger.debug(f'New token for user {user.pk} is {token.key}')
        return Response({'token': token.key}, status=201)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Users'],
        summary='Get user token',
        description='Get a user token to authenticate to the API as the current user.',
        request=None,
        responses={
            200: OpenApiResponse(
                description='User token response',
                response={
                    'type': 'object',
                    'properties': {'detail': {'type': 'string'}},
                },
            )
        },
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'get_token',
            'x-fern-audiences': ['public'],
        },
    ),
)
class UserGetTokenAPI(APIView):
    parser_classes = (JSONParser,)
    permission_required = all_permissions.users_token_any

    def get(self, request, *args, **kwargs):
        user = request.user
        token = Token.objects.get(user=user)
        return Response({'token': str(token)}, status=200)


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Users'],
        summary='Get short-lived token for Dingo workbench jump',
        description=(
            'Issue a JWT access token aligned with the current Label Studio Web session '
            '(organization session_timeout_policy.max_session_age remaining time). '
            'Used for Dingo workbench jump and subsequent server-to-server list/export.'
        ),
        request=None,
        responses={
            200: OpenApiResponse(
                description='Bridge token response',
                response={
                    'type': 'object',
                    'properties': {
                        'token': {'type': 'string'},
                        'token_type': {'type': 'string'},
                        'expires_in': {'type': 'integer'},
                        'session_max_age_seconds': {'type': 'integer'},
                    },
                },
            )
        },
    ),
)
class UserDingoBridgeTokenAPI(APIView):
    """Session-scoped JWT for Dingo auto-login jump (TTL = remaining LS session)."""

    parser_classes = (JSONParser,)
    authentication_classes = [SessionAuthentication, JWTAuthentication, TokenAuthenticationPhaseout]
    permission_classes = (IsAuthenticated,)

    def get(self, request, *args, **kwargs):
        user = request.user
        org = user.active_organization
        if org is None:
            return Response({'detail': 'No active organization'}, status=400)

        jwt_settings = getattr(org, 'jwt', None)
        if jwt_settings is None or not jwt_settings.api_tokens_enabled:
            return Response(
                {
                    'detail': (
                        'Organization has JWT API tokens disabled; '
                        'cannot open Dingo workbench. Enable JWT API tokens '
                        'in organization settings, or contact an admin.'
                    )
                },
                status=403,
            )

        lifetime = _bridge_token_lifetime_for_request(request)
        token = DingoBridgeAccessToken.for_user(user)
        token.set_exp(lifetime=lifetime)
        return Response(
            {
                'token': str(token),
                'token_type': 'Bearer',
                'expires_in': int(lifetime.total_seconds()),
                'session_max_age_seconds': int(_org_session_max_age(user).total_seconds()),
            },
            status=200,
        )


@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Users'],
        summary='Retrieve my user',
        description='Retrieve details of the account that you are using to access the API.',
        request=None,
        responses={200: WhoAmIUserSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'whoami',
            'x-fern-audiences': ['public'],
        },
    ),
)
class UserWhoAmIAPI(generics.RetrieveAPIView):
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    queryset = User.objects.all()
    permission_classes = (IsAuthenticated,)
    serializer_class = WhoAmIUserSerializer

    def get_object(self):
        return self.request.user

    def get(self, request, *args, **kwargs):
        return super(UserWhoAmIAPI, self).get(request, *args, **kwargs)


@method_decorator(
    name='post',
    decorator=extend_schema(
        tags=['Users'],
        summary='Change current user password',
        description='Allow the current authenticated user to change their own password.',
        request={
            'type': 'object',
            'properties': {
                'current_password': {'type': 'string'},
                'new_password': {'type': 'string'},
                'confirm_password': {'type': 'string'},
            },
            'required': ['current_password', 'new_password', 'confirm_password'],
        },
        responses={
            200: OpenApiResponse(
                description='Password changed successfully',
                response={
                    'type': 'object',
                    'properties': {'detail': {'type': 'string'}},
                },
            )
        },
        extensions={
            'x-fern-audiences': ['internal'],
        },
    ),
)
class UserChangePasswordAPI(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def post(self, request, *args, **kwargs):
        user = request.user
        current_password = request.data.get('current_password', '')
        new_password = request.data.get('new_password', '')
        confirm_password = request.data.get('confirm_password', '')

        if not current_password:
            return Response({'detail': '请输入当前密码'}, status=400)
        if not new_password:
            return Response({'detail': '请输入新密码'}, status=400)
        if not confirm_password:
            return Response({'detail': '请输入确认密码'}, status=400)
        if new_password != confirm_password:
            return Response({'detail': '新密码与确认密码不一致'}, status=400)
        if new_password == current_password:
            return Response({'detail': '新密码不能与当前密码相同'}, status=400)
        if not user.check_password(current_password):
            return Response({'detail': '当前密码不正确'}, status=400)

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            detail = exc.messages[0] if exc.messages else '新密码不符合要求'
            return Response({'detail': detail}, status=400)

        user.set_password(new_password)
        user.save(update_fields=['password'])
        update_session_auth_hash(request, user)
        logger.info(f'User {user.id} changed own password')

        return Response({'detail': '密码修改成功'}, status=200)


@method_decorator(
    name='patch',
    decorator=extend_schema(
        tags=['Users'],
        summary='Update user hotkeys',
        description='Update the custom hotkeys configuration for the current user.',
        request=HotkeysSerializer,
        responses={200: HotkeysSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'update_hotkeys',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='get',
    decorator=extend_schema(
        tags=['Users'],
        summary='Get user hotkeys',
        description='Retrieve the custom hotkeys configuration for the current user.',
        request=None,
        responses={200: HotkeysSerializer},
        extensions={
            'x-fern-sdk-group-name': 'users',
            'x-fern-sdk-method-name': 'get_hotkeys',
            'x-fern-audiences': ['public'],
        },
    ),
)
class UserHotkeysAPI(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def get(self, request, *args, **kwargs):
        """Retrieve the current user's hotkeys configuration"""
        try:
            user = request.user
            custom_hotkeys = user.custom_hotkeys or {}

            serializer = HotkeysSerializer(data={'custom_hotkeys': custom_hotkeys})
            if serializer.is_valid():
                return Response(serializer.validated_data, status=200)
            else:
                # If stored data is invalid, return empty config
                logger.warning(f'Invalid hotkeys data for user {user.pk}: {serializer.errors}')
                return Response({'custom_hotkeys': {}}, status=200)

        except Exception as e:
            logger.error(f'Error retrieving hotkeys for user {request.user.pk}: {str(e)}')
            return Response({'error': 'Failed to retrieve hotkeys configuration'}, status=500)

    def patch(self, request, *args, **kwargs):
        """Update the current user's hotkeys configuration"""
        try:
            serializer = HotkeysSerializer(data=request.data)

            if not serializer.is_valid():
                return Response({'error': 'Invalid hotkeys configuration', 'details': serializer.errors}, status=400)

            user = request.user

            # Security check: Ensure user can only update their own hotkeys
            if not user.is_authenticated:
                return Response({'error': 'Authentication required'}, status=401)

            # Update user's hotkeys
            user.custom_hotkeys = serializer.validated_data['custom_hotkeys']
            user.save(update_fields=['custom_hotkeys'])

            logger.info(f'Updated hotkeys for user {user.pk}')

            return Response(serializer.validated_data, status=200)

        except Exception as e:
            logger.error(f'Error updating hotkeys for user {request.user.pk}: {str(e)}')
            return Response({'error': 'Failed to update hotkeys configuration'}, status=500)


# =============================================================================
# Role and Permission API
# =============================================================================


@method_decorator(
    name='list',
    decorator=extend_schema(
        tags=['Roles'],
        summary='List roles',
        description='List all roles with their permissions.',
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'list',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='create',
    decorator=extend_schema(
        tags=['Roles'],
        summary='Create role',
        description='Create a new role.',
        request=RoleSerializer,
        responses={201: RoleSerializer},
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'create',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='retrieve',
    decorator=extend_schema(
        tags=['Roles'],
        summary='Get role',
        description='Get role details by ID.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='Role ID'),
        ],
        responses={200: RoleSerializer},
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'get',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='update',
    decorator=extend_schema(
        tags=['Roles'],
        summary='Update role',
        description='Update role details and permissions.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='Role ID'),
        ],
        request=RoleSerializer,
        responses={200: RoleSerializer},
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'update',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='partial_update',
    decorator=extend_schema(
        tags=['Roles'],
        summary='Partially update role',
        description='Partially update role details and permissions.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='Role ID'),
        ],
        request=RoleSerializer,
        responses={200: RoleSerializer},
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'update',
            'x-fern-audiences': ['public'],
        },
    ),
)
@method_decorator(
    name='destroy',
    decorator=extend_schema(
        tags=['Roles'],
        summary='Delete role',
        description='Delete a role. System roles cannot be deleted.',
        parameters=[
            OpenApiParameter(name='id', type=OpenApiTypes.INT, location='path', description='Role ID'),
        ],
        extensions={
            'x-fern-sdk-group-name': 'roles',
            'x-fern-sdk-method-name': 'delete',
            'x-fern-audiences': ['public'],
        },
    ),
)
class RoleAPI(viewsets.ModelViewSet):
    """角色管理API"""
    serializer_class = RoleSerializer
    permission_required = ViewClassPermission(
        GET=all_permissions.organizations_view,
        POST=all_permissions.organizations_change,
        PUT=all_permissions.organizations_change,
        PATCH=all_permissions.organizations_change,
        DELETE=all_permissions.organizations_change,
    )

    def check_admin_permission(self, user):
        """检查用户是否有管理员或超级管理员权限"""
        if not user or not user.is_authenticated:
            return False
        
        # 超级管理员有所有权限
        if hasattr(user, 'role') and user.role and user.role.code == 'super_admin':
            return True
        
        # 管理员有角色管理和用户管理权限
        if hasattr(user, 'role') and user.role and user.role.code == 'admin':
            return True
        
        return False

    def list(self, request, *args, **kwargs):
        """列表角色"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限访问角色管理')
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        """创建角色"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限创建角色')
        return super().create(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        """获取角色详情"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限查看角色详情')
        return super().retrieve(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        """更新角色"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限更新角色')
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        """部分更新角色"""
        if not self.check_admin_permission(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('您没有权限更新角色')
        return super().partial_update(request, *args, **kwargs)

    def get_queryset(self):
        return Role.objects.prefetch_related('permissions').all().order_by('name')

    def destroy(self, request, *args, **kwargs):
        """删除角色，系统预设角色不能删除"""
        instance = self.get_object()
        if instance.role_type == 'system':
            return Response({'error': '系统预设角色不能删除'}, status=400)
        return super().destroy(request, *args, **kwargs)


@method_decorator(
    name='list',
    decorator=extend_schema(
        tags=['Permissions'],
        summary='List permissions',
        description='List all available permissions.',
        extensions={
            'x-fern-sdk-group-name': 'permissions',
            'x-fern-sdk-method-name': 'list',
            'x-fern-audiences': ['public'],
        },
    ),
)
class PermissionAPI(generics.ListAPIView):
    """权限列表API"""
    serializer_class = PermissionSerializer
    permission_required = ViewClassPermission(GET=all_permissions.organizations_view)

    def get_queryset(self):
        return Permission.objects.all().order_by('code')
