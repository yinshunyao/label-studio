from django.urls import path

from . import api, model_template_api

app_name = 'model_services'

urlpatterns = [
    path('api/model-services/', api.ModelServiceListCreateAPI.as_view(), name='list-create'),
    path('api/model-services/discover/', api.ModelServiceDiscoverBuiltinAPI.as_view(), name='discover-builtin'),
    path(
        'api/model-services/templates/install/',
        api.ModelServiceInstallTemplateAPI.as_view(),
        name='install-template',
    ),
    path('api/model-templates/', model_template_api.ModelTemplateListCreateAPI.as_view(), name='model-templates'),
    path(
        'api/model-templates/<str:template_id>/',
        model_template_api.ModelTemplateDetailAPI.as_view(),
        name='model-template-detail',
    ),
    path('api/model-services/<int:pk>/', api.ModelServiceDetailAPI.as_view(), name='detail'),
    path('api/model-services/<int:pk>/start/', api.ModelServiceStartAPI.as_view(), name='start'),
    path('api/model-services/<int:pk>/startup-status/', api.ModelServiceStartupStatusAPI.as_view(), name='startup-status'),
    path('api/model-services/<int:pk>/logs/', api.ModelServiceLogsAPI.as_view(), name='logs'),
    path('api/model-services/<int:pk>/stop/', api.ModelServiceStopAPI.as_view(), name='stop'),
    path('api/model-services/test-connection/', api.ModelServiceTestConnectionAPI.as_view(), name='test-connection'),
    path('api/model-services/running/', api.ModelServiceRunningListAPI.as_view(), name='running-list'),
    path('api/model-services/selectable/', api.ModelServiceSelectableListAPI.as_view(), name='selectable-list'),
]
