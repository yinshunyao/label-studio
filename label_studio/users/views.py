"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging

from core.feature_flags import flag_set
from core.middleware import enforce_csrf_checks
from core.utils.common import load_func
from django.conf import settings
from django.contrib import auth
from django.shortcuts import redirect, reverse
from django.utils.http import url_has_allowed_host_and_scheme

logger = logging.getLogger()


def logout(request):
    """Clear session and return home.

    No @login_required: after logout-bridge (or expired session) an authenticated
    check would bounce to /user/login/?next=/logout, often on a wrong absolute host.
    """
    auth.logout(request)

    if settings.LOGOUT_REDIRECT_URL:
        return redirect(settings.LOGOUT_REDIRECT_URL)

    # Relative only — never follow absolute HOSTNAME (LABEL_STUDIO_HOST), which
    # may still be a local default in misconfigured production.
    return redirect(reverse('user-login'))


@enforce_csrf_checks
def user_signup(request):
    """Sign up page - 已禁用用户注册"""
    from django.http import Http404
    raise Http404("用户注册功能已禁用")


@enforce_csrf_checks
def user_login(request):
    """Login page: SPA shell for GET; form POST kept for compatibility."""
    user = request.user
    next_page = request.GET.get('next')

    if not next_page or not url_has_allowed_host_and_scheme(url=next_page, allowed_hosts=request.get_host()):
        if flag_set('fflag_all_feat_dia_1777_ls_homepage_short', user):
            next_page = reverse('main')
        else:
            next_page = reverse('tasks-center')

    login_form = load_func(settings.USER_LOGIN_FORM)

    if user.is_authenticated:
        return redirect(next_page)

    if request.method == 'POST':
        form = login_form(request.POST)
        if form.is_valid():
            from users.functions.common import establish_web_session

            establish_web_session(
                request,
                form.cleaned_data['user'],
                persist_session=form.cleaned_data['persist_session'],
            )
            return redirect(next_page)

    from core.views import spa_view

    return spa_view(request)


def user_account(request, sub_path=None):
    """SPA shell for account settings (React AccountSettingsPage)."""
    user = request.user
    if user.is_authenticated and user.active_organization is None and 'organization_pk' not in request.session:
        return redirect(reverse('main'))

    from core.views import spa_view

    return spa_view(request)
