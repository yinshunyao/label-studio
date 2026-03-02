"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import re
from django.http import Http404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from core.permissions import ViewClassPermission, all_permissions
from .models import Dataset, DatasetTask
from .serializers import DatasetSerializer, DatasetListSerializer

logger = logging.getLogger(__name__)


def _calc_quality_score(project):
    """任务中心口径：质量分数 = 首次通过 / 已质检 * 100"""
    from tasks.models import Task
    from tasks.choices import TaskStatusChoices

    quality_checked_count = (
        Task.objects.filter(project=project)
        .exclude(quality_result=0)
        .exclude(task_status__in=[
            TaskStatusChoices.QUALITY_CHECKING,
            TaskStatusChoices.RECHECK,
            TaskStatusChoices.CORRECTION,
        ])
        .count()
    )
    first_pass_count = Task.objects.filter(project=project, quality_result__in=(8, 9)).count()
    if quality_checked_count <= 0:
        return None
    return round(float(first_pass_count) / quality_checked_count * 100, 2)


def _calc_accuracy_score(project):
    """质检报告口径：准确率 = 最终通过 / 抽检样本 * 100"""
    from tasks.models import Task
    from tasks.choices import TaskStatusChoices

    accepted_count = Task.objects.filter(project=project, task_status=TaskStatusChoices.REVIEWING).count()
    rejected_count = Task.objects.filter(project=project, task_status=TaskStatusChoices.CORRECTION).count()
    total_samples = accepted_count + rejected_count
    if total_samples <= 0:
        return None
    return round(float(accepted_count) / total_samples * 100, 2)


def _protocol_label_by_storage(storage_type):
    mapping = {
        'local': 'HTTP',
        'minio': 'MinIO',
        's3': 'S3',
        'oss': 'OSS',
        'cos': 'COS',
        'sftp': 'SFTP',
        'ftp': 'FTP',
        'webdav': 'WebDAV',
        'mysql': 'MySQL',
        'postgresql': 'PostgreSQL',
        'client': 'HTTP',
    }
    return mapping.get(storage_type, str(storage_type or '').upper() or 'UNKNOWN')


def _category_label(category):
    mapping = {
        'image': '图像',
        'text': '文本',
        'audio': '音频',
        'video': '视频',
        'table': '表格',
        'point_cloud': '点云',
        'structure': '结构化数据',
    }
    return mapping.get(category, category or '-')


def _filter_queryset_by_scenario_ids(queryset, scenario_ids):
    if not scenario_ids:
        return queryset.none()
    # Use values_list to avoid deferred-field conflicts with select_related queryset.
    ids_set = {str(x) for x in scenario_ids}
    pks = []
    for pk, business_ids in queryset.values_list('pk', 'business_scenario_ids'):
        if not business_ids:
            continue
        business_ids_set = {str(x) for x in business_ids}
        if ids_set.intersection(business_ids_set):
            pks.append(pk)
    return queryset.filter(pk__in=pks) if pks else queryset.none()


def _resolve_scenario_ids_for_filter(raw_value):
    """
    支持三种输入：
    1) 二级场景 scenario_id（如 L1-01-01） -> 精确匹配该 ID
    2) 一级场景 scenario_id（如 L1-01） -> 匹配该一级下全部二级 ID
    3) 一级场景 code 前缀（如 safety_road） -> 匹配 code 以该前缀开头的一级场景，再展开到全部二级 ID
    """
    value = (raw_value or '').strip()
    if not value:
        return []

    from data_sources.models import BusinessScenario

    # 二级 scenario_id: 直接匹配
    if re.match(r'^L\d+-\d+-\d+$', value):
        return [value]

    # 一级 scenario_id: 匹配其下全部二级
    if re.match(r'^L\d+-\d+$', value):
        l2_ids = list(
            BusinessScenario.objects.filter(level=2, parent__scenario_id=value).values_list('scenario_id', flat=True)
        )
        return l2_ids or [value]

    # code 前缀：先找一级，再展开二级
    level1_by_code = list(
        BusinessScenario.objects.filter(level=1, code__startswith=value).values_list('scenario_id', flat=True)
    )
    if level1_by_code:
        l2_ids = list(
            BusinessScenario.objects.filter(level=2, parent__scenario_id__in=level1_by_code).values_list(
                'scenario_id', flat=True
            )
        )
        return l2_ids or level1_by_code

    # 兜底：兼容传入二级 code（或其他 code）直接找对应 scenario_id
    direct_ids = list(BusinessScenario.objects.filter(code__startswith=value).values_list('scenario_id', flat=True))
    return direct_ids


