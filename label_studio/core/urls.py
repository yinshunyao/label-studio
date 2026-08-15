"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

URL Configurations

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/2.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from core import views
from core.utils.static_serve import serve
from django.conf import settings
from django.conf.urls import include
from django.contrib import admin
from django.contrib.auth.decorators import login_required
from django.http import HttpResponseRedirect
from django.shortcuts import render
from django.urls import path, re_path
from django.views.generic.base import RedirectView
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularJSONAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
    SpectacularYAMLAPIView,
)

def tasks_center_view(request):
    """任务中心页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def check_admin_permission(user):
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


def roles_view(request):
    """角色管理页面视图"""
    from django.shortcuts import redirect
    from django.contrib import messages
    
    # 检查权限
    if not check_admin_permission(request.user):
        messages.error(request, '您没有权限访问角色管理页面')
        return redirect('main')
    
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def user_management_view(request):
    """用户管理页面视图"""
    from django.shortcuts import redirect
    from django.contrib import messages
    
    # 检查权限
    if not check_admin_permission(request.user):
        messages.error(request, '您没有权限访问用户管理页面')
        return redirect('main')
    
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def data_sources_view(request):
    """数据源管理页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def business_scenarios_view(request):
    """业务场景管理页面视图"""
    from django.shortcuts import redirect
    from django.contrib import messages

    if not check_admin_permission(request.user):
        messages.error(request, '您没有权限访问业务场景管理页面')
        return redirect('main')

    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def annotation_templates_view(request):
    """标注模板管理页面视图"""
    from django.shortcuts import redirect
    from django.contrib import messages

    if not check_admin_permission(request.user):
        messages.error(request, '您没有权限访问标注模板管理页面')
        return redirect('main')

    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def prompt_templates_view(request):
    """提示词模板管理已合并至标注模板管理，保留旧路径重定向。"""
    from django.shortcuts import redirect
    return redirect("/annotation-templates")


def data_standards_view(request):
    """数据标准管理页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def datasets_view(request):
    """数据集管理页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def quality_benchmark_view(request):
    """质量基准库页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def model_services_view(request):
    """模型服务管理页面视图"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


def data_usage_requests_view(request):
    """数据使用申请管理页面视图（本期占位）"""
    from core.version import get_short_version
    response = {'version': get_short_version()}
    return render(request, 'base.html', response)


