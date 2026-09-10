"""Public APP_SETTINGS payload for spa.html and GET /api/bootstrap."""
import json

from core.feature_flags import all_flags
from core.utils.common import collect_versions
from core.utils.deploy_version import backend_commit_for_template
from django.conf import settings as django_settings


def _versions_for_frontend():
    versions = collect_versions()
    os_release = versions.get('label-studio-os-backend', {}).get('commit', 'none')[0:6]
    versions['lsf'] = versions.get('label-studio-frontend', {})
    versions['lsf']['commit'] = versions['lsf'].get('commit', os_release)[0:6]
    versions['dm2'] = versions.get('dm2', {})
    versions['dm2']['commit'] = versions['dm2'].get('commit', os_release)[0:6]
    versions['backend'] = {'commit': backend_commit_for_template(versions)}
    return versions


def serialize_app_user(user):
    if not user or not getattr(user, 'is_authenticated', False):
        return None
    role = getattr(user, 'role', None)
    payload = {
        'id': user.pk,
        'username': user.username or '',
        'firstName': user.first_name or '',
        'lastName': user.last_name or '',
        'initials': user.get_initials(),
        'email': user.email or '',
        'customHotkeys': user.custom_hotkeys or {},
        'allow_newsletters': user.allow_newsletters,
        'role_code': role.code if role else None,
        'role': role.code if role else None,
    }
    avatar = user.avatar_url
    if avatar:
        payload['avatar'] = avatar
    return payload


def editor_keymap_object():
    raw = django_settings.EDITOR_KEYMAP
    if isinstance(raw, dict):
        return raw
    try:
        parsed = json.loads(raw or '{}')
        return parsed if isinstance(parsed, dict) else {}
    except (TypeError, ValueError):
        return {}


def public_app_settings(request):
    """JSON-serializable APP_SETTINGS. hostname is empty so the SPA calls same-origin /api."""
    user = getattr(request, 'user', None)
    flags = all_flags(user) if user is not None else {}
    payload = {
        'user': serialize_app_user(user),
        'debug': bool(django_settings.DEBUG),
        'polling': not flags.get('fflag_dev_disable_polling_killswitch_short', False),
        'hostname': '',
        'version': _versions_for_frontend(),
        'sentry_dsn': django_settings.FRONTEND_SENTRY_DSN or None,
        'sentry_rate': str(django_settings.FRONTEND_SENTRY_RATE),
        'sentry_environment': django_settings.FRONTEND_SENTRY_ENVIRONMENT,
        'editor_keymap': editor_keymap_object(),
        'feature_flags': flags,
        'feature_flags_default_value': django_settings.FEATURE_FLAGS_DEFAULT_VALUE,
        'version_edition': django_settings.VERSION_EDITION,
        'server_id': getattr(request, 'server_id', None),
        'collect_analytics': bool(django_settings.COLLECT_ANALYTICS),
        'local_files_document_root': django_settings.LOCAL_FILES_DOCUMENT_ROOT,
        'local_files_serving_enabled': bool(django_settings.LOCAL_FILES_SERVING_ENABLED),
        'data_manager': {
            'max_users_to_display': django_settings.DM_MAX_USERS_TO_DISPLAY,
        },
        'page_title': '',
        'dingo_api_url': django_settings.DINGO_API_URL or None,
        'dingo_front_url': django_settings.DINGO_FRONT_URL or None,
        'flags': {
            'allow_organization_webhooks': bool(django_settings.ALLOW_ORGANIZATION_WEBHOOKS),
            'storage_persistence': bool(getattr(django_settings, 'STORAGE_PERSISTENCE', False)),
            'show_corporate_branding': bool(django_settings.SHOW_CORPORATE_BRANDING),
        },
    }
    return payload
