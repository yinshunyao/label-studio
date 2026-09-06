"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import json
import logging
import os
import mimetypes
import shutil
import uuid
import time
import re
from pathlib import Path
from django.conf import settings
from django.db import connection, transaction
from django.db.models.deletion import ProtectedError
from django.db.models import Q
from django.utils import timezone
from datetime import timedelta
from django.http import FileResponse, Http404, HttpResponse, HttpResponseNotModified
from django.core.files.uploadedfile import InMemoryUploadedFile, TemporaryUploadedFile
from core.permissions import ViewClassPermission, all_permissions
from rest_framework.exceptions import ValidationError
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from .models import BimPreviewAsset, DataSource, DataSourceFile, BusinessScenario, BusinessScenarioEditLock
from .serializers import (
    DataSourceSerializer,
    DataSourceListSerializer,
    DataSourceTestConnectionSerializer,
    DataSourcePreviewSerializer,
    DataSourceFileSerializer,
    BusinessScenarioSerializer,
)
from .utils import (
    test_storage_connection,
    list_storage_files,
    scan_data_source_files,
    scan_data_source_files_async,
    apply_selected_files_async,
    preview_governance_files,
    extract_minio_object_path,
    _create_minio_client,
    extract_sftp_file_path,
    _create_sftp_connection,
    extract_ftp_file_path,
)
from .api_interface import (
    ANNOTATION_TEMPLATES,
    PREANNOTATION_FORMATS,
    _coerce_has_preannotation,
    build_example_payload,
    build_ingest_url,
    ensure_ingest_token,
    ingest_payload,
)
from .image_variants import (
    IMAGE_MODE_ORIGINAL,
    normalize_image_mode,
    read_image_pixel_size,
    resolve_image_path_for_mode,
)
from core.redis import start_job_async_or_sync
from .bim_preview.blackhole import BlackHoleError, get_blackhole_client
from .bim_preview.jobs import enqueue_bim_preview_asset
from .bim_preview.service import asset_payload, prepare_asset

logger = logging.getLogger(__name__)
SCENARIO_EDIT_LOCK_TTL_SECONDS = 120
SCENARIO_EDIT_LOCK_ROW_KEY = 'business_scenarios'
POINT_CLOUD_SUFFIXES = {'xyz', 'pts', 'ply', 'pcd', 'las', 'laz'}


def _get_accessible_bim_asset(asset_id, user):
    asset = BimPreviewAsset.objects.select_related('data_source').filter(id=asset_id).first()
    if not asset or not asset.data_source or not asset.data_source.has_permission(user):
        return None
    return asset