urlpatterns = [
    re_path(r'^$', views.main, name='main'),
    re_path(r'^tasks-center/$', login_required(tasks_center_view), name='tasks-center'),
    re_path(r'^roles/$', login_required(roles_view), name='roles'),
    re_path(r'^user-management/$', login_required(user_management_view), name='user-management'),
    re_path(r'^data-sources/$', login_required(data_sources_view), name='data-sources'),
    re_path(r'^data-sources/preview/$', login_required(data_sources_view), name='data-sources-preview'),
    re_path(r'^business-scenarios/$', login_required(business_scenarios_view), name='business-scenarios'),
    re_path(r'^annotation-templates/?$', login_required(annotation_templates_view), name='annotation-templates'),
    re_path(r'^prompt-templates/?$', login_required(prompt_templates_view), name='prompt-templates'),
    re_path(r'^data-standards/?$', login_required(data_standards_view), name='data-standards'),
    re_path(r'^datasets/?$', login_required(datasets_view), name='datasets'),
    re_path(r'^hq-dataset/?$', login_required(datasets_view), name='hq-dataset'),
    re_path(r'^data-usage-requests/?$', login_required(data_usage_requests_view), name='data-usage-requests'),
    re_path(r'^quality-benchmark/?$', login_required(quality_benchmark_view), name='quality-benchmark'),
    re_path(r'^model-services/?$', login_required(model_services_view), name='model-services'),
    re_path(r'^model-templates/?$', login_required(model_services_view), name='model-templates'),
    re_path(r'^sw\.js$', views.static_file_with_host_resolver('js/sw.js', content_type='text/javascript')),
    re_path(
        r'^sw-fallback\.js$',
        views.static_file_with_host_resolver('js/sw-fallback.js', content_type='text/javascript'),
    ),
    re_path(
        r'^brand-assets/(?P<path>.*)$',
        serve,
        kwargs={'document_root': settings.PRODUCT_BRAND_ASSETS_DIR, 'show_indexes': False},
    ),
    re_path(r'^favicon\.ico$', RedirectView.as_view(url=settings.PRODUCT_FAVICON_URL, permanent=False)),
    re_path(
        r'^label-studio-frontend/(?P<path>.*)$',
        serve,
        kwargs={'document_root': settings.EDITOR_ROOT, 'show_indexes': True},
    ),
    re_path(r'^dm/(?P<path>.*)$', serve, kwargs={'document_root': settings.DM_ROOT, 'show_indexes': True}),
    re_path(
        r'^react-app/(?P<path>.*)$',
        serve,
        kwargs={
            'document_root': settings.REACT_APP_ROOT,
            'show_indexes': True,
            'manifest_asset_prefix': 'react-app',
        },
    ),
    re_path(
        r'^static/fonts/roboto/roboto.css$',
        views.static_file_with_host_resolver('fonts/roboto/roboto.css', content_type='text/css'),
    ),
    re_path(r'^static/(?P<path>.*)$', serve, kwargs={'document_root': settings.STATIC_ROOT, 'show_indexes': True}),
    re_path(r'^', include('organizations.urls')),
    re_path(r'^', include('projects.urls')),
    re_path(r'^', include('data_import.urls')),
    re_path(r'^', include('data_manager.urls')),
    re_path(r'^', include('data_export.urls')),
    re_path(r'^', include('data_sources.urls')),
    re_path(r'^', include('data_standards.urls')),
    re_path(r'^', include('datasets.urls')),
    re_path(r'^', include('users.urls')),
    re_path(r'^', include('tasks.urls')),
    re_path(r'^', include('io_storages.urls')),
    re_path(r'^', include('ml.urls')),
    re_path(r'^', include('webhooks.urls')),
    re_path(r'^', include('labels_manager.urls')),
    re_path(r'^', include('fsm.urls')),
    re_path(r'^', include('model_services.urls')),
    re_path(r'version/', views.version_page, name='version'),  # html page
    re_path(r'api/version/', views.version_page, name='api-version'),  # json response
    re_path(r'health/', views.health, name='health'),
    re_path(r'metrics/', views.metrics, name='metrics'),
    re_path(r'trigger500/', views.TriggerAPIError.as_view(), name='metrics'),
    re_path(r'samples/time-series.csv', views.samples_time_series, name='static_time_series'),
    re_path(r'samples/paragraphs.json', views.samples_paragraphs, name='samples_paragraphs'),
    # Legacy swagger URLs redirect to new drf-spectacular URLs
    re_path(r'^swagger\.json$', lambda request: HttpResponseRedirect('/docs/api/schema/json/'), name='schema-json'),
    re_path(r'^swagger\.yaml$', lambda request: HttpResponseRedirect('/docs/api/schema/yaml/'), name='schema-yaml'),
    re_path(
        r'^swagger/$', lambda request: HttpResponseRedirect('/docs/api/schema/swagger-ui/'), name='schema-swagger-ui'
    ),
    # Again for legacy reasons, docs/api?format=openapi redirects to docs/api/schema/json/
    path(
        'docs/api/',
        lambda request: HttpResponseRedirect('/docs/api/schema/json/')
        if request.GET.get('format') == 'openapi'
        else HttpResponseRedirect('/docs/api/schema/redoc/'),
        name='docs-api',
    ),
    path(
        'docs/',
        RedirectView.as_view(url='/static/docs/public/guide/introduction.html', permanent=False),
        name='docs-redirect',
    ),
    path('admin/', admin.site.urls),
    path('django-rq/', include('django_rq.urls')),
    path('feature-flags/', views.feature_flags, name='feature_flags'),
    path('heidi-tips/', views.heidi_tips, name='heidi_tips'),
    path('__lsa/', views.collect_metrics, name='collect_metrics'),
    re_path(r'^api-auth/', include('rest_framework.urls', namespace='rest_framework')),
    re_path(r'^', include('jwt_auth.urls')),
    re_path(r'^', include('session_policy.urls')),
    path('docs/api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('docs/api/schema/swagger-ui/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('docs/api/schema/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    path('docs/api/schema/json/', SpectacularJSONAPIView.as_view(), name='schema-json'),
    path('docs/api/schema/yaml/', SpectacularYAMLAPIView.as_view(), name='schema-yaml'),
]

if settings.DEBUG:
    try:
        import debug_toolbar

        urlpatterns = [path('__debug__/', include(debug_toolbar.urls))] + urlpatterns
    except ImportError:
        pass
