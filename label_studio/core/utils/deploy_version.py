"""Runtime deploy version override from DEPLOY_VERSION environment variable."""

from django.conf import settings


def _normalized(value):
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def get_deploy_version():
    return _normalized(getattr(settings, 'DEPLOY_VERSION', None))


def get_deploy_cache_token():
    """Token for static asset ?v= query strings; None means use git-derived default."""
    return get_deploy_version()


def apply_deploy_version_overrides(versions: dict) -> dict:
    """Patch collect_versions() result when DEPLOY_VERSION is set."""
    deploy_version = get_deploy_version()
    if not deploy_version:
        return versions

    backend_key = 'label-studio-os-backend'
    backend = dict(versions.get(backend_key) or {})
    backend['version'] = deploy_version
    backend['commit'] = deploy_version
    versions[backend_key] = backend
    return versions


def backend_commit_for_template(versions: dict) -> str:
    """Resolve versions.backend.commit for Django templates."""
    token = get_deploy_cache_token()
    if token:
        return token

    os_release = versions.get('label-studio-os-backend', {}).get('commit', 'none')
    if 'label-studio-enterprise-backend' in versions:
        ent_commit = versions['label-studio-enterprise-backend'].get('commit')
        if ent_commit:
            os_release = ent_commit
    return str(os_release)[0:6]