class BimPreviewPrepareAPI(APIView):
    permission_required = ViewClassPermission(POST=all_permissions.projects_view)

    def post(self, request):
        data_source_id = request.data.get('data_source_id')
        source_path = str(request.data.get('source_path') or '').strip()
        if not data_source_id or not source_path:
            return Response(
                {'error': 'data_source_id 和 source_path 为必填项'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data_source = DataSource.objects.filter(id=data_source_id).first()
        if not data_source or not data_source.has_permission(request.user):
            return Response({'error': '数据源不存在'}, status=status.HTTP_404_NOT_FOUND)
        if data_source.data_structure != DataSource.DataStructure.BIM_MODEL:
            return Response({'error': '该数据源不是 BIM 类型'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            asset, action = prepare_asset(data_source, source_path)
            if action in {'upload', 'reconvert'}:
                if not enqueue_bim_preview_asset(asset.id, asset.source_fingerprint, action):
                    message = 'BIM 预览后台任务需要启用 Redis/RQ'
                    BimPreviewAsset.objects.filter(id=asset.id).update(
                        status=BimPreviewAsset.Status.FAILED,
                        progress=0,
                        error_message=message,
                        updated_at=timezone.now(),
                    )
                    asset.refresh_from_db()
                    return Response(asset_payload(asset), status=status.HTTP_503_SERVICE_UNAVAILABLE)
            response_status = status.HTTP_200_OK if action == 'reuse' else status.HTTP_202_ACCEPTED
            return Response(asset_payload(asset), status=response_status)
        except (ValueError, FileNotFoundError, ValidationError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception('Failed to prepare BIM preview')
            return Response({'error': 'BIM 预览准备失败'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class BimPreviewStatusAPI(APIView):
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get(self, request, asset_id):
        asset = _get_accessible_bim_asset(asset_id, request.user)
        if not asset:
            return Response({'error': '预览资产不存在'}, status=status.HTTP_404_NOT_FOUND)
        return Response(asset_payload(asset))


class BimPreviewInfoAPI(APIView):
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get(self, request, asset_id):
        asset = _get_accessible_bim_asset(asset_id, request.user)
        if not asset:
            return Response({'error': '预览资产不存在'}, status=status.HTTP_404_NOT_FOUND)
        if asset.status != BimPreviewAsset.Status.READY or not asset.blackhole_dataset_id:
            return Response({'error': 'BIM 模型尚未转换完成'}, status=status.HTTP_409_CONFLICT)
        try:
            dataset = get_blackhole_client().get_preview_info(asset.blackhole_dataset_id)
        except BlackHoleError:
            logger.exception('Failed to get BlackHole preview info for asset %s', asset.id)
            return Response({'error': '获取 BIM 模型预览参数失败'}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(
            {
                'asset_id': asset.id,
                'file_name': Path(asset.source_path).name or 'BIM 模型',
                # Keep the complete object from viewDataSetModel. In particular,
                # resourcesAddress must not be trimmed or rewritten.
                'data_set': dataset,
            }
        )


class TemporaryDataSourceCleanupAPI(APIView):
    # Cleanup is part of the create flow; ownership and temporary-state checks
    # below keep it narrower than the normal data-source delete permission.
    permission_required = ViewClassPermission(DELETE=all_permissions.projects_create)

    def delete(self, request, source_id):
        upload_directory = None
        with transaction.atomic():
            data_source = DataSource.objects.select_for_update().filter(id=source_id).first()
            if not data_source or not data_source.has_permission(request.user):
                return Response({'error': '数据源不存在'}, status=status.HTTP_404_NOT_FOUND)
            if data_source.created_by_id != request.user.id and not getattr(request.user, 'is_superuser', False):
                return Response({'error': '数据源不存在'}, status=status.HTTP_404_NOT_FOUND)
            if not data_source.is_temporary:
                return Response({'error': '只能清理预览创建的临时数据源'}, status=status.HTTP_409_CONFLICT)
            if data_source.datasets.exists():
                return Response({'error': '临时数据源已被数据集使用，不能清理'}, status=status.HTTP_409_CONFLICT)

            if data_source.storage_type == DataSource.StorageType.CLIENT:
                upload_root = (Path(settings.DATA_ROOT_DIR) / 'data-sources').resolve()
                candidate = (upload_root / str(data_source.id)).resolve()
                if candidate.parent == upload_root:
                    upload_directory = candidate

            BimPreviewAsset.objects.filter(data_source=data_source).update(
                status=BimPreviewAsset.Status.CLEANUP_PENDING,
                updated_at=timezone.now(),
            )
            data_source.delete()

        if upload_directory and upload_directory.is_dir():
            try:
                shutil.rmtree(upload_directory)
            except OSError:
                logger.warning('Failed to remove temporary data source directory %s', upload_directory, exc_info=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


def _check_admin_permission(user):
    """检查用户是否有管理员或超级管理员权限"""
    if not user or not user.is_authenticated:
        return False
    role = getattr(user, 'role', None)
    role_code = getattr(role, 'code', None)
    return role_code in ('admin', 'super_admin')


def _is_point_cloud_suffix(file_path: Path) -> bool:
    return file_path.suffix.lower().lstrip('.') in POINT_CLOUD_SUFFIXES


def _parse_xyz_like_points(path: Path, max_scan_lines: int = 20000):
    """Parse xyz-like text file and return (count, min_xyz, max_xyz, truncated)."""
    count = 0
    truncated = False
    min_xyz = [float('inf'), float('inf'), float('inf')]
    max_xyz = [float('-inf'), float('-inf'), float('-inf')]

    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        for i, line in enumerate(f):
            if i >= max_scan_lines:
                truncated = True
                break
            text = line.strip()
            if not text:
                continue
            parts = text.replace(',', ' ').split()
            if len(parts) < 3:
                continue
            try:
                x = float(parts[0])
                y = float(parts[1])
                z = float(parts[2])
            except ValueError:
                continue
            count += 1
            if x < min_xyz[0]:
                min_xyz[0] = x
            if y < min_xyz[1]:
                min_xyz[1] = y
            if z < min_xyz[2]:
                min_xyz[2] = z
            if x > max_xyz[0]:
                max_xyz[0] = x
            if y > max_xyz[1]:
                max_xyz[1] = y
            if z > max_xyz[2]:
                max_xyz[2] = z

    if count == 0:
        return 0, None, None, truncated
    return count, min_xyz, max_xyz, truncated


def _parse_ply_header(path: Path, max_header_lines: int = 200):
    """Read PLY header and return declared vertex count if present."""
    vertex_count = None
    with open(path, 'rb') as f:
        for _ in range(max_header_lines):
            line = f.readline()
            if not line:
                break
            text = line.decode('utf-8', errors='ignore').strip().lower()
            if text.startswith('element vertex'):
                parts = text.split()
                if len(parts) >= 3:
                    try:
                        vertex_count = int(parts[2])
                    except ValueError:
                        pass
            if text == 'end_header':
                break
    return vertex_count


def _parse_pcd_header(path: Path, max_header_lines: int = 200):
    """Read PCD header and return declared points if present."""
    points = None
    with open(path, 'rb') as f:
        for _ in range(max_header_lines):
            line = f.readline()
            if not line:
                break
            text = line.decode('utf-8', errors='ignore').strip()
            upper = text.upper()
            if upper.startswith('POINTS'):
                parts = upper.split()
                if len(parts) >= 2:
                    try:
                        points = int(parts[1])
                    except ValueError:
                        pass
            if upper.startswith('DATA'):
                break
    return points


def _build_lock_payload(user, expires_at=None, acquired_at=None):
    return {
        'user_id': user.id,
        'email': getattr(user, 'email', '') or getattr(user, 'username', ''),
        'acquired_at': int((acquired_at or timezone.now()).timestamp()),
        'expires_at': int((expires_at or (timezone.now() + timedelta(seconds=SCENARIO_EDIT_LOCK_TTL_SECONDS))).timestamp()),
    }


def _is_lock_expired(lock_obj):
    return (not lock_obj.holder_id) or (not lock_obj.expires_at) or (lock_obj.expires_at <= timezone.now())


def _lock_obj_to_payload(lock_obj):
    if not lock_obj or _is_lock_expired(lock_obj) or not lock_obj.holder:
        return None
    return _build_lock_payload(lock_obj.holder, expires_at=lock_obj.expires_at, acquired_at=lock_obj.acquired_at)


def _get_lock_row_for_update():
    lock_obj, _ = BusinessScenarioEditLock.objects.select_for_update().get_or_create(
        lock_key=SCENARIO_EDIT_LOCK_ROW_KEY
    )
    return lock_obj


def _clear_lock(lock_obj):
    lock_obj.holder = None
    lock_obj.acquired_at = None
    lock_obj.expires_at = None
    lock_obj.save(update_fields=['holder', 'acquired_at', 'expires_at', 'updated_at'])


def _get_edit_lock():
    lock_obj = BusinessScenarioEditLock.objects.filter(lock_key=SCENARIO_EDIT_LOCK_ROW_KEY).select_related('holder').first()
    if not lock_obj:
        return None
    if _is_lock_expired(lock_obj):
        # Best-effort cleanup for expired lock rows.
        lock_obj.holder = None
        lock_obj.acquired_at = None
        lock_obj.expires_at = None
        lock_obj.save(update_fields=['holder', 'acquired_at', 'expires_at', 'updated_at'])
        return None
    return _lock_obj_to_payload(lock_obj)


def _serialize_lock(lock, current_user):
    if not lock:
        return {
            'locked': False,
            'owned_by_current_user': False,
            'holder': None,
            'ttl_seconds': SCENARIO_EDIT_LOCK_TTL_SECONDS,
        }
    holder_user_id = lock.get('user_id')
    expires_at = int(lock.get('expires_at') or 0)
    now_ts = int(time.time())
    ttl = expires_at - now_ts if expires_at > now_ts else 0
    return {
        'locked': True,
        'owned_by_current_user': bool(current_user and holder_user_id == current_user.id),
        'holder': {
            'user_id': holder_user_id,
            'email': lock.get('email', ''),
        },
        'ttl_seconds': ttl,
    }


def _acquire_edit_lock(user):
    with transaction.atomic():
        lock_obj = _get_lock_row_for_update()
        now = timezone.now()
        expired = _is_lock_expired(lock_obj)
        if expired or lock_obj.holder_id == user.id:
            lock_obj.holder = user
            lock_obj.acquired_at = now
            lock_obj.expires_at = now + timedelta(seconds=SCENARIO_EDIT_LOCK_TTL_SECONDS)
            lock_obj.save(update_fields=['holder', 'acquired_at', 'expires_at', 'updated_at'])
            return True, _lock_obj_to_payload(lock_obj)
        return False, _lock_obj_to_payload(lock_obj)


def _heartbeat_edit_lock(user):
    with transaction.atomic():
        lock_obj = _get_lock_row_for_update()
        now = timezone.now()
        expired = _is_lock_expired(lock_obj)
        if lock_obj.holder_id == user.id and not expired:
            lock_obj.expires_at = now + timedelta(seconds=SCENARIO_EDIT_LOCK_TTL_SECONDS)
            lock_obj.save(update_fields=['expires_at', 'updated_at'])
            return True, _lock_obj_to_payload(lock_obj)
        if expired:
            _clear_lock(lock_obj)
            return False, None
        return False, _lock_obj_to_payload(lock_obj)


def _release_edit_lock(user):
    with transaction.atomic():
        lock_obj = _get_lock_row_for_update()
        if _is_lock_expired(lock_obj):
            _clear_lock(lock_obj)
            return False
        if lock_obj.holder_id == user.id:
            _clear_lock(lock_obj)
            return True
        return False


def _scenario_json_path():
    return Path(__file__).resolve().parent.parent / 'core' / 'scenario.json'


def _split_tag_values(value):
    if value is None:
        return []
    if isinstance(value, list):
        source = value
    else:
        source = re.split(r'[,，、;；\n]', str(value))
    normalized = []
    for item in source:
        text = str(item).strip()
        if text and text not in normalized:
            normalized.append(text)
    return normalized


def ensure_business_scenarios_seeded():
    """Seed business scenarios from scenario.json when DB table is empty."""
    if BusinessScenario.objects.exists():
        return

    scenario_path = _scenario_json_path()
    try:
        with open(scenario_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        logger.warning('Failed to seed business scenarios: scenario.json unavailable')
        return

    if not isinstance(data, list):
        return

    with transaction.atomic():
        if BusinessScenario.objects.exists():
            return

        created = {}
        for row in data:
            if not isinstance(row, dict):
                continue
            sid = str(row.get('id') or '').strip()
            if not sid:
                continue
            obj = BusinessScenario.objects.create(
                scenario_id=sid,
                code=str(row.get('code') or BusinessScenario._build_default_code(sid)).strip(),
                name=str(row.get('name') or sid).strip(),
                level=int(row.get('level') or 1),
                definition=str(row.get('definition') or '').strip(),
                server_business=_split_tag_values(row.get('server_business')),
                data_composition=_split_tag_values(row.get('data_composition')),
                sort_order=0,
            )
            created[sid] = obj

        sibling_order = {}
        for row in data:
            if not isinstance(row, dict):
                continue
            sid = str(row.get('id') or '').strip()
            obj = created.get(sid)
            if not obj:
                continue
            parent_sid = str(row.get('parent_scenario') or '').strip() or None
            parent_obj = created.get(parent_sid) if parent_sid else None
            sibling_key = parent_sid or '__root__'
            sibling_order[sibling_key] = sibling_order.get(sibling_key, 0) + 1
            obj.parent = parent_obj
            obj.sort_order = sibling_order[sibling_key]
            obj.save(update_fields=['parent', 'sort_order'])


def _filter_queryset_by_scenario_ids(queryset, scenario_ids):
    """Filter queryset to rows whose business_scenario_ids (JSON array) contains at least one of scenario_ids. Used when DB does not support JSONField __contains (e.g. MySQL)."""
    if not scenario_ids:
        return queryset.none()
    ids_set = set(scenario_ids)
    pks = [
        obj.pk
        for obj in queryset.only('pk', 'business_scenario_ids')
        if obj.business_scenario_ids and ids_set.intersection(set(obj.business_scenario_ids))
    ]
    return queryset.filter(pk__in=pks) if pks else queryset.none()


class DataSourceViewSet(viewsets.ModelViewSet):
    """ViewSet for DataSource CRUD operations"""
    
    queryset = DataSource.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DataSourceListSerializer
        return DataSourceSerializer
    
    def get_queryset(self):
        """Filter queryset based on user permissions and search"""
        queryset = DataSource.objects.all()

        # Preview-only records are internal wizard state and must not appear in the catalog.
        if self.action == 'list':
            queryset = queryset.filter(is_temporary=False)
        
        # Search by name or code
        search = self.request.query_params.get('search', '')
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(code__icontains=search)
            )
        
        # Filter by storage type
        storage_type = self.request.query_params.get('storage_type', '')
        if storage_type:
            queryset = queryset.filter(storage_type=storage_type)
        
        # Filter by category
        category = self.request.query_params.get('category', '')
        if category:
            queryset = queryset.filter(category=category)

        # Filter by data structure
        data_structure = self.request.query_params.get('data_structure', '')
        if data_structure:
            queryset = queryset.filter(data_structure=data_structure)
        
        # Filter by connection status
        connection_status = self.request.query_params.get('connection_status', '')
        if connection_status:
            queryset = queryset.filter(connection_status=connection_status)
        
        # Filter by enabled status if provided
        is_enabled = self.request.query_params.get('is_enabled')
        if is_enabled is not None:
            is_enabled_bool = is_enabled.lower() in ('true', '1', 'yes')
            queryset = queryset.filter(is_enabled=is_enabled_bool)
        
        # Filter by business scenario:
        # - 二级场景 id: 精确匹配
        # - 一级场景 id: 匹配该一级下所有二级场景 id
        # PostgreSQL 支持 JSONField __contains；SQLite/MySQL 等使用 Python 过滤兜底
        business_scenario = (self.request.query_params.get('business_scenario') or '').strip()
        if business_scenario:
            parts = business_scenario.split('-')
            is_level2_id = len(parts) >= 3
            if is_level2_id:
                if connection.vendor == 'postgresql':
                    queryset = queryset.filter(business_scenario_ids__contains=[business_scenario])
                else:
                    queryset = _filter_queryset_by_scenario_ids(queryset, [business_scenario])
            else:
                l2_ids = [
                    sid
                    for sid in BusinessScenario.objects.filter(
                        level=2,
                        parent__scenario_id=business_scenario,
                    ).values_list('scenario_id', flat=True)
                ]
                if l2_ids:
                    if connection.vendor == 'postgresql':
                        q = Q()
                        for lid in l2_ids:
                            q = q | Q(business_scenario_ids__contains=[lid])
                        queryset = queryset.filter(q)
                    else:
                        queryset = _filter_queryset_by_scenario_ids(queryset, l2_ids)

        from users.role_utils import filter_created_by_queryset_for_project_admin

        queryset = filter_created_by_queryset_for_project_admin(queryset, self.request.user)
        return queryset.order_by('-created_at')

    @transaction.atomic
    def perform_destroy(self, instance):
        # Preserve upstream identifiers after the source row is removed so a
        # cleanup worker can delete the corresponding BlackHole assets later.
        BimPreviewAsset.objects.filter(data_source=instance).update(
            status=BimPreviewAsset.Status.CLEANUP_PENDING,
            updated_at=timezone.now(),
        )
        instance.delete()

    def perform_create(self, serializer):
        with transaction.atomic():
            instance = serializer.save()
            self._maybe_apply_selected_files(instance)

    def perform_update(self, serializer):
        with transaction.atomic():
            instance = serializer.save()
            self._maybe_apply_selected_files(instance)

    def _maybe_apply_selected_files(self, data_source):
        """Apply create/update publish policy.

        - Only run async task when connection_config.publish_now is true.
        - Prefer selected_data_items when non-empty.
        - Fallback to full scan when no selected items.
        """
        config = data_source.connection_config or {}
        publish_now = bool(config.get('publish_now'))
        if not publish_now:
            return

        selected = config.get('selected_data_items')
        has_selected = isinstance(selected, list) and len(selected) > 0
        if has_selected:
            data_source.enable_status = DataSource.EnableStatus.SCANNING
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])
            start_job_async_or_sync(
                apply_selected_files_async,
                data_source.id,
                queue_name='default',
                job_timeout=3600,
                redis=True,
            )
            logger.info(
                f'Queued apply_selected_files for data source {data_source.id} '
                f'({len(selected)} items), status=启用中'
            )
            return

        if data_source.storage_type == DataSource.StorageType.GOVERNANCE_PLATFORM:
            try:
                preview = preview_governance_files(config, limit=1)
            except Exception as exc:
                raise ValidationError({'error': f'暂无文件或连接失败，请检查连接配置: {str(exc)}'})
            if not (preview.get('files') or []):
                raise ValidationError({'error': '暂无文件或连接失败，请检查连接配置'})
            data_source.enable_status = DataSource.EnableStatus.SCANNING
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])
            start_job_async_or_sync(
                scan_data_source_files_async,
                data_source.id,
                queue_name='default',
                job_timeout=3600,
                redis=True,
            )
            logger.info(f'Queued governance scan for data source {data_source.id}, status=启用中')
            return

        if data_source.storage_type == DataSource.StorageType.API_INTERFACE:
            merged_config = ensure_ingest_token(config)
            data_source.connection_config = merged_config
            data_source.connection_status = DataSource.ConnectionStatus.SUCCESS
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
            data_source.save(
                update_fields=['connection_config', 'connection_status', 'enable_status', 'is_enabled']
            )
            logger.info(f'Published api_interface data source {data_source.id}, waiting for HTTP push')
            return

        data_source.enable_status = DataSource.EnableStatus.SCANNING
        data_source.is_enabled = False
        data_source.save(update_fields=['enable_status', 'is_enabled'])
        start_job_async_or_sync(
            scan_data_source_files_async,
            data_source.id,
            queue_name='default',
            job_timeout=3600 * 2,
            redis=True,
        )
        logger.info(f'Queued full scan for data source {data_source.id}, status=启用中')

    @extend_schema(
        summary='List business scenarios',
        description='Return business scenario list from database',
        responses={200: OpenApiResponse(description='Scenario list')},
    )
    @action(detail=False, methods=['get'], url_path='scenario-list')
    def scenario_list(self, request):
        """Return business scenarios from DB for data source config."""
        ensure_business_scenarios_seeded()
        scenarios = BusinessScenario.objects.select_related('parent').order_by('scenario_id')
        data = [
            {
                'id': item.scenario_id,
                'code': item.code,
                'name': item.name,
                'level': item.level,
                'parent_scenario': item.parent_scenario,
                'definition': item.definition,
                'server_business': ','.join(item.server_business or []),
                'data_composition': ','.join(item.data_composition or []),
            }
            for item in scenarios
        ]
        return Response(data, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Test data source connection',
        description='Test connection to a data source',
        request=DataSourceTestConnectionSerializer,
        responses={200: OpenApiResponse(description='Connection test result')},
    )
    @action(detail=True, methods=['post'])
    def test_connection(self, request, pk=None):
        """Test connection to the data source"""
        data_source = self.get_object()
        result = data_source.test_connection()
        
        # 连接失败时，自动停用
        if not result.get('success') and data_source.is_enabled:
            data_source.is_enabled = False
            data_source.save(update_fields=['is_enabled'])
        
        if result.get('success'):
            return Response({
                'success': True,
                'message': result.get('message', '连接成功'),
                'connection_status': data_source.connection_status,
                'is_enabled': data_source.is_enabled,
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'success': False,
                'error': result.get('error', '连接失败'),
                'connection_status': data_source.connection_status,
                'is_enabled': data_source.is_enabled,
            }, status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(
        summary='Preview governance platform files',
        description='Preview first page data from governance platform connection config',
        request={
            'type': 'object',
            'properties': {
                'api_url': {'type': 'string'},
                'start_time': {'type': 'string'},
                'last_time': {'type': 'string'},
                'size': {'type': 'integer'},
            },
        },
        responses={200: OpenApiResponse(description='Governance preview result')},
    )
    @extend_schema(
        summary='Preview API ingest payload example',
        description='Return example HTTP payload for data-only or pre-annotation ingest settings',
        request={
            'type': 'object',
            'properties': {
                'has_preannotation': {'type': 'boolean'},
                'preannotation_format': {'type': 'string'},
                'annotation_template': {'type': 'string'},
            },
        },
        responses={200: OpenApiResponse(description='Example payload')},
    )
    @action(detail=False, methods=['post'], url_path='api-interface-example')
    def api_interface_example(self, request):
        has_pre = bool(request.data.get('has_preannotation'))
        fmt = str(request.data.get('preannotation_format') or 'native_json').strip()
        template = str(request.data.get('annotation_template') or 'object_detection').strip()
        if has_pre:
            if fmt not in PREANNOTATION_FORMATS:
                return Response(
                    {'success': False, 'error': f'不支持的预标注格式: {fmt}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if fmt == 'native_json' and template not in ANNOTATION_TEMPLATES:
                return Response(
                    {'success': False, 'error': f'不支持的标注模板类型: {template}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return Response(
            {
                'success': True,
                'has_preannotation': has_pre,
                'preannotation_format': fmt if has_pre else None,
                'annotation_template': template if has_pre else None,
                'example_body': build_example_payload(
                    fmt,
                    has_preannotation=has_pre,
                    annotation_template=template,
                ),
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        summary='Build push URL for API interface data source',
        responses={200: OpenApiResponse(description='Push endpoint info')},
    )
    @action(detail=True, methods=['get'], url_path='push-info')
    def push_info(self, request, pk=None):
        data_source = self.get_object()
        if data_source.storage_type != DataSource.StorageType.API_INTERFACE:
            return Response(
                {'error': '仅数据接口接入类型支持推送信息查询'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        config = ensure_ingest_token(data_source.connection_config or {})
        if config != (data_source.connection_config or {}):
            data_source.connection_config = config
            data_source.save(update_fields=['connection_config'])
        token = config.get('ingest_token')
        has_pre = _coerce_has_preannotation(config)
        fmt = config.get('preannotation_format') or 'native_json'
        template = config.get('annotation_template') or 'object_detection'
        ingest_url = build_ingest_url(request, token)
        return Response(
            {
                'method': 'POST',
                'url': ingest_url,
                'headers': {
                    'Content-Type': 'application/json',
                },
                'example_body': build_example_payload(
                    fmt,
                    has_preannotation=has_pre,
                    annotation_template=template,
                ),
                'has_preannotation': has_pre,
                'preannotation_format': fmt if has_pre else None,
                'annotation_template': template if has_pre else None,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['post'], url_path='governance-preview')
    def governance_preview(self, request):
        config = {
            'api_url': request.data.get('api_url'),
            'start_time': request.data.get('start_time'),
            'last_time': request.data.get('last_time'),
            'size': request.data.get('size'),
        }
        try:
            result = preview_governance_files(config, limit=10)
            return Response(
                {
                    'success': True,
                    'files': result.get('files', []),
                    'total': result.get('total', 0),
                    'normalized_config': result.get('config', {}),
                },
                status=status.HTTP_200_OK,
            )
        except Exception as e:
            return Response(
                {'success': False, 'error': f'数据治理平台预览失败: {str(e)}', 'files': []},
                status=status.HTTP_400_BAD_REQUEST,
            )
    
    @extend_schema(
        summary='Enable data source',
        description='Enable a data source (only if connection test passed). This will start an async scan of files.',
        responses={200: OpenApiResponse(description='Enable result')},
    )
    @action(detail=True, methods=['post'])
    def enable(self, request, pk=None):
        """Enable data source - only allowed if connection test passed
        
        When enabling a data source:
        1. Check permissions and connection status
        2. Set status to SCANNING
        3. Start async task to scan all files from storage (recursively)
        4. Async task will store file information in DataSourceFile table
        5. Async task will update data_count and set status to ENABLED when complete
        
        The scan process is asynchronous. Users should refresh to check status.
        """
        data_source = self.get_object()
        force_restart = str(
            request.data.get('force_restart', request.query_params.get('force_restart', '0'))
        ).lower() in ('1', 'true', 'yes')
        
        # 检查权限：创建者或管理员可以启用/停用
        is_creator = data_source.created_by == request.user
        is_admin = _check_admin_permission(request.user)
        
        if not is_creator and not is_admin:
            return Response(
                {'error': '只有创建者可以启用或停用数据源'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # 检查连接状态：只有连接测试通过才能启用
        if data_source.connection_status != DataSource.ConnectionStatus.SUCCESS:
            return Response(
                {'error': '只有连接测试通过后才能启用数据源'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 检查是否已经在扫描中：默认拦截，force_restart=true 时允许重新触发
        if data_source.enable_status == DataSource.EnableStatus.SCANNING and not force_restart:
            return Response(
                {'error': '数据源正在扫描中，请勿重复启用'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 检查存储类型和数据类型是否支持
        # 支持文件类的数据源（local、minio、sftp、ftp、client）以及治理平台
        storage_type = data_source.storage_type
        
        # 检查存储类型是否支持
        if storage_type not in ['local', 'minio', 'sftp', 'ftp', 'client', 'governance_platform', 'api_interface']:
            return Response(
                {
                    'error': (
                        f'不支持的存储类型: {data_source.get_storage_type_display()}。'
                        '目前仅支持本地存储、MinIO、SFTP、FTP、客户端上传、数据治理平台与数据接口接入'
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if storage_type == 'api_interface':
            merged_config = ensure_ingest_token(data_source.connection_config or {})
            data_source.connection_config = merged_config
            data_source.connection_status = DataSource.ConnectionStatus.SUCCESS
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
            data_source.save(
                update_fields=['connection_config', 'connection_status', 'enable_status', 'is_enabled']
            )
            return Response(
                {
                    'success': True,
                    'message': '数据接口已启用，请通过 HTTP POST 推送数据',
                    'enable_status': DataSource.EnableStatus.ENABLED,
                    'is_enabled': True,
                    'ingest_url': build_ingest_url(request, merged_config.get('ingest_token')),
                },
                status=status.HTTP_200_OK,
            )
        
        try:
            # 设置状态为扫描中（force_restart 情况下也会重置扫描流程）
            data_source.enable_status = DataSource.EnableStatus.SCANNING
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])

            config = data_source.connection_config or {}
            selected_items = config.get('selected_data_items')
            has_selected_items = isinstance(selected_items, list) and len(selected_items) > 0

            # 若存在已选文件配置，优先按已选文件重建，避免重启时被全量扫描覆盖。
            if has_selected_items:
                logger.info(
                    f'启动已选文件应用任务: {data_source.name} (ID: {data_source.id}), '
                    f'selected_items={len(selected_items)}'
                )
                start_job_async_or_sync(
                    apply_selected_files_async,
                    data_source.id,
                    queue_name='default',
                    job_timeout=3600,
                    redis=True
                )
                message = '数据源重启中，正在按已选文件重新处理...' if force_restart else '数据源启用中，正在按已选文件重新处理...'
            else:
                # 启动异步扫描任务
                logger.info(f'启动异步扫描任务: {data_source.name} (ID: {data_source.id})')
                start_job_async_or_sync(
                    scan_data_source_files_async,
                    data_source.id,
                    queue_name='default',
                    job_timeout=3600 * 2,  # 2 hours timeout for large scans
                    redis=True
                )
                message = '数据源重启中，正在扫描文件...' if force_restart else '数据源启用中，正在扫描文件...'

            return Response({
                'success': True,
                'message': message,
                'enable_status': DataSource.EnableStatus.SCANNING,
                'is_enabled': False,
            }, status=status.HTTP_200_OK)
            
        except Exception as e:
            logger.error(f'启用数据源失败: {e}', exc_info=True)
            # 如果启动失败，恢复状态
            try:
                data_source.enable_status = DataSource.EnableStatus.DISABLED
                data_source.is_enabled = False
                data_source.save(update_fields=['enable_status', 'is_enabled'])
            except Exception:
                pass
            
            return Response(
                {
                    'success': False,
                    'error': f'启用数据源失败: {str(e)}',
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        summary='Disable data source',
        description='Disable a data source. If scanning, this will stop the scan.',
        responses={200: OpenApiResponse(description='Disable result')},
    )
    @action(detail=True, methods=['post'])
    def disable(self, request, pk=None):
        """Disable data source
        
        If the data source is currently scanning, this will stop the scan
        and set status to DISABLED. Data source files are not deleted.
        """
        data_source = self.get_object()
        
        # 检查权限：创建者或管理员可以启用/停用
        is_creator = data_source.created_by == request.user
        is_admin = _check_admin_permission(request.user)
        
        if not is_creator and not is_admin:
            return Response(
                {'error': '只有创建者可以启用或停用数据源'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        # 如果正在扫描中，停止扫描并设置为已停用
        was_scanning = data_source.enable_status == DataSource.EnableStatus.SCANNING
        
        data_source.enable_status = DataSource.EnableStatus.DISABLED
        data_source.is_enabled = False
        data_source.save(update_fields=['enable_status', 'is_enabled'])
        
        message = '数据源已停用'
        if was_scanning:
            message = '数据源已停用，扫描已终止'
            logger.info(f'数据源 {data_source.id} 扫描被用户终止')
        
        return Response({
            'success': True,
            'message': message,
            'enable_status': DataSource.EnableStatus.DISABLED,
            'is_enabled': False,
        }, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Preview files from data source',
        description='Preview files available in the data source. '
                    'GET: query params only. '
                    'POST: supports connection_config body field to override stored config for this preview only (no DB write). '
                    'Use recursive=1 for local storage to list files in all subdirectories.',
        parameters=[
            OpenApiParameter(name='limit', type=int, description='Maximum number of files to return', required=False),
            OpenApiParameter(name='recursive', type=int, description='If 1, list files recursively (local storage only)', required=False),
            OpenApiParameter(name='file_filter', type=str, description='Override file filter for current preview only', required=False),
            OpenApiParameter(name='path', type=str, description='Current relative directory path for minio/local browse', required=False),
        ],
        responses={200: DataSourceFileSerializer(many=True)},
    )
    @action(detail=True, methods=['get', 'post'])
    def preview_files(self, request, pk=None):
        """Preview files from the data source.

        GET  - all parameters via query string.
        POST - parameters may come from request body; additionally accepts
               ``connection_config`` dict to override stored config for this
               preview only (no DB write). Useful when step-3 edits are not yet
               saved but step-4 preview must reflect the latest form values.
        """
        data_source = self.get_object()

        if request.method == 'POST':
            params = request.data
        else:
            params = request.query_params

        limit = int(params.get('limit', 100))
        recursive = str(params.get('recursive', '0')).lower() in ('1', 'true', 'yes')
        preview_file_filter = params.get('file_filter') or None
        current_path = params.get('path') or None

        # Build a one-off connection config override (POST only).
        preview_connection_config = None
        if request.method == 'POST':
            raw_config = params.get('connection_config')
            if isinstance(raw_config, dict) and raw_config:
                from .models import _decrypt_field_chain, _is_fernet_encrypted
                preview_connection_config = dict(raw_config)
                # Decrypt any sensitive fields that arrived encrypted (e.g. the user
                # hadn't changed them so the frontend sent back the Fernet ciphertext).
                for field in data_source._get_sensitive_fields():
                    value = preview_connection_config.get(field)
                    if value and isinstance(value, str) and _is_fernet_encrypted(value):
                        preview_connection_config[field] = _decrypt_field_chain(value)

        result = list_storage_files(
            data_source,
            limit=limit,
            recursive=recursive,
            preview_file_filter=preview_file_filter,
            current_path=current_path,
            preview_connection_config=preview_connection_config,
        )
        
        if result.get('success'):
            files = result.get('files', [])
            directories = result.get('directories', [])
            serializer = DataSourceFileSerializer(files, many=True)
            dir_serializer = DataSourceFileSerializer(directories, many=True)
            return Response({
                'success': True,
                'files': serializer.data,
                'directories': dir_serializer.data,
                'total': result.get('total', len(files)),
            }, status=status.HTTP_200_OK)
        else:
            return Response({
                'success': False,
                'error': result.get('error', '获取文件列表失败'),
                'files': [],
                'directories': [],
            }, status=status.HTTP_400_BAD_REQUEST)
    
    @extend_schema(
        summary='List files from data source files table',
        description='List files from data_source_files table for dataset creation preview. Only shows file names.',
        parameters=[
            OpenApiParameter(name='limit', type=int, description='Maximum number of files to return', required=False),
            OpenApiParameter(name='offset', type=int, description='Offset for pagination', required=False),
        ],
        responses={200: OpenApiResponse(description='File list from data_source_files table')},
    )
    @action(detail=True, methods=['get'])
    def list_files(self, request, pk=None):
        """List files from data_source_files table for dataset creation preview
        
        This endpoint is used when creating a dataset to preview files from a data source.
        It reads from the data_source_files table (scanned files) and only shows file names.
        """
        from .models import DataSourceFile
        from pathlib import Path
        
        data_source = self.get_object()
        limit = int(request.query_params.get('limit', 100))
        offset = int(request.query_params.get('offset', 0))
        
        # Check if data source has file records
        has_file_records = DataSourceFile.objects.filter(data_source=data_source).exists()
        
        if not has_file_records:
            return Response({
                'success': True,
                'files': [],
                'total': 0,
                'message': '数据源尚未扫描文件，请先启用数据源进行文件扫描'
            }, status=status.HTTP_200_OK)
        
        # Get files from data_source_files table
        file_records = DataSourceFile.objects.filter(data_source=data_source).order_by('relative_path')[offset:offset + limit]
        total_count = DataSourceFile.objects.filter(data_source=data_source).count()
        
        files = []
        for file_record in file_records:
            # Extract file name from relative_path
            # Handle both formatted path (local-storage://...) and original path
            relative_path = file_record.relative_path
            if relative_path.startswith('local-storage://'):
                # Remove local-storage:// prefix to get the actual path
                # Path format could be:
                # - local-storage://datasets/project_a/subdir/file.jpg (local storage)
                # - local-storage://data-sources/9/file.csv (client upload)
                path_without_prefix = relative_path.replace('local-storage://', '', 1)
                # Extract file name from the path
                file_name = Path(path_without_prefix).name
            else:
                # Original path format, extract file name
                file_name = Path(relative_path).name
            
            files.append({
                'name': file_name,
                'file_type': file_record.file_type,
                'relative_path': relative_path,  # Keep full formatted path for selection
                'type': 'file',
            })
        
        return Response({
            'success': True,
            'files': files,
            'total': total_count,
            'limit': limit,
            'offset': offset,
        }, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Batch test connections',
        description='Test connections for multiple data sources',
        request={'type': 'object', 'properties': {'ids': {'type': 'array', 'items': {'type': 'integer'}}}},
        responses={200: OpenApiResponse(description='Batch test results')},
    )
    @action(detail=False, methods=['post'])
    def batch_test_connection(self, request):
        """Batch test connections for multiple data sources"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': '请提供数据源ID列表'}, status=status.HTTP_400_BAD_REQUEST)
        
        results = []
        for data_source_id in ids:
            try:
                data_source = DataSource.objects.get(id=data_source_id)
                result = data_source.test_connection()
                results.append({
                    'id': data_source_id,
                    'name': data_source.name,
                    'success': result.get('success', False),
                    'message': result.get('message', ''),
                    'error': result.get('error', ''),
                })
            except DataSource.DoesNotExist:
                results.append({
                    'id': data_source_id,
                    'success': False,
                    'error': '数据源不存在',
                })
        
        return Response({'results': results}, status=status.HTTP_200_OK)
    
    @extend_schema(
        summary='Batch delete data sources',
        description='Delete multiple data sources',
        request={'type': 'object', 'properties': {'ids': {'type': 'array', 'items': {'type': 'integer'}}}},
        responses={200: OpenApiResponse(description='Delete results')},
    )
    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch delete data sources"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': '请提供数据源ID列表'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            sources = DataSource.objects.filter(id__in=ids)
            BimPreviewAsset.objects.filter(data_source__in=sources).update(
                status=BimPreviewAsset.Status.CLEANUP_PENDING,
                updated_at=timezone.now(),
            )
            deleted_count = sources.delete()[0]
        return Response({
            'success': True,
            'deleted_count': deleted_count,
            'message': f'成功删除 {deleted_count} 个数据源',
        }, status=status.HTTP_200_OK)


class BusinessScenarioViewSet(viewsets.ModelViewSet):
    """ViewSet for business scenario tree management."""

    queryset = BusinessScenario.objects.select_related('parent').all()
    serializer_class = BusinessScenarioSerializer
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_change,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not _check_admin_permission(request.user):
            self.permission_denied(request, message='仅管理员可访问业务场景管理')

    def get_queryset(self):
        ensure_business_scenarios_seeded()
        queryset = BusinessScenario.objects.select_related('parent').all().order_by('scenario_id')
        search = (self.request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(Q(name__icontains=search) | Q(scenario_id__icontains=search) | Q(code__icontains=search))
        return queryset

    def _ensure_lock_owned(self, user):
        lock = _get_edit_lock()
        if not lock:
            return Response(
                {
                    'error': '业务场景当前未进入编辑模式，请先获取编辑锁',
                    'lock': _serialize_lock(lock, user),
                },
                status=423,
            )
        if lock.get('user_id') != user.id:
            return Response(
                {
                    'error': '当前有其他用户正在编辑业务场景，请稍后再试',
                    'lock': _serialize_lock(lock, user),
                },
                status=423,
            )
        return None

    def create(self, request, *args, **kwargs):
        lock_error = self._ensure_lock_owned(request.user)
        if lock_error:
            return lock_error
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        lock_error = self._ensure_lock_owned(request.user)
        if lock_error:
            return lock_error
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        lock_error = self._ensure_lock_owned(request.user)
        if lock_error:
            return lock_error
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        lock_error = self._ensure_lock_owned(request.user)
        if lock_error:
            return lock_error
        instance = self.get_object()
        if instance.children.exists():
            return Response(
                {
                    'error': '当前场景存在子场景，是否全部删除',
                    'has_children': True,
                    'children_count': instance.children.count(),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'error': '当前场景被其他数据引用，无法删除'}, status=status.HTTP_400_BAD_REQUEST)

    def _collect_descendant_ids(self, root_id):
        parent_to_children = {}
        for row in BusinessScenario.objects.values('id', 'parent_id'):
            parent_id = row.get('parent_id')
            if not parent_id:
                continue
            parent_to_children.setdefault(parent_id, []).append(row['id'])

        descendants = []
        queue = list(parent_to_children.get(root_id, []))
        while queue:
            current_id = queue.pop(0)
            descendants.append(current_id)
            queue.extend(parent_to_children.get(current_id, []))
        return descendants

    @extend_schema(
        summary='Cascade delete business scenario',
        responses={200: OpenApiResponse(description='Cascade delete success'), 400: OpenApiResponse(description='Cascade delete failed')},
    )
    @action(detail=True, methods=['post'], url_path='cascade-delete')
    def cascade_delete(self, request, pk=None):
        lock_error = self._ensure_lock_owned(request.user)
        if lock_error:
            return lock_error

        instance = self.get_object()
        descendant_ids = self._collect_descendant_ids(instance.id)
        delete_ids = [instance.id, *descendant_ids]
        to_delete = list(
            BusinessScenario.objects.filter(id__in=delete_ids).order_by('-level', '-sort_order', '-id')
        )

        try:
            with transaction.atomic():
                for item in to_delete:
                    item.delete()
        except ProtectedError:
            return Response({'error': '当前场景或其子场景被其他数据引用，无法删除'}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                'success': True,
                'deleted_count': len(to_delete),
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        summary='Get business scenario lock status',
        responses={200: OpenApiResponse(description='Lock status')},
    )
    @action(detail=False, methods=['get'], url_path='lock-status')
    def lock_status(self, request):
        lock = _get_edit_lock()
        return Response(_serialize_lock(lock, request.user), status=status.HTTP_200_OK)

    @extend_schema(
        summary='Acquire business scenario edit lock',
        responses={200: OpenApiResponse(description='Lock acquired'), 423: OpenApiResponse(description='Locked by another user')},
    )
    @action(detail=False, methods=['post'], url_path='acquire-lock')
    def acquire_lock(self, request):
        success, lock = _acquire_edit_lock(request.user)
        if success:
            return Response({'success': True, 'lock': _serialize_lock(lock, request.user)}, status=status.HTTP_200_OK)
        return Response(
            {
                'success': False,
                'error': '当前有其他用户正在编辑业务场景，请稍后再试',
                'lock': _serialize_lock(lock, request.user),
            },
            status=423,
        )

    @extend_schema(
        summary='Heartbeat business scenario edit lock',
        responses={200: OpenApiResponse(description='Heartbeat success'), 423: OpenApiResponse(description='No lock ownership')},
    )
    @action(detail=False, methods=['post'], url_path='heartbeat-lock')
    def heartbeat_lock(self, request):
        success, lock = _heartbeat_edit_lock(request.user)
        if success:
            return Response({'success': True, 'lock': _serialize_lock(lock, request.user)}, status=status.HTTP_200_OK)
        return Response(
            {
                'success': False,
                'error': '编辑锁已失效或由其他用户持有，请重新获取',
                'lock': _serialize_lock(lock, request.user),
            },
            status=423,
        )

    @extend_schema(
        summary='Release business scenario edit lock',
        responses={200: OpenApiResponse(description='Release result')},
    )
    @action(detail=False, methods=['post'], url_path='release-lock')
    def release_lock(self, request):
        released = _release_edit_lock(request.user)
        return Response({'success': released}, status=status.HTTP_200_OK)


class LocalStorageBrowserAPI(APIView):
    """API for browsing local storage directories and files"""
    
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    
    def _get_absolute_path(self, relative_path=''):
        """Get absolute path from relative path, ensuring it's under DATA_ROOT_DIR
        
        Note: This method is kept for backward compatibility.
        New code should use local_storage_access.resolve_local_storage_path() instead.
        """
        from .local_storage_access import format_local_storage_path, resolve_local_storage_path
        
        # Format path to local-storage:// format and resolve using unified interface
        if relative_path:
            formatted_path = format_local_storage_path(relative_path)
            return resolve_local_storage_path(formatted_path)
        else:
            from .local_storage_access import get_data_root_dir
            return get_data_root_dir()
    
    @extend_schema(
        summary='Browse local storage directory',
        description='Browse directories and files in local storage. Use recursive=1 to list all files under path (flat list).',
        parameters=[
            OpenApiParameter(name='path', type=str, description='Relative path from data root', required=False),
            OpenApiParameter(name='file_filter', type=str, description='File filter pattern (wildcard or regex)', required=False),
            OpenApiParameter(name='recursive', type=int, description='If 1, return all files recursively (flat list, no directories)', required=False),
            OpenApiParameter(name='limit', type=int, description='Max files when recursive=1', required=False),
        ],
        responses={200: OpenApiResponse(description='Directory and file list')},
    )
    def get(self, request, relative_path=None):
        """Browse directory and file list"""
        relative_path = request.query_params.get('path', '')
        file_filter = request.query_params.get('file_filter', '')
        recursive = request.query_params.get('recursive', '0') in ('1', 'true', 'yes')
        limit = int(request.query_params.get('limit', 5000))

        try:
            abs_path = self._get_absolute_path(relative_path)

            if not abs_path.exists():
                return Response({
                    'success': False,
                    'error': '路径不存在',
                }, status=status.HTTP_404_NOT_FOUND)

            if not abs_path.is_dir():
                return Response({
                    'success': False,
                    'error': '路径不是目录',
                }, status=status.HTTP_400_BAD_REQUEST)

            # Setup file filter pattern
            from .utils import parse_file_filter_to_regex
            pattern = parse_file_filter_to_regex(file_filter)

            if recursive:
                # Recursively list all files (flat), for step 5 file selection without data source ID
                files = []
                try:
                    for item in sorted(abs_path.rglob('*')):
                        if len(files) >= limit:
                            break
                        try:
                            if not item.is_file():
                                continue
                            if pattern and not pattern.match(item.name):
                                continue
                            stat = item.stat()
                            try:
                                rel_to_base = str(item.relative_to(abs_path))
                            except ValueError:
                                rel_to_base = item.name
                            item_relative_path = str(Path(relative_path) / rel_to_base) if relative_path else rel_to_base
                            files.append({
                                'name': item.name,
                                'type': 'file',
                                'size': stat.st_size,
                                'last_modified': stat.st_mtime,
                                'relative_path': item_relative_path,
                            })
                        except (OSError, PermissionError):
                            continue
                except PermissionError:
                    return Response({
                        'success': False,
                        'error': '没有权限访问该目录',
                    }, status=status.HTTP_403_FORBIDDEN)
                return Response({
                    'success': True,
                    'path': relative_path,
                    'files': files,
                    'total': len(files),
                }, status=status.HTTP_200_OK)

            # Non-recursive: list one level (directories + files)
            directories = []
            files = []

            try:
                for item in sorted(abs_path.iterdir()):
                    try:
                        # Apply file filter for files only
                        if item.is_file() and pattern and not pattern.match(item.name):
                            continue

                        stat = item.stat()
                        # Build relative path for file access
                        item_relative_path = str(Path(relative_path) / item.name) if relative_path else item.name
                        item_info = {
                            'name': item.name,
                            'type': 'directory' if item.is_dir() else 'file',
                            'size': stat.st_size if item.is_file() else 0,
                            'last_modified': stat.st_mtime,
                            'relative_path': item_relative_path,  # Add relative_path for file preview
                        }
                        if item.is_dir():
                            directories.append(item_info)
                        else:
                            files.append(item_info)
                    except (OSError, PermissionError):
                        # Skip items we can't access
                        continue
            except PermissionError:
                return Response({
                    'success': False,
                    'error': '没有权限访问该目录',
                }, status=status.HTTP_403_FORBIDDEN)

            return Response({
                'success': True,
                'path': relative_path,
                'directories': directories,
                'files': files,
            }, status=status.HTTP_200_OK)
        except ValidationError as e:
            return Response({
                'success': False,
                'error': str(e),
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f'Failed to browse directory: {e}', exc_info=True)
            return Response({
                'success': False,
                'error': f'浏览目录失败: {str(e)}',
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class DataSourceFilePreviewAPI(APIView):
    """API for previewing and downloading files from data sources (local storage and client upload)
    
    This API provides file access service for:
    - Local storage files
    - Client-uploaded files
    - Image preview for annotation tasks
    - File download
    - Proper caching headers for performance
    """
    
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    
    def _get_file_path_from_local_storage(self, local_storage_path: str) -> Path:
        """Get absolute path from local-storage:// path using unified interface
        
        This is the unified method for accessing local files.
        All local file access should go through this method.
        
        Args:
            local_storage_path: Path in local-storage:// format
            
        Returns:
            Path: Absolute path to the file
            
        Raises:
            ValidationError: If path is invalid or outside DATA_ROOT_DIR
        """
        from .local_storage_access import resolve_local_storage_path, format_local_storage_path
        
        # If path is not in local-storage:// format, format it
        if not local_storage_path.startswith('local-storage://'):
            local_storage_path = format_local_storage_path(local_storage_path)
        
        # Resolve to absolute path using unified interface
        return resolve_local_storage_path(local_storage_path)
    
    def _get_client_file_path(self, file_path):
        """Get absolute path for client-uploaded file (backward compatibility)
        
        Note: This method is kept for backward compatibility.
        New code should use _get_file_path_from_local_storage() instead.
        """
        # If path is already in local-storage:// format, use unified interface
        if file_path.startswith('local-storage://'):
            return self._get_file_path_from_local_storage(file_path)
        
        # Otherwise, format it and use unified interface
        from .local_storage_access import format_local_storage_path, resolve_local_storage_path
        formatted_path = format_local_storage_path(file_path)
        return resolve_local_storage_path(formatted_path)
    
    def _get_local_storage_file_path(self, relative_path):
        """Get absolute path for local storage file (backward compatibility)
        
        Note: This method is kept for backward compatibility.
        New code should use _get_file_path_from_local_storage() instead.
        """
        # If path is already in local-storage:// format, use unified interface
        if relative_path.startswith('local-storage://'):
            return self._get_file_path_from_local_storage(relative_path)
        
        # Otherwise, format it and use unified interface
        from .local_storage_access import format_local_storage_path, resolve_local_storage_path
        formatted_path = format_local_storage_path(relative_path)
        return resolve_local_storage_path(formatted_path)

    def _proxy_http_url(self, request, url: str, download: bool = False):
        """Proxy an external HTTP(S) URL and stream the response back.

        This handles cases where the file path stored in the data source is a
        full HTTP URL rather than a local relative path.
        """
        import requests as http_requests
        from urllib.parse import urlparse

        parsed = urlparse(url)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc:
            return Response(
                {'success': False, 'error': f'无效的外部URL: {url}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            upstream = http_requests.get(url, timeout=30, stream=True)
            upstream.raise_for_status()
        except http_requests.RequestException as exc:
            logger.warning('Failed to proxy HTTP URL %s: %s', url, exc)
            return Response(
                {'success': False, 'error': f'获取外部文件失败: {exc}'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        content_type = upstream.headers.get('Content-Type', 'application/octet-stream')
        content = upstream.content

        filename = Path(parsed.path).name or 'file'
        response = HttpResponse(content, content_type=content_type)
        if download:
            response['Content-Disposition'] = f'attachment; filename="{filename}"'
        else:
            response['Content-Disposition'] = f'inline; filename="{filename}"'
        response['Content-Length'] = len(content)
        response['Access-Control-Allow-Origin'] = '*'
        return response

    @extend_schema(
        summary='Preview or download file from data source',
        description='Preview or download a file from data source (local storage or client upload)',
        parameters=[
            OpenApiParameter(
                name='data_source_id',
                type=int,
                location='query',
                description='Data source ID',
                required=False
            ),
            OpenApiParameter(
                name='path',
                type=str,
                location='query',
                description='File path (relative path for local storage, or upload path for client)',
                required=True
            ),
            OpenApiParameter(
                name='storage_type',
                type=str,
                location='query',
                description='Storage type: local, client, minio, sftp or ftp',
                required=False
            ),
            OpenApiParameter(
                name='download',
                type=bool,
                location='query',
                description='Download file instead of preview',
                required=False
            ),
            OpenApiParameter(
                name='image_mode',
                type=str,
                location='query',
                description='Image mode: original, preview, minimal. Only applies to large image previews.',
                required=False
            ),
            OpenApiParameter(
                name='image_dimensions',
                type=bool,
                location='query',
                description='When true, return JSON {width, height} for original image pixels instead of file body.',
                required=False
            ),
        ],
        responses={
            200: OpenApiResponse(description='File content'),
            404: OpenApiResponse(description='File not found'),
        },
    )
    def get(self, request, relative_path=None):
        """Preview or download file from data source
        
        This endpoint provides unified access to local files through local-storage:// format.
        All local file access (both 'local' and 'client' storage types) use the same unified interface.
        
        The 'path' parameter can be:
        - local-storage:// format: local-storage://data-sources/9/file.csv
        - Relative path: data-sources/9/file.csv or pipe.v10i.coco/file.jpg
        """
        file_path = request.query_params.get('path', '') or str(relative_path or '')
        storage_type = request.query_params.get('storage_type', 'local')
        download = request.query_params.get('download', 'false').lower() == 'true'
        image_mode = normalize_image_mode(request.query_params.get('image_mode'))
        image_dimensions = request.query_params.get('image_dimensions', '').lower() in ('1', 'true', 'yes')
        data_source_id = request.query_params.get('data_source_id')
        
        # Validate path parameter
        if not file_path:
            logger.warning(
                f'File preview request missing path parameter. '
                f'Request: {request.path}, Query params: {dict(request.query_params)}'
            )
            return Response({
                'success': False,
                'error': '缺少文件路径参数 (path)',
            }, status=status.HTTP_400_BAD_REQUEST)

        # Defensive: strip malformed local-storage://http(s):// prefix
        _stripped = file_path
        if _stripped.startswith('local-storage://'):
            _stripped = _stripped[len('local-storage://'):]
        if _stripped.startswith(('http://', 'https://')):
            return self._proxy_http_url(request, _stripped, download)
        
        try:
            if storage_type == 'minio':
                if not data_source_id:
                    return Response(
                        {'success': False, 'error': 'MinIO预览需要 data_source_id'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                data_source = DataSource.objects.filter(id=data_source_id).first()
                if not data_source:
                    raise Http404('数据源不存在')
                if data_source.storage_type != DataSource.StorageType.MINIO:
                    return Response(
                        {'success': False, 'error': 'data_source_id 对应的数据源不是 MinIO 类型'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                object_path = extract_minio_object_path(file_path, data_source_id=data_source.id)
                if not object_path:
                    return Response(
                        {'success': False, 'error': 'MinIO对象路径不能为空'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                config = data_source.get_decrypted_config() or {}
                bucket_name = str(config.get('bucket_name', '')).strip()
                if not bucket_name:
                    return Response(
                        {'success': False, 'error': 'MinIO bucket_name 未配置'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                root_prefix = str(config.get('prefix', '')).strip().strip('/')
                object_name = '/'.join([p for p in [root_prefix, object_path] if p]).strip('/')
                client = _create_minio_client(config)

                stat_result = client.stat_object(bucket_name, object_name)
                file_size = int(getattr(stat_result, 'size', 0) or 0)
                last_modified = getattr(stat_result, 'last_modified', None)
                mtime_ns = int(last_modified.timestamp() * 1_000_000_000) if last_modified else 0
                etag = f'W/"{mtime_ns:x}-{file_size:x}"'
                if self._check_if_none_match(request, etag):
                    response = HttpResponseNotModified()
                    response['ETag'] = etag
                    return response

                content_type = self._get_content_type(Path(object_path))
                obj = client.get_object(bucket_name, object_name)
                try:
                    content = obj.read()
                finally:
                    obj.close()
                    obj.release_conn()

                filename = Path(object_path).name or 'file'
                if download:
                    response = HttpResponse(content, content_type=content_type)
                    response['Content-Disposition'] = f'attachment; filename="{filename}"'
                else:
                    if content_type.startswith('text/') or 'json' in content_type or 'xml' in content_type:
                        try:
                            response = HttpResponse(content.decode('utf-8'), content_type=content_type)
                        except UnicodeDecodeError:
                            response = HttpResponse(content, content_type=content_type)
                    else:
                        response = HttpResponse(content, content_type=content_type)
                        response['Content-Disposition'] = f'inline; filename="{filename}"'
            elif storage_type == 'sftp':
                if not data_source_id:
                    return Response(
                        {'success': False, 'error': 'SFTP预览需要 data_source_id'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                data_source = DataSource.objects.filter(id=data_source_id).first()
                if not data_source:
                    raise Http404('数据源不存在')
                if data_source.storage_type != DataSource.StorageType.SFTP:
                    return Response(
                        {'success': False, 'error': 'data_source_id 对应的数据源不是 SFTP 类型'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                rel_path = extract_sftp_file_path(file_path, data_source_id=data_source.id)
                if not rel_path:
                    return Response(
                        {'success': False, 'error': 'SFTP文件路径不能为空'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                config = data_source.get_decrypted_config() or {}
                root_path = str(config.get('remote_path', '/') or '/').strip().rstrip('/')
                full_remote_path = f'{root_path}/{rel_path}'

                try:
                    import paramiko  # noqa
                    ssh, sftp = _create_sftp_connection(config)
                    try:
                        stat_result = sftp.stat(full_remote_path)
                        file_size = int(stat_result.st_size or 0)
                        mtime = float(stat_result.st_mtime or 0)
                        etag = f'W/"{int(mtime * 1_000_000_000):x}-{file_size:x}"'
                        if self._check_if_none_match(request, etag):
                            response = HttpResponseNotModified()
                            response['ETag'] = etag
                            return response

                        content_type = self._get_content_type(Path(rel_path))
                        filename = Path(rel_path).name or 'file'
                        with sftp.open(full_remote_path, 'rb') as remote_file:
                            content = remote_file.read()
                    finally:
                        try:
                            sftp.close()
                        except Exception:
                            pass
                        try:
                            ssh.close()
                        except Exception:
                            pass
                except ImportError:
                    return Response({'success': False, 'error': 'paramiko库未安装'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

                if download:
                    response = HttpResponse(content, content_type=content_type)
                    response['Content-Disposition'] = f'attachment; filename="{filename}"'
                else:
                    if content_type.startswith('text/') or 'json' in content_type or 'xml' in content_type:
                        try:
                            response = HttpResponse(content.decode('utf-8'), content_type=content_type)
                        except UnicodeDecodeError:
                            response = HttpResponse(content, content_type=content_type)
                    else:
                        response = HttpResponse(content, content_type=content_type)
                        response['Content-Disposition'] = f'inline; filename="{filename}"'
            elif storage_type == 'ftp':
                if not data_source_id:
                    return Response(
                        {'success': False, 'error': 'FTP预览需要 data_source_id'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                data_source = DataSource.objects.filter(id=data_source_id).first()
                if not data_source:
                    raise Http404('数据源不存在')
                if data_source.storage_type != DataSource.StorageType.FTP:
                    return Response(
                        {'success': False, 'error': 'data_source_id 对应的数据源不是 FTP 类型'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                rel_path = extract_ftp_file_path(file_path, data_source_id=data_source.id)
                if not rel_path:
                    return Response(
                        {'success': False, 'error': 'FTP文件路径不能为空'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                config = data_source.get_decrypted_config() or {}
                root_path = str(config.get('remote_path', '/') or '/').strip().rstrip('/')
                full_remote_path = f'{root_path}/{rel_path}'
                host = str(config.get('host', '')).strip()
                port = int(config.get('port', 21) or 21)
                username = str(config.get('username', '') or '')
                password = str(config.get('password', '') or '')

                try:
                    import ftplib
                    import io
                    ftp = ftplib.FTP()
                    ftp.connect(host, port, timeout=30)
                    ftp.login(username, password)
                    try:
                        buf = io.BytesIO()
                        ftp.retrbinary(f'RETR {full_remote_path}', buf.write)
                        content = buf.getvalue()
                        file_size = len(content)
                        etag = f'W/"{file_size:x}"'
                        if self._check_if_none_match(request, etag):
                            response = HttpResponseNotModified()
                            response['ETag'] = etag
                            return response
                    finally:
                        try:
                            ftp.quit()
                        except Exception:
                            ftp.close()
                except ImportError:
                    return Response({'success': False, 'error': 'ftplib库不可用'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

                content_type = self._get_content_type(Path(rel_path))
                filename = Path(rel_path).name or 'file'
                if download:
                    response = HttpResponse(content, content_type=content_type)
                    response['Content-Disposition'] = f'attachment; filename="{filename}"'
                else:
                    if content_type.startswith('text/') or 'json' in content_type or 'xml' in content_type:
                        try:
                            response = HttpResponse(content.decode('utf-8'), content_type=content_type)
                        except UnicodeDecodeError:
                            response = HttpResponse(content, content_type=content_type)
                    else:
                        response = HttpResponse(content, content_type=content_type)
                        response['Content-Disposition'] = f'inline; filename="{filename}"'
            else:
                # Use unified interface for all local file access
                # Both 'local' and 'client' storage types use local-storage:// format
                # and access files through DATA_ROOT_DIR
                abs_path = self._get_file_path_from_local_storage(file_path)

                if not abs_path.exists():
                    logger.warning(
                        f'File not found: path={file_path}, resolved={abs_path}, '
                        f'storage_type={storage_type}, data_source_id={data_source_id}'
                    )
                    raise Http404('文件不存在')

                if not abs_path.is_file():
                    return Response({
                        'success': False,
                        'error': '路径不是文件',
                    }, status=status.HTTP_400_BAD_REQUEST)

                if image_dimensions:
                    if not self._is_image_file(abs_path):
                        return Response({
                            'success': False,
                            'error': '不是图片文件',
                        }, status=status.HTTP_400_BAD_REQUEST)
                    size = read_image_pixel_size(abs_path)
                    if not size:
                        return Response({
                            'success': False,
                            'error': '无法读取图片尺寸',
                        }, status=status.HTTP_400_BAD_REQUEST)
                    width, height = size
                    return Response({'width': width, 'height': height})

                # In download mode always keep original bytes.
                served_path = abs_path
                if not download:
                    served_path = resolve_image_path_for_mode(abs_path, image_mode)

                # Get file stats for ETag and size check
                stat_result = served_path.stat()
                file_size = stat_result.st_size

                # Build ETag for caching
                etag = self._build_etag(stat_result)

                # Check if client has valid cached version
                if self._check_if_none_match(request, etag):
                    response = HttpResponseNotModified()
                    response['ETag'] = etag
                    return response

                # Determine content type
                content_type = self._get_content_type(served_path)
                is_image = self._is_image_file(served_path)

                # For images, always use FileResponse for better performance
                # For large files (>10MB) or download requests, force download
                max_preview_size = 10 * 1024 * 1024  # 10MB

                if download:
                    # Force download
                    response = FileResponse(
                        open(served_path, 'rb'),
                        as_attachment=True,
                        filename=served_path.name,
                        content_type=content_type,
                    )
                elif is_image or file_size > max_preview_size:
                    # For images or large files, use FileResponse (streaming)
                    response = FileResponse(
                        open(served_path, 'rb'),
                        content_type=content_type,
                    )
                    response['Content-Disposition'] = f'inline; filename="{served_path.name}"'
                else:
                    # For small text files, read into memory
                    with open(served_path, 'rb') as f:
                        content = f.read()

                    # Try to decode text files as UTF-8
                    if content_type.startswith('text/') or 'json' in content_type or 'xml' in content_type:
                        try:
                            content = content.decode('utf-8')
                            response = HttpResponse(content, content_type=content_type)
                        except UnicodeDecodeError:
                            # If UTF-8 fails, return as binary
                            response = HttpResponse(content, content_type=content_type)
                    else:
                        response = HttpResponse(content, content_type=content_type)

            # Set caching headers for better performance
            response['ETag'] = etag
            response['Cache-Control'] = 'public, max-age=3600'  # Cache for 1 hour
            response['Content-Length'] = str(file_size)

            # Add CORS headers if needed
            response['Access-Control-Allow-Origin'] = '*'
            response['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'If-None-Match, Range'

            return response
            
        except Http404:
            raise
        except ValidationError as e:
            return Response({
                'success': False,
                'error': str(e),
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f'Failed to preview file: {e}', exc_info=True)
            return Response({
                'success': False,
                'error': f'预览文件失败: {str(e)}',
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    def _get_content_type(self, file_path):
        """Determine content type based on file extension"""
        file_ext = file_path.suffix.lower()
        
        # Image types
        image_types = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.bmp': 'image/bmp',
            '.webp': 'image/webp',
            '.svg': 'image/svg+xml',
            '.tiff': 'image/tiff',
            '.tif': 'image/tiff',
            '.ico': 'image/x-icon',
            '.heic': 'image/heic',
            '.heif': 'image/heif',
        }
        
        if file_ext in image_types:
            return image_types[file_ext]
        
        # Text types
        text_types = {
            '.txt': 'text/plain; charset=utf-8',
            '.log': 'text/plain; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
            '.xml': 'application/xml; charset=utf-8',
            '.csv': 'text/csv; charset=utf-8',
            '.md': 'text/markdown; charset=utf-8',
            '.html': 'text/html; charset=utf-8',
            '.htm': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
        }
        
        if file_ext in text_types:
            return text_types[file_ext]
        
        # Try mimetypes module as fallback
        content_type, _ = mimetypes.guess_type(str(file_path))
        return content_type or 'application/octet-stream'
    
    def _is_image_file(self, file_path):
        """Check if file is an image based on extension"""
        image_extensions = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', 
                           '.svg', '.tiff', '.tif', '.ico', '.heic', '.heif'}
        return file_path.suffix.lower() in image_extensions
    
    def _build_etag(self, stat_result):
        """Build ETag for caching"""
        mtime_ns = getattr(stat_result, 'st_mtime_ns', int(stat_result.st_mtime * 1_000_000_000))
        return f'W/"{mtime_ns:x}-{stat_result.st_size:x}"'
    
    def _check_if_none_match(self, request, etag):
        """Check if client's cached version is still valid"""
        if_none_match = request.META.get('HTTP_IF_NONE_MATCH', '')
        if if_none_match and if_none_match == etag:
            return True
        return False


class DataSourcePointCloudMetaAPI(DataSourceFilePreviewAPI):
    """Return lightweight metadata for point cloud preview bootstrap."""

    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )

    @extend_schema(
        summary='Get point cloud metadata from data source file',
        description='Read basic metadata for point cloud files to initialize 3D preview.',
        parameters=[
            OpenApiParameter(
                name='path',
                type=str,
                location='query',
                description='File path (local-storage:// or relative path)',
                required=True,
            ),
            OpenApiParameter(
                name='storage_type',
                type=str,
                location='query',
                description='Storage type: local or client',
                required=False,
            ),
            OpenApiParameter(
                name='data_source_id',
                type=int,
                location='query',
                description='Data source ID',
                required=False,
            ),
        ],
        responses={
            200: OpenApiResponse(description='Point cloud metadata'),
            400: OpenApiResponse(description='Invalid request'),
            404: OpenApiResponse(description='File not found'),
        },
    )
    def get(self, request):
        file_path = request.query_params.get('path', '') or str(relative_path or '')
        if not file_path:
            return Response(
                {'success': False, 'error': '缺少文件路径参数 (path)'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            abs_path = self._get_file_path_from_local_storage(file_path)
            if not abs_path.exists():
                raise Http404('文件不存在')
            if not abs_path.is_file():
                return Response(
                    {'success': False, 'error': '路径不是文件'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            suffix = abs_path.suffix.lower().lstrip('.')
            if suffix not in POINT_CLOUD_SUFFIXES:
                return Response(
                    {'success': False, 'error': f'不支持的点云文件类型: {suffix or "unknown"}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            stat_result = abs_path.stat()
            estimated_points = None
            bounds = None
            warnings = []
            loader = 'unknown'
            can_stream = False

            if suffix in {'xyz', 'pts'}:
                loader = 'xyz-text'
                points, min_xyz, max_xyz, truncated = _parse_xyz_like_points(abs_path)
                estimated_points = points
                if min_xyz and max_xyz:
                    bounds = {'min': min_xyz, 'max': max_xyz}
                if truncated:
                    warnings.append('文件较大，仅扫描了前20000行用于估算')
            elif suffix == 'ply':
                loader = 'ply'
                estimated_points = _parse_ply_header(abs_path)
                warnings.append('PLY 当前仅解析头部点数，未计算边界框')
            elif suffix == 'pcd':
                loader = 'pcd'
                estimated_points = _parse_pcd_header(abs_path)
                warnings.append('PCD 当前仅解析头部点数，未计算边界框')
            else:
                loader = suffix
                can_stream = suffix in {'las', 'laz'}
                warnings.append('该格式仅返回基础元数据，渲染将在后续阶段完善')

            return Response(
                {
                    'success': True,
                    'file_name': abs_path.name,
                    'suffix': suffix,
                    'size_bytes': stat_result.st_size,
                    'last_modified': int(stat_result.st_mtime),
                    'estimated_points': estimated_points,
                    'bounds': bounds,
                    'preview_capabilities': {
                        'potree_supported': suffix in {'ply', 'pcd', 'las', 'laz'},
                        'fallback_renderer_supported': suffix in {'xyz', 'pts', 'ply'},
                        'supported_loader': loader,
                        'can_stream': can_stream,
                    },
                    'warnings': warnings,
                }
            )
        except Http404:
            raise
        except ValidationError as e:
            return Response({'success': False, 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f'Failed to get point cloud metadata: {e}', exc_info=True)
            return Response(
                {'success': False, 'error': f'点云元数据读取失败: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class LocalStorageFilePreviewAPI(DataSourceFilePreviewAPI):
    """API for previewing and downloading files from local storage (backward compatibility)
    
    This API provides file access service for server file storage, supporting:
    - Image preview for annotation tasks
    - File download
    - Proper caching headers for performance
    """
    
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
    )
    
    @extend_schema(
        summary='Preview or download file from server file storage',
        description='Preview or download a file from server file storage. '
                    'This API is used for image preview in annotation tasks and general file access.',
        parameters=[
            OpenApiParameter(
                name='path', 
                type=str, 
                description='Relative path to file from data root directory', 
                required=True
            ),
            OpenApiParameter(
                name='download', 
                type=bool, 
                description='Download file instead of preview (force download)', 
                required=False
            ),
        ],
        responses={
            200: OpenApiResponse(description='File content with appropriate content-type'),
            304: OpenApiResponse(description='Not modified (cached version is valid)'),
            404: OpenApiResponse(description='File not found'),
        },
    )
    @staticmethod
    def _infer_storage_from_path(raw_path: str):
        """Infer storage_type/data_source_id from prefixed path for backward compatibility."""
        path = str(raw_path or '').strip()
        prefix_map = {
            'sftp-storage://': 'sftp',
            'ftp-storage://': 'ftp',
            'minio-storage://': 'minio',
        }
        for prefix, storage_type in prefix_map.items():
            if path.startswith(prefix):
                content = path[len(prefix):]
                source_id = None
                if '/' in content:
                    source_id_part = content.split('/', 1)[0]
                    if source_id_part.isdigit():
                        source_id = source_id_part
                return storage_type, source_id
        return 'local', None

    def get(self, request, relative_path=None):
        """Preview or download file from server file storage
        
        This endpoint provides file access service for:
        - Image preview in data source configuration
        - Image access during annotation tasks
        - General file download
        
        Supports proper caching with ETag headers for performance.
        """
        # 兼容兜底：历史调用仍访问 local-storage/preview，
        # 若 path 已是 sftp/ftp/minio 前缀，自动转发到统一 files/preview 的对应 storage_type 逻辑。
        file_path = request.query_params.get('path', '') or str(relative_path or '')
        inferred_storage_type, inferred_data_source_id = self._infer_storage_from_path(file_path)

        request.query_params._mutable = True
        request.query_params['storage_type'] = inferred_storage_type
        if inferred_data_source_id and not request.query_params.get('data_source_id'):
            request.query_params['data_source_id'] = inferred_data_source_id
        request.query_params._mutable = False
        return super().get(request, relative_path=relative_path)


class DataSourceFileUploadAPI(APIView):
    """API for uploading files to a client-type data source"""
    
    parser_classes = (MultiPartParser, FormParser)
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(
        POST=all_permissions.projects_change,
    )
    
    def _get_upload_path(self, data_source_id, filename, use_temp=False, user_id=None):
        """Generate upload path for data source files
        
        Args:
            data_source_id: Data source ID (can be None for temp upload)
            filename: Original filename
            use_temp: If True, use temporary path for new data sources
            user_id: User ID for temp path generation
        
        Returns:
            Relative path from DATA_ROOT_DIR (for local storage compatibility)
        """
        # 如果使用临时路径（新建数据源时）
        if use_temp or data_source_id is None:
            # 使用临时目录，基于用户ID和时间戳
            if user_id is None:
                user_id = getattr(self.request.user, 'id', 0) if hasattr(self, 'request') else 0
            temp_id = f"temp_{user_id}_{int(time.time())}"
            upload_dir = f'data-sources/{temp_id}'
        else:
            # 使用数据源ID作为唯一标识
            # 路径格式：data-sources/{data_source_id}/
            # 这个路径相对于 DATA_ROOT_DIR，与本地存储的路径格式一致
            upload_dir = f'data-sources/{data_source_id}'
        
        # 确保目录存在（相对于 DATA_ROOT_DIR）
        data_root = getattr(settings, 'DATA_ROOT_DIR', None)
        if not data_root:
            data_root = settings.MEDIA_ROOT
        
        full_upload_dir = os.path.join(data_root, upload_dir)
        os.makedirs(full_upload_dir, exist_ok=True)
        
        # 生成唯一文件名
        unique_id = str(uuid.uuid4())[:8]
        safe_filename = filename.replace(' ', '_')  # 替换空格
        upload_path = os.path.join(upload_dir, f'{unique_id}-{safe_filename}')

        return upload_path.replace('\\', '/')
    
    @extend_schema(
        summary='Upload files to data source',
        description='Upload files to a client-type data source. Files will be saved to DATA_ROOT_DIR/data-sources/{id}/',
        parameters=[
            OpenApiParameter(
                name='id',
                type=int,
                location='path',
                description='Data source ID (optional, can be "temp" for temporary upload)',
                required=False
            ),
            OpenApiParameter(
                name='use_temp',
                type=bool,
                location='query',
                description='Use temporary path for new data sources',
                required=False
            ),
        ],
        request={
            'multipart/form-data': {
                'type': 'object',
                'properties': {
                    'file': {
                        'type': 'string',
                        'format': 'binary',
                        'description': 'File to upload (can be multiple files)'
                    }
                }
            }
        },
        responses={
            200: OpenApiResponse(description='Files uploaded successfully'),
            400: OpenApiResponse(description='Bad request'),
            404: OpenApiResponse(description='Data source not found'),
        },
    )
    def post(self, request, pk=None):
        """Upload files to a client-type data source
        
        Supports two modes:
        1. Upload to existing data source (pk is provided)
        2. Temporary upload for new data source (pk is None or "temp", use_temp=True)
        """
        use_temp = request.query_params.get('use_temp', 'false').lower() == 'true'
        data_source = None
        data_source_id = None
        
        # 如果不是临时上传，需要验证数据源存在
        if not use_temp and pk and pk != 'temp':
            try:
                data_source = DataSource.objects.get(id=pk)
                data_source_id = data_source.id
                
                # 检查存储类型
                if data_source.storage_type != 'client':
                    return Response(
                        {'error': '只有客户端上传类型的数据源可以上传文件'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                
                # 检查权限
                if data_source.created_by != request.user:
                    # 可以添加更复杂的权限检查
                    pass
            except DataSource.DoesNotExist:
                return Response(
                    {'error': '数据源不存在'},
                    status=status.HTTP_404_NOT_FOUND
                )
        
        if not request.FILES:
            return Response(
                {'error': '没有提供文件'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        uploaded_files = []
        errors = []
        
        # 获取数据根目录（使用统一接口）
        from .local_storage_access import get_data_root_dir
        data_root = get_data_root_dir()
        
        # 支持多文件批量上传：使用 getlist('file') 获取同名 key 下的所有文件
        # request.FILES.items() 对同一 key 只会返回一个，getlist 可获取全部
        files_to_process = request.FILES.getlist('file')
        if not files_to_process:
            # 兼容：若前端使用其他 key，则退化为 FILES 中的第一个 key 的 getlist
            first_key = next(iter(request.FILES.keys()), None)
            files_to_process = request.FILES.getlist(first_key) if first_key else []
        
        for uploaded_file in files_to_process:
            try:
                # 生成上传路径（相对路径，相对于DATA_ROOT_DIR）
                upload_path = self._get_upload_path(
                    data_source_id, 
                    uploaded_file.name, 
                    use_temp=use_temp,
                    user_id=request.user.id if hasattr(request.user, 'id') else None
                )
                
                # 完整路径（使用统一接口）
                full_path = data_root / upload_path
                full_path = full_path.resolve()
                
                # 安全检查：确保路径在 DATA_ROOT_DIR 下
                if not str(full_path).startswith(str(data_root)):
                    raise ValidationError('文件路径超出允许范围')
                
                # 确保目录存在
                full_path.parent.mkdir(parents=True, exist_ok=True)
                
                # 保存文件
                with open(str(full_path), 'wb+') as destination:
                    for chunk in uploaded_file.chunks():
                        destination.write(chunk)
                
                # 获取文件信息
                file_stat = full_path.stat()
                
                uploaded_files.append({
                    'name': uploaded_file.name,
                    'path': upload_path,  # 相对路径（相对于DATA_ROOT_DIR）
                    'size': file_stat.st_size,
                    'last_modified': file_stat.st_mtime,
                })
                
                if data_source_id:
                    logger.info(f'文件已上传到数据源 {data_source_id}: {upload_path}')
                else:
                    logger.info(f'文件已上传到临时目录: {upload_path}')
                
            except Exception as e:
                logger.error(f'上传文件失败: {e}', exc_info=True)
                errors.append(f'{uploaded_file.name}: {str(e)}')
        
        # 如果数据源存在，更新 connection_config
        if data_source:
            config = data_source.connection_config or {}
            existing_files = config.get('uploaded_files', [])
            if not isinstance(existing_files, list):
                existing_files = []
            
            # 合并新上传的文件
            for file_info in uploaded_files:
                existing_files.append(file_info)
            
            config['uploaded_files'] = existing_files
            # 设置服务器路径（作为数据源的存储地址）
            # 使用标准本地文件格式：local-storage://data-sources/{id}
            if data_source_id:
                server_path = f'local-storage://data-sources/{data_source_id}'
                data_source.server_path = server_path
                # 同时更新 connection_config 中的 server_path（向后兼容）
                if 'server_path' not in config or not config['server_path']:
                    config['server_path'] = f'data-sources/{data_source_id}'
            
            data_source.connection_config = config
            data_source.data_count = len(existing_files)
            data_source.save(update_fields=['server_path', 'connection_config', 'data_count'])
        
        if errors:
            return Response({
                'success': True,
                'message': f'部分文件上传成功，{len(errors)} 个文件失败',
                'uploaded_files': uploaded_files,
                'errors': errors,
            }, status=status.HTTP_200_OK)
        
        return Response({
            'success': True,
            'message': f'成功上传 {len(uploaded_files)} 个文件',
            'uploaded_files': uploaded_files,
            'server_path': f'data-sources/{data_source_id}' if data_source_id else None,
        }, status=status.HTTP_200_OK)


class DataSourceIngestAPI(APIView):
    """Receive passive HTTP POST payloads for api_interface data sources."""

    authentication_classes = []
    permission_classes = []

    @extend_schema(
        summary='Ingest tasks via data interface',
        description='Push labeling tasks or pre-annotations to an api_interface data source',
        responses={
            200: OpenApiResponse(description='Ingest result'),
            400: OpenApiResponse(description='Invalid payload'),
            404: OpenApiResponse(description='Unknown ingest token'),
        },
    )
    def post(self, request, ingest_token=None):
        token = (ingest_token or '').strip()
        if not token:
            return Response({'success': False, 'error': '缺少接入令牌'}, status=status.HTTP_400_BAD_REQUEST)

        auth_header = str(request.META.get('HTTP_AUTHORIZATION') or '').strip()
        header_token = ''
        if auth_header.lower().startswith('token '):
            header_token = auth_header[6:].strip()
        elif auth_header.lower().startswith('bearer '):
            header_token = auth_header[7:].strip()
        if header_token and header_token != token:
            return Response({'success': False, 'error': '接入令牌无效'}, status=status.HTTP_403_FORBIDDEN)

        data_source = None
        for candidate in DataSource.objects.filter(storage_type=DataSource.StorageType.API_INTERFACE):
            cfg = candidate.connection_config or {}
            if str(cfg.get('ingest_token') or '') == token:
                data_source = candidate
                break
        if not data_source:
            return Response({'success': False, 'error': '数据接口不存在或令牌无效'}, status=status.HTTP_404_NOT_FOUND)

        try:
            body = request.data
            if body in (None, ''):
                raw = request.body.decode('utf-8') if request.body else ''
                body = json.loads(raw) if raw else {}
            result = ingest_payload(data_source, body)
            return Response(result, status=status.HTTP_200_OK)
        except json.JSONDecodeError:
            return Response({'success': False, 'error': '请求体必须是合法 JSON'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            logger.error('api_interface ingest failed: %s', exc, exc_info=True)
            return Response({'success': False, 'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