class DatasetViewSet(viewsets.ModelViewSet):
    """ViewSet for Dataset CRUD operations"""

    queryset = Dataset.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DatasetListSerializer
        return DatasetSerializer
    
    def get_queryset(self):
        """Filter queryset based on search and filters"""
        user = self.request.user
        queryset = Dataset.objects.select_related(
            'data_source',
            'data_standard',
            'created_by',
            'source_project',
        ).filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project__isnull=False,
        )

        # Filter by user/organization: show datasets created by the user or accessible by the organization
        if user.active_organization:
            from organizations.models import OrganizationMember
            org_member_ids = OrganizationMember.objects.filter(
                organization=user.active_organization,
                deleted_at__isnull=True
            ).values_list('user_id', flat=True)
            queryset = queryset.filter(created_by_id__in=org_member_ids)
        else:
            # If no active organization, only show datasets created by the current user
            queryset = queryset.filter(created_by=user)

        # Search by dataset name (兼容 search/name 两种参数)
        search = (self.request.query_params.get('name') or self.request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(name__icontains=search)

        # Filter by business scenario
        business_scenario = (self.request.query_params.get('business_scenario') or '').strip()
        if business_scenario:
            scenario_ids = _resolve_scenario_ids_for_filter(business_scenario)
            queryset = _filter_queryset_by_scenario_ids(queryset, scenario_ids)

        # Filter by status
        status_filter = (self.request.query_params.get('status') or '').strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        # Filter by quality
        quality_filter = self.request.query_params.get('quality', '')
        if quality_filter:
            if quality_filter == "excellent":
                queryset = queryset.filter(quality_score__gte=90)
            elif quality_filter == "good":
                queryset = queryset.filter(quality_score__gte=80, quality_score__lt=90)
            elif quality_filter == "poor" or quality_filter == "needs_improvement":
                queryset = queryset.filter(quality_score__lt=80)
        
        # Filter by task
        task_id = self.request.query_params.get('task_id', '')
        if task_id:
            queryset = queryset.filter(dataset_tasks__task_id=task_id).distinct()
        
        return queryset.order_by('-created_at')

    def retrieve(self, request, *args, **kwargs):
        """Retrieve a dataset instance, return empty response if not found"""
        try:
            instance = self.get_object()
            serializer = self.get_serializer(instance)
            return Response(serializer.data)
        except Http404:
            # 数据集不存在时返回空响应
            return Response({}, status=status.HTTP_200_OK)
        except Exception:
            # 其他异常（如权限错误）也返回空响应
            return Response({}, status=status.HTTP_200_OK)
    
    def create(self, request, *args, **kwargs):
        """Create a new dataset"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        """Update a dataset"""
        instance = self.get_object()
        if instance.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(instance, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)

    def partial_update(self, request, *args, **kwargs):
        """Partially update a dataset"""
        instance = self.get_object()
        if instance.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)

    def destroy(self, request, *args, **kwargs):
        """Soft delete a dataset"""
        instance = self.get_object()
        instance.soft_delete(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'])
    def importable_tasks(self, request):
        """
        获取可导入的已完成标注任务列表
        - 仅返回已完成任务
        - 支持任务名、业务场景筛选
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource

        user = request.user
        queryset = Project.objects.all()

        if user.active_organization:
            queryset = queryset.filter(organization=user.active_organization)
        else:
            queryset = queryset.filter(created_by=user)

        # 仅已完成任务
        queryset = queryset.filter(project_status__in=[ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成'])

        # 排除已导入到未删除数据集的任务（同一任务仅允许导入一次）
        imported_datasets = Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project__isnull=False,
        )
        include_project_id = (request.query_params.get('include_project_id') or '').strip()
        if include_project_id:
            imported_datasets = imported_datasets.exclude(source_project_id=include_project_id)
        imported_project_ids = imported_datasets.values_list('source_project_id', flat=True)
        queryset = queryset.exclude(id__in=imported_project_ids)

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(title__icontains=search)

        business_scenario = (request.query_params.get('business_scenario') or '').strip()
        scenario_ids_for_filter = _resolve_scenario_ids_for_filter(business_scenario) if business_scenario else []

        results = []
        for project in queryset.order_by('-updated_at')[:200]:
            config = project.task_config or project.task_config_draft or {}
            data_source_id = config.get('data_source_id') or config.get('dataset_id')
            data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None
            scenario_ids = (data_source.business_scenario_ids if data_source else []) or []
            if scenario_ids_for_filter:
                scenario_ids_set = {str(x) for x in scenario_ids}
                if not scenario_ids_set.intersection({str(x) for x in scenario_ids_for_filter}):
                    continue
            elif business_scenario and business_scenario not in scenario_ids:
                continue

            task_count = getattr(project, 'task_number', None)
            if task_count is None:
                from tasks.models import Task
                task_count = Task.objects.filter(project=project).count()

            quality_score = _calc_quality_score(project)
            accuracy_score = _calc_accuracy_score(project)

            results.append({
                'id': project.id,
                'title': project.title,
                'project_status': project.project_status,
                'data_count': task_count or 0,
                'quality_score': quality_score,
                'accuracy_score': accuracy_score,
                'data_source_id': data_source.id if data_source else None,
                'data_source_name': data_source.name if data_source else None,
                'business_scenario_ids': scenario_ids,
                'protocol_type': _protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else None,
                'data_type': _category_label(getattr(data_source, 'category', None)) if data_source else None,
                'created_at': project.created_at,
                'updated_at': project.updated_at,
            })

        return Response({'count': len(results), 'results': results}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def import_from_task(self, request):
        """
        从标注任务导入生成数据集
        - save_as_draft=True: 保存草稿
        - save_as_draft=False: 立即生成
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource
        from tasks.models import Task

        source_type = request.data.get('source_type') or Dataset.SourceType.ANNOTATION_TASK
        if source_type != Dataset.SourceType.ANNOTATION_TASK:
            return Response({'error': '当前仅支持从标注任务导入'}, status=status.HTTP_400_BAD_REQUEST)

        source_project_id = request.data.get('source_project_id')
        if not source_project_id:
            return Response({'error': 'source_project_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            project = Project.objects.get(id=source_project_id)
        except Project.DoesNotExist:
            return Response({'error': 'source project not found'}, status=status.HTTP_404_NOT_FOUND)

        if project.project_status not in [ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成']:
            return Response({'error': '仅支持导入已完成任务'}, status=status.HTTP_400_BAD_REQUEST)

        # 防止重复导入同一标注任务（以未删除数据集为准）
        if Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project_id=project.id,
        ).exists():
            return Response({'error': '该标注任务已导入到数据集，请勿重复导入'}, status=status.HTTP_400_BAD_REQUEST)

        config = project.task_config or project.task_config_draft or {}
        data_source_id = config.get('data_source_id') or config.get('dataset_id')
        data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None

        quality_score = _calc_quality_score(project)
        accuracy_score = _calc_accuracy_score(project)

        save_as_draft = bool(request.data.get('save_as_draft', False))
        dataset_name = (request.data.get('name') or '').strip() or f'{project.title}-高质量数据集'

        data_count = getattr(project, 'task_number', None)
        if data_count is None:
            data_count = Task.objects.filter(project=project).count()

        dataset = Dataset.objects.create(
            name=dataset_name,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            protocol_type=_protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else 'label_studio',
            status=Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.PUBLISHED,
            source_project=project,
            data_source=data_source,
            business_scenario_ids=(data_source.business_scenario_ids if data_source else []) or [],
            quality_score=int(round(quality_score)) if quality_score is not None else 0,
            accuracy_score=accuracy_score,
            data_count=data_count or 0,
            created_by=request.user,
        )

        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def configure_from_task(self, request):
        """
        复用“导入生成数据集”页面修改草稿数据集配置，并支持发布
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource
        from tasks.models import Task

        dataset_id = request.data.get('dataset_id')
        if not dataset_id:
            return Response({'error': 'dataset_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
        except Dataset.DoesNotExist:
            return Response({'error': 'dataset not found'}, status=status.HTTP_404_NOT_FOUND)

        if dataset.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)

        source_type = request.data.get('source_type') or Dataset.SourceType.ANNOTATION_TASK
        if source_type != Dataset.SourceType.ANNOTATION_TASK:
            return Response({'error': '当前仅支持从标注任务导入'}, status=status.HTTP_400_BAD_REQUEST)

        source_project_id = request.data.get('source_project_id')
        if not source_project_id:
            return Response({'error': 'source_project_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            project = Project.objects.get(id=source_project_id)
        except Project.DoesNotExist:
            return Response({'error': 'source project not found'}, status=status.HTTP_404_NOT_FOUND)

        if project.project_status not in [ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成']:
            return Response({'error': '仅支持选择已完成任务'}, status=status.HTTP_400_BAD_REQUEST)

        # 防止同一标注任务被多个未删除数据集复用（当前数据集自身除外）
        if Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project_id=project.id,
        ).exclude(id=dataset.id).exists():
            return Response({'error': '该标注任务已导入到其他数据集，请勿重复选择'}, status=status.HTTP_400_BAD_REQUEST)

        config = project.task_config or project.task_config_draft or {}
        data_source_id = config.get('data_source_id') or config.get('dataset_id')
        data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None

        quality_score = _calc_quality_score(project)
        accuracy_score = _calc_accuracy_score(project)

        save_as_draft = bool(request.data.get('save_as_draft', True))
        dataset_name = (request.data.get('name') or '').strip() or f'{project.title}-高质量数据集'

        data_count = getattr(project, 'task_number', None)
        if data_count is None:
            data_count = Task.objects.filter(project=project).count()

        dataset.name = dataset_name
        dataset.source_type = Dataset.SourceType.ANNOTATION_TASK
        dataset.protocol_type = (
            _protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else 'label_studio'
        )
        dataset.status = Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.PUBLISHED
        dataset.source_project = project
        dataset.data_source = data_source
        dataset.business_scenario_ids = (data_source.business_scenario_ids if data_source else []) or []
        dataset.quality_score = int(round(quality_score)) if quality_score is not None else 0
        dataset.accuracy_score = accuracy_score
        dataset.data_count = data_count or 0
        dataset.save()

        DatasetTask.objects.filter(dataset=dataset).exclude(task_id=project.id).delete()
        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch soft delete datasets"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': 'No IDs provided'}, status=status.HTTP_400_BAD_REQUEST)

        queryset = Dataset.objects.filter(id__in=ids, is_deleted=False)
        deleted_count = 0
        for dataset in queryset:
            dataset.soft_delete(request.user)
            deleted_count += 1

        return Response({
            'message': f'Successfully deleted {deleted_count} datasets (soft delete)',
            'deleted_count': deleted_count,
        }, status=status.HTTP_200_OK)
