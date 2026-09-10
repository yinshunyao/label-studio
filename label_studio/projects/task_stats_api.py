"""任务中心生产质控统计 API，口径见 production_stats。"""
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from projects.models import Project
from projects.production_stats import build_project_production_stats
from projects.tasks_center_api import _deny_if_project_access_forbidden


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务生产质控统计',
    description='任务卡片统计浮窗：按当前任务聚合状态/标签/样本/人员指标，不扫描标注 JSON。',
)
class TaskProductionStatsAPI(generics.GenericAPIView):
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def get(self, request, pk):
        project = self.get_object()
        denied = _deny_if_project_access_forbidden(request, project)
        if denied:
            return denied
        payload = build_project_production_stats(project)
        return Response(payload, status=status.HTTP_200_OK)
