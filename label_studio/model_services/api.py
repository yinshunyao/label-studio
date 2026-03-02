import os
import shutil
import signal
import subprocess
import sys
import time
import logging
import socket
from pathlib import Path

import requests
from core.permissions import ViewClassPermission, all_permissions
from django.conf import settings
from django.db.models import Max
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import ValidationError

from .models import ModelService, ModelServiceStatus
from .serializers import ModelServiceSerializer, MODEL_TYPE_INFERENCE_TASKS

ML_BACKEND_ROOT = Path(__file__).resolve().parent.parent / 'ml_backend'
ML_BACKEND_EXAMPLES_ROOT = ML_BACKEND_ROOT / 'label_studio_ml' / 'examples'
logger = logging.getLogger(__name__)

YOLO_TASK_MODEL_SUFFIX = {
    'object_detection': '.pt',
    'video_tracking': '.pt',
    'image_segmentation': '-seg.pt',
    'instance_segmentation': '-seg.pt',
    'keypoint_detection': '-pose.pt',
    'image_classification': '-cls.pt',
}

MODEL_TASK_LABELS = {
    'object_detection': '目标检测（边界框）',
    'instance_segmentation': '实例分割',
    'image_segmentation': '语义分割（多边形）',
    'keypoint_detection': '关键点标注',
    'image_classification': '图像分类',
    'video_tracking': '视频目标跟踪',
    'text_classification': '文本分类',
    'ner': '命名实体识别',
    'text_generation': '文本生成',
    'custom': '自定义',
}

YOLO_MODEL_OPTIONS_BY_TASK = {
    'object_detection': ['all', 'yolov8n', 'yolov8m', 'yolo11n', 'custom'],
    'video_tracking': ['all', 'yolov8n', 'yolov8m', 'yolo11n', 'custom'],
    'image_segmentation': ['all', 'yolov8n-seg', 'yolov8m-seg', 'yolo11n-seg', 'custom'],
    'instance_segmentation': ['all', 'yolov8n-seg', 'yolov8m-seg', 'yolo11n-seg', 'custom'],
    'keypoint_detection': ['all', 'yolov8n-pose', 'yolov8m-pose', 'yolo11n-pose', 'custom'],
    'image_classification': ['all', 'yolov8n-cls', 'yolov8m-cls', 'yolo11n-cls', 'custom'],
}


def _is_admin_user(user) -> bool:
    role_code = getattr(getattr(user, 'role', None), 'code', None) or getattr(user, 'role_code', None)
    return role_code in {'admin', 'super_admin'}


def _normalize_base_url(url: str) -> str:
    return (url or '').strip().rstrip('/')


def _is_port_available(port: int, host: str = '127.0.0.1') -> bool:
    if not port:
        return False
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((host, int(port)))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def _find_available_port(organization_id: int, preferred_port: int | None = None) -> int:
    occupied_ports = set(
        ModelService.objects.filter(organization_id=organization_id, process_port__isnull=False).values_list(
            'process_port', flat=True
        )
    )
    occupied_ports = {int(p) for p in occupied_ports if p}

    if preferred_port and int(preferred_port) not in occupied_ports and _is_port_available(int(preferred_port)):
        return int(preferred_port)

    max_port = max(occupied_ports) if occupied_ports else 9089
    candidate = int(max_port) + 1
    while not _is_port_available(candidate):
        candidate += 1
    return candidate


def _test_service_connection(base_url: str):
    url = _normalize_base_url(base_url)
    if not url:
        return False, 'API 地址不能为空'

    def _candidate_urls(base: str, path: str):
        normalized_path = path if path.startswith('/') else f'/{path}'
        if base.endswith(normalized_path):
            return [base, f'{base}/']
        if base.endswith(normalized_path + '/'):
            return [base.rstrip('/'), base]
        return [f'{base}{normalized_path}', f'{base}{normalized_path}/']

    health_urls = _candidate_urls(url, '/health')
    setup_urls = _candidate_urls(url, '/setup')
    predict_urls = _candidate_urls(url, '/predict')
    errors = []

    health_ok = False
    for health_url in health_urls:
        try:
            health_resp = _request_without_proxy('GET', health_url, timeout=3)
            if health_resp.ok:
                health_ok = True
                break
            errors.append(f'health 返回状态码 {health_resp.status_code}')
        except requests.RequestException as exc:
            errors.append(f'health 调用失败: {exc}')
    if health_ok:
        return True, 'health 检查通过'

    for setup_url in setup_urls:
        try:
            setup_resp = _request_without_proxy('POST', setup_url, json={}, timeout=4)
            if setup_resp.ok:
                return True, 'setup 检查通过'
            errors.append(f'setup 返回状态码 {setup_resp.status_code}')
        except requests.RequestException as exc:
            errors.append(f'setup 调用失败: {exc}')

    for predict_url in predict_urls:
        try:
            predict_resp = _request_without_proxy(
                'POST', predict_url, json={'tasks': [], 'project': {}, 'params': {}}, timeout=4
            )
            if predict_resp.status_code in (200, 400, 422):
                return True, 'predict 端点可访问'
            errors.append(f'predict 返回状态码 {predict_resp.status_code}')
        except requests.RequestException as exc:
            errors.append(f'predict 调用失败: {exc}')

    return False, '; '.join(errors)


def _discover_builtin_models():
    models = []
    if not ML_BACKEND_EXAMPLES_ROOT.exists():
        return models
    for child in sorted(ML_BACKEND_EXAMPLES_ROOT.iterdir(), key=lambda p: p.name):
        if not child.is_dir():
            continue
        if not (child / 'model.py').exists() or not (child / '_wsgi.py').exists():
            continue
        tasks = MODEL_TYPE_INFERENCE_TASKS.get(child.name, ['custom'])
        model_options = []
        if child.name == 'yolo':
            for task in tasks:
                model_options.append(
                    {
                        'task': task,
                        'task_label': MODEL_TASK_LABELS.get(task, task),
                        'models': YOLO_MODEL_OPTIONS_BY_TASK.get(task, ['yolov8n']),
                    }
                )
        models.append(
            {
                'id': child.name,
                'name': child.name,
                'path': str(child),
                'inference_tasks': [{'value': task, 'label': MODEL_TASK_LABELS.get(task, task)} for task in tasks],
                'model_options': model_options,
            }
        )
    return models


def _normalize_yolo_base_model_name(name: str) -> str:
    value = (name or '').strip().lower()
    if not value:
        return 'yolov8n'
    if value.endswith('.pt'):
        value = value[:-3]
    if value in {'custom', 'all', '*'}:
        return value
    if value.startswith('yolo') and not value.startswith('yolov'):
        value = f'yolov{value[4:]}'
    return value


def _resolve_yolo_model_filename(model_name: str, inference_task: str) -> str:
    base_name = _normalize_yolo_base_model_name(model_name)
    suffix = YOLO_TASK_MODEL_SUFFIX.get((inference_task or '').strip().lower(), '.pt')
    if base_name.endswith('.pt'):
        base_name = base_name[:-3]
    if suffix == '.pt':
        if base_name.endswith(('-seg', '-pose', '-cls', '-obb')):
            return f'{base_name}.pt'
        return f'{base_name}.pt'
    if any(base_name.endswith(x) for x in ('-seg', '-pose', '-cls')):
        return f'{base_name}.pt'
    return f'{base_name}{suffix}'


def _inject_model_env(service: ModelService, env: dict):
    model_file_name = None
    if service.model_file:
        try:
            model_file_name = Path(service.model_file.path).name
        except OSError:
            model_file_name = None

    if service.model_type == 'yolo':
        selected_model_name = (service.model_name or '').strip().lower() or 'yolov8n'
        # all: 兼容旧逻辑，不强制覆写控制模型默认路径，按控制标签各自模型加载
        if selected_model_name in {'all', '*'} and not model_file_name:
            return

        if model_file_name:
            env['YOLO_MODEL_RECTANGLE'] = model_file_name
            env['YOLO_MODEL_RECTANGLE_OBB'] = model_file_name
            env['YOLO_MODEL_POLYGON'] = model_file_name
            env['YOLO_MODEL_KEYPOINT'] = model_file_name
            env['YOLO_MODEL_CHOICES'] = model_file_name
            env['YOLO_MODEL_TIMELINE'] = model_file_name
            env['YOLO_MODEL_VIDEO_RECTANGLE'] = model_file_name
            return

        model_filename = _resolve_yolo_model_filename(service.model_name or 'yolov8n', service.inference_task or '')
        env['YOLO_MODEL_RECTANGLE'] = model_filename
        env['YOLO_MODEL_RECTANGLE_OBB'] = model_filename
        env['YOLO_MODEL_POLYGON'] = model_filename
        env['YOLO_MODEL_KEYPOINT'] = model_filename
        env['YOLO_MODEL_CHOICES'] = model_filename
        env['YOLO_MODEL_TIMELINE'] = model_filename
        env['YOLO_MODEL_VIDEO_RECTANGLE'] = model_filename


def _get_builtin_model_path(model_type: str):
    model_type = (model_type or '').strip()
    if not model_type:
        return None
    for item in _discover_builtin_models():
        if item['id'] == model_type:
            return Path(item['path'])
    return None


def _read_log_tail(log_path: Path, max_bytes: int = 3000) -> str:
    if not log_path.exists():
        return ''
    try:
        with open(log_path, 'rb') as f:
            f.seek(0, os.SEEK_END)
            size = f.tell()
            f.seek(max(0, size - max_bytes), os.SEEK_SET)
            text = f.read().decode('utf-8', errors='ignore')
            return text.strip()
    except OSError:
        return ''


def _get_model_cache_root() -> Path:
    runtime_root = Path(
        getattr(
            settings,
            'MODEL_SERVICES_RUNTIME_ROOT',
            Path(getattr(settings, 'MEDIA_ROOT', '.')) / 'model_services_runtime',
        )
    )
    cache_root = Path(getattr(settings, 'MODEL_SERVICES_MODEL_CACHE_ROOT', runtime_root / '_model_cache'))
    cache_root.mkdir(parents=True, exist_ok=True)
    return cache_root


def _append_service_log(log_path: Path, message: str):
    timestamp = time.strftime('%Y-%m-%d %H:%M:%S')
    try:
        with open(log_path, 'a', encoding='utf-8') as f:
            f.write(f'[{timestamp}] [model_services] {message}\n')
    except OSError:
        logger.exception('写入服务日志失败: %s', log_path)


def _request_without_proxy(method: str, url: str, **kwargs):
    with requests.Session() as session:
        session.trust_env = False
        return session.request(method=method, url=url, **kwargs)


def _extract_model_class_names(service: ModelService) -> dict:
    """
    解析模型能力信息，优先返回 class_name 列表。
    当前先覆盖 YOLO；其他模型返回兼容提示，避免误报。
    """
    result = {
        'supported': False,
        'model_type': service.model_type,
        'class_names': [],
        'class_count': 0,
        'source_model_file': None,
        'message': '',
    }

    if service.model_type != 'yolo':
        result['message'] = '当前模型类型暂不支持自动解析 class_name'
        return result

    runtime_model_dir = service.get_runtime_dir() / 'models'
    runtime_model_dir.mkdir(parents=True, exist_ok=True)

    model_filename = None
    if service.model_file:
        try:
            model_filename = Path(service.model_file.path).name
        except OSError:
            model_filename = None
    if not model_filename:
        selected_model_name = (service.model_name or '').strip().lower()
        if selected_model_name not in {'all', '*', 'custom'}:
            model_filename = _resolve_yolo_model_filename(service.model_name or 'yolov8n', service.inference_task or '')

    if not model_filename:
        result['message'] = '当前配置未定位到可解析的模型文件'
        return result

    model_path = runtime_model_dir / model_filename
    result['source_model_file'] = model_filename
    if not model_path.exists():
        result['message'] = f'模型文件不存在: {model_filename}'
        return result

    try:
        # 按需导入，避免非 YOLO 场景引入额外依赖负担
        from ultralytics import YOLO

        model = YOLO(str(model_path))
        names = getattr(model, 'names', None)
        if isinstance(names, dict):
            class_names = [str(v) for _k, v in sorted(names.items(), key=lambda item: item[0])]
        elif isinstance(names, list):
            class_names = [str(v) for v in names]
        else:
            class_names = []

        result['supported'] = True
        result['class_names'] = class_names
        result['class_count'] = len(class_names)
        result['message'] = '解析成功' if class_names else '模型已加载，但未解析到 class_name'
        return result
    except Exception as exc:
        result['message'] = f'class_name 解析失败: {exc}'
        return result


def _is_service_healthy(api_url: str) -> bool:
    try:
        resp = _request_without_proxy('GET', f'{api_url}/health', timeout=1.0)
        return resp.ok
    except requests.RequestException:
        return False


def _warmup_model_cache_for_start(service: ModelService, model_dir: Path, log_path: Path):
    if service.model_type != 'yolo':
        return

    cache_root = _get_model_cache_root()
    candidate_names = set()

    if service.model_file:
        try:
            candidate_names.add(Path(service.model_file.path).name)
        except OSError:
            pass

    selected_model = (service.model_name or '').strip().lower()
    if selected_model not in {'all', '*', 'custom'}:
        candidate_names.add(_resolve_yolo_model_filename(service.model_name or 'yolov8n', service.inference_task or ''))

    for name in candidate_names:
        if not name:
            continue
        cached_file = cache_root / name
        target_file = model_dir / name
        if not target_file.exists() and cached_file.exists():
            shutil.copy2(cached_file, target_file)
            _append_service_log(log_path, f'命中模型缓存并复用权重: {name}')


def _sync_downloaded_weights_to_cache(service: ModelService, model_dir: Path, log_path: Path):
    if service.model_type != 'yolo' or not model_dir.exists():
        return

    cache_root = _get_model_cache_root()
    for weight_file in model_dir.glob('*.pt'):
        if not weight_file.is_file():
            continue
        cache_file = cache_root / weight_file.name
        try:
            if not cache_file.exists() or cache_file.stat().st_size != weight_file.stat().st_size:
                shutil.copy2(weight_file, cache_file)
                _append_service_log(log_path, f'写入模型缓存: {weight_file.name}')
        except OSError:
            logger.warning('同步模型缓存失败: %s', weight_file, exc_info=True)


def _get_model_preload_timeout_sec() -> float:
    # 默认给更长等待时间，覆盖首次下载预训练权重较慢的场景（例如 5 分钟）
    raw = os.environ.get('MODEL_SERVICE_PRELOAD_TIMEOUT_SEC', '300')
    try:
        value = float(raw)
    except (TypeError, ValueError):
        value = 300.0
    return min(max(value, 10.0), 900.0)


def _get_model_health_startup_timeout_sec() -> float:
    raw = os.environ.get('MODEL_SERVICE_HEALTH_STARTUP_TIMEOUT_SEC', '30')
    try:
        value = float(raw)
    except (TypeError, ValueError):
        value = 30.0
    return min(max(value, 5.0), 900.0)


def _preload_model_for_start(service: ModelService, model_dir: Path, env: dict, log_path: Path):
    """
    预加载模型权重，避免首次 predict 时才触发下载/初始化。
    目前主要覆盖 YOLO 的预训练模型场景。
    """
    if service.model_type != 'yolo':
        return
    if service.model_file:
        _append_service_log(log_path, '检测到上传模型文件，跳过预训练模型预加载')
        return

    selected_model_name = (service.model_name or '').strip().lower()
    if selected_model_name in {'all', '*', 'custom'}:
        _append_service_log(log_path, f'模型选择为 {selected_model_name}，跳过启动阶段预加载')
        return

    model_filename = _resolve_yolo_model_filename(service.model_name or 'yolov8n', service.inference_task or '')
    timeout_sec = _get_model_preload_timeout_sec()
    preload_cmd = [
        sys.executable,
        '-c',
        (
            'from ultralytics import YOLO;'
            'import sys;'
            'model_name=sys.argv[1];'
            'YOLO(model_name);'
            'print(f"model preload ok: {model_name}")'
        ),
        model_filename,
    ]
    preload_begin = time.time()
    _append_service_log(
        log_path,
        (
            f'开始模型预加载: model={model_filename}, timeout={timeout_sec}s, cwd={model_dir}, '
            f'model_type={service.model_type}, model_name={service.model_name}, '
            f'inference_task={service.inference_task}'
        ),
    )

    try:
        with open(log_path, 'ab') as logf:
            completed = subprocess.run(
                preload_cmd,
                cwd=str(model_dir),
                env=env,
                stdout=logf,
                stderr=logf,
                timeout=timeout_sec,
                check=False,
            )
    except subprocess.TimeoutExpired as exc:
        elapsed = time.time() - preload_begin
        log_tail = _read_log_tail(log_path)
        reason_hint = '可能原因：首次下载预训练权重较慢、网络受限、模型源不可达'
        details = f'模型预加载超时（{timeout_sec}s）: {model_filename}，已等待 {elapsed:.1f}s。{reason_hint}'
        if log_tail:
            details = f'{details}；日志尾部: {log_tail}'
        raise RuntimeError(details) from exc
    except Exception as exc:
        elapsed = time.time() - preload_begin
        log_tail = _read_log_tail(log_path)
        details = f'模型预加载执行异常: {exc}（elapsed={elapsed:.1f}s）'
        if log_tail:
            details = f'{details}；日志尾部: {log_tail}'
        raise RuntimeError(details) from exc

    if completed.returncode != 0:
        elapsed = time.time() - preload_begin
        log_tail = _read_log_tail(log_path)
        details = f'模型预加载失败，退出码 {completed.returncode}: {model_filename}（elapsed={elapsed:.1f}s）'
        if log_tail:
            details = f'{details}；日志尾部: {log_tail}'
        raise RuntimeError(details)

    preload_elapsed = time.time() - preload_begin
    _append_service_log(log_path, f'模型预加载成功: model={model_filename}, elapsed={preload_elapsed:.1f}s')


def _is_service_dir_current(service: ModelService) -> bool:
    if not service.service_dir:
        return False
    runtime_dir = service.get_runtime_dir()
    expected_service_dir = (runtime_dir / 'service').resolve()
    try:
        current_service_dir = Path(service.service_dir).resolve()
    except OSError:
        return False
    return current_service_dir == expected_service_dir


def _prepare_service_runtime_files(instance: ModelService):
    """
    准备服务运行目录（内置模型方式）：
    - service: 从 ml_backend examples 复制对应内置模型目录
    - models: 上传文件作为模型权重放入 MODEL_DIR
    """
    runtime_dir = instance.get_runtime_dir()
    runtime_dir.mkdir(parents=True, exist_ok=True)

    # 保留 models 目录中的历史权重缓存，避免每次重启都重新下载
    for child in runtime_dir.iterdir():
        if child.name == 'models':
            continue
        if child.is_dir():
            shutil.rmtree(child, ignore_errors=True)
        else:
            try:
                child.unlink()
            except OSError:
                pass

    builtin_model_dir = _get_builtin_model_path(instance.model_type)
    if not builtin_model_dir or not builtin_model_dir.exists():
        raise FileNotFoundError(f'未找到内置模型目录: {instance.model_type}')

    service_runtime_dir = runtime_dir / 'service'
    shutil.copytree(builtin_model_dir, service_runtime_dir)

    model_data_dir = runtime_dir / 'models'
    model_data_dir.mkdir(parents=True, exist_ok=True)
    if instance.model_file:
        src_path = Path(instance.model_file.path)
        shutil.copy2(src_path, model_data_dir / src_path.name)

    instance.service_dir = str(service_runtime_dir)
    instance.save(update_fields=['service_dir', 'updated_at'])


class ModelServiceQuerysetMixin:
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_change,
        PATCH=all_permissions.projects_change,
        DELETE=all_permissions.projects_change,
    )

    def get_queryset(self):
        return ModelService.objects.filter(organization=self.request.user.active_organization)

    def _check_admin(self, request):
        if not _is_admin_user(request.user):
            return Response({'error': '仅管理员可操作模型服务管理'}, status=status.HTTP_403_FORBIDDEN)
        return None


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='模型服务列表')})
class ModelServiceListCreateAPI(ModelServiceQuerysetMixin, generics.ListCreateAPIView):
    serializer_class = ModelServiceSerializer
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def list(self, request, *args, **kwargs):
        if admin_resp := self._check_admin(request):
            return admin_resp
        qs = list(self.get_queryset())
        for item in qs:
            item.refresh_runtime_status()
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        if admin_resp := self._check_admin(request):
            return admin_resp
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        instance = serializer.save(
            organization=self.request.user.active_organization,
            created_by=self.request.user,
        )
        try:
            _prepare_service_runtime_files(instance)
        except FileNotFoundError as e:
            raise ValidationError({'model_type': str(e)})


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='内置模型发现列表')})
class ModelServiceDiscoverBuiltinAPI(ModelServiceQuerysetMixin, APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get(self, request):
        items = _discover_builtin_models()
        return Response({'results': items})


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='模型服务详情')})
class ModelServiceDetailAPI(ModelServiceQuerysetMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ModelServiceSerializer
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def retrieve(self, request, *args, **kwargs):
        if admin_resp := self._check_admin(request):
            return admin_resp
        instance = self.get_object()
        instance.refresh_runtime_status()
        serializer = self.get_serializer(instance)
        payload = dict(serializer.data)
        payload['capabilities'] = _extract_model_class_names(instance)
        return Response(payload)

    def update(self, request, *args, **kwargs):
        if admin_resp := self._check_admin(request):
            return admin_resp
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        instance = serializer.save()
        try:
            _prepare_service_runtime_files(instance)
        except FileNotFoundError as e:
            raise ValidationError({'model_type': str(e)})

    def destroy(self, request, *args, **kwargs):
        if admin_resp := self._check_admin(request):
            return admin_resp
        instance = self.get_object()
        if instance.service_status == ModelServiceStatus.RUNNING and instance.process_pid:
            try:
                os.killpg(int(instance.process_pid), signal.SIGTERM)
            except OSError:
                pass
        return super().destroy(request, *args, **kwargs)


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='启动模型服务')})
class ModelServiceStartAPI(ModelServiceQuerysetMixin, APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def post(self, request, pk):
        if admin_resp := self._check_admin(request):
            return admin_resp
        service = generics.get_object_or_404(self.get_queryset(), pk=pk)
        service.refresh_runtime_status()
        log_path = service.get_runtime_dir() / 'service.log'

        if service.service_status == ModelServiceStatus.RUNNING:
            _append_service_log(log_path, f'服务已在运行，跳过重复启动: id={service.id}, api_url={service.api_url}')
            logger.info('模型服务重复启动请求，已在运行: id=%s', service.id)
            return Response({'message': '服务已在运行', 'api_url': service.api_url})
        if service.service_status == ModelServiceStatus.STARTING and service.is_process_alive():
            _append_service_log(log_path, f'服务正在初始化，跳过重复启动: id={service.id}, api_url={service.api_url}')
            logger.info('模型服务重复启动请求，服务正在初始化: id=%s', service.id)
            return Response({'message': '服务正在初始化，请稍后重试', 'api_url': service.api_url})

        _append_service_log(log_path, f'启动前同步运行目录模板: old_service_dir={service.service_dir}')
        try:
            _prepare_service_runtime_files(service)
        except FileNotFoundError as e:
            message = str(e)
            _append_service_log(log_path, f'启动失败: {message}')
            service.mark_error(message)
            logger.warning('模型服务启动失败，准备运行目录异常: id=%s, error=%s', service.id, message)
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        service_dir = Path(service.service_dir)
        if not service_dir.exists():
            message = '模型目录不存在，请重新上传模型文件'
            _append_service_log(log_path, f'启动失败: {message}')
            service.mark_error(message)
            logger.warning('模型服务启动失败，目录不存在: id=%s, service_dir=%s', service.id, service_dir)
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)
        wsgi_path = service_dir / '_wsgi.py'
        if not wsgi_path.exists():
            message = '模型目录缺少 _wsgi.py，无法启动'
            _append_service_log(log_path, f'启动失败: {message}')
            service.mark_error(message)
            logger.warning('模型服务启动失败，缺少_wsgi.py: id=%s, path=%s', service.id, wsgi_path)
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        preferred_port = service.process_port if service.process_port else None
        port = _find_available_port(service.organization_id, preferred_port=preferred_port)
        api_url = f'http://127.0.0.1:{port}'

        model_dir = service.get_runtime_dir() / 'models'
        env = os.environ.copy()
        env['MODEL_DIR'] = str(model_dir)
        env['MODEL_ROOT'] = str(model_dir)
        _append_service_log(log_path, f'准备启动环境变量: MODEL_DIR={model_dir}, MODEL_ROOT={model_dir}')
        _warmup_model_cache_for_start(service, model_dir, log_path)
        _inject_model_env(service, env)
        _append_service_log(
            log_path,
            (
                f'注入模型启动变量完成: model_type={service.model_type}, model_name={service.model_name}, '
                f'inference_task={service.inference_task}'
            ),
        )
        current_pythonpath = env.get('PYTHONPATH', '')
        env['PYTHONPATH'] = f"{ML_BACKEND_ROOT}:{current_pythonpath}" if current_pythonpath else str(ML_BACKEND_ROOT)
        cmd = [sys.executable, str(wsgi_path), '-p', str(port)]

        try:
            _preload_model_for_start(service, model_dir, env, log_path)
        except RuntimeError as exc:
            message = str(exc)
            log_tail = _read_log_tail(log_path)
            full_message = message if not log_tail else f'{message}；日志尾部: {log_tail}'
            _append_service_log(log_path, f'启动失败（预加载阶段）: {full_message}')
            service.mark_error(full_message)
            logger.warning('模型服务启动失败，预加载异常: id=%s, error=%s', service.id, full_message)
            return Response({'error': full_message}, status=status.HTTP_400_BAD_REQUEST)

        _append_service_log(
            log_path,
            f'开始启动服务: id={service.id}, model_type={service.model_type}, model_name={service.model_name}, '
            f'inference_task={service.inference_task}, port={port}, model_dir={model_dir}, cmd={" ".join(cmd)}',
        )
        logger.info(
            '开始启动模型服务: id=%s, model_type=%s, port=%s, service_dir=%s',
            service.id,
            service.model_type,
            port,
            service_dir,
        )

        try:
            with open(log_path, 'ab') as logf:
                process = subprocess.Popen(
                    cmd,
                    stdout=logf,
                    stderr=logf,
                    start_new_session=True,
                    cwd=str(service_dir),
                    env=env,
                )
        except Exception as exc:
            message = f'模型服务启动异常: {exc}'
            _append_service_log(log_path, f'启动失败: {message}')
            service.mark_error(message)
            logger.exception('模型服务启动异常: id=%s', service.id)
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        service.mark_starting(pid=process.pid, port=port, api_url=api_url, message='服务初始化中，请稍后')
        ready = False
        startup_timeout_sec = _get_model_health_startup_timeout_sec()
        check_interval_sec = 0.5
        progress_log_interval_sec = 5.0
        next_progress_log_ts = time.time() + progress_log_interval_sec
        deadline = time.time() + startup_timeout_sec

        while time.time() < deadline:
            exit_code = process.poll()
            if exit_code is not None:
                log_tail = _read_log_tail(log_path)
                message = f'模型服务启动失败，退出码 {exit_code}'
                if log_tail:
                    message = f'{message}；日志: {log_tail}'
                _append_service_log(log_path, f'启动失败: {message}')
                service.mark_error(message)
                logger.error('模型服务启动失败: id=%s, exit_code=%s', service.id, exit_code)
                return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

            if _is_service_healthy(api_url):
                ready = True
                break
            now_ts = time.time()
            if now_ts >= next_progress_log_ts:
                elapsed = startup_timeout_sec - max(0.0, deadline - now_ts)
                _append_service_log(
                    log_path,
                    f'健康检查等待中: api_url={api_url}, pid={process.pid}, elapsed={elapsed:.1f}s/{startup_timeout_sec:.1f}s',
                )
                next_progress_log_ts = now_ts + progress_log_interval_sec
            time.sleep(check_interval_sec)

        if not ready:
            if process.poll() is None:
                message = f'服务初始化中，健康检查超时（{startup_timeout_sec}s），模型可能仍在加载或下载权重'
                _append_service_log(log_path, message)
                service.mark_starting(pid=process.pid, port=port, api_url=api_url, message=message)
                logger.warning('模型服务健康检查超时，进入初始化中状态: id=%s, pid=%s', service.id, process.pid)
                return Response({'message': message, 'api_url': api_url}, status=status.HTTP_200_OK)
            else:
                exit_code = process.poll()
                log_tail = _read_log_tail(log_path)
                message = f'模型服务启动失败，健康检查超时且进程已退出（退出码 {exit_code}）'
                if log_tail:
                    message = f'{message}；日志: {log_tail}'
                _append_service_log(log_path, f'启动失败: {message}')
                service.mark_error(message)
                logger.error('模型服务启动失败: id=%s, reason=health_timeout_process_dead', service.id)
                return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        service.mark_running(pid=process.pid, port=port, api_url=api_url)
        _sync_downloaded_weights_to_cache(service, model_dir, log_path)
        _append_service_log(log_path, f'启动成功: pid={process.pid}, api_url={api_url}, health_ready={ready}')
        logger.info('模型服务启动成功: id=%s, pid=%s, api_url=%s, health_ready=%s', service.id, process.pid, api_url, ready)
        return Response({'message': '模型服务启动成功', 'api_url': api_url})


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='停止模型服务')})
class ModelServiceStopAPI(ModelServiceQuerysetMixin, APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def post(self, request, pk):
        if admin_resp := self._check_admin(request):
            return admin_resp
        service = generics.get_object_or_404(self.get_queryset(), pk=pk)
        log_path = service.get_runtime_dir() / 'service.log'
        _append_service_log(log_path, f'收到停止请求: id={service.id}, pid={service.process_pid}, status={service.service_status}')
        if service.process_pid:
            try:
                _append_service_log(log_path, f'发送 SIGTERM 到进程组: pid={service.process_pid}')
                os.killpg(int(service.process_pid), signal.SIGTERM)
            except OSError as e:
                _append_service_log(log_path, f'发送 SIGTERM 失败: {e}')
                logger.warning('停止模型服务发送信号失败: id=%s, pid=%s, error=%s', service.id, service.process_pid, e)

            wait_deadline = time.time() + 3.0
            while time.time() < wait_deadline and service.is_process_alive():
                time.sleep(0.2)

            if service.is_process_alive():
                try:
                    _append_service_log(log_path, f'进程仍存活，发送 SIGKILL: pid={service.process_pid}')
                    os.killpg(int(service.process_pid), signal.SIGKILL)
                except OSError as e:
                    _append_service_log(log_path, f'发送 SIGKILL 失败: {e}')
                    logger.warning('停止模型服务强杀失败: id=%s, pid=%s, error=%s', service.id, service.process_pid, e)

        is_alive = service.is_process_alive()
        if is_alive:
            message = '模型服务停止失败，进程仍在运行'
            _append_service_log(log_path, message)
            service.mark_error(message)
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        service.mark_stopped()
        _append_service_log(log_path, '模型服务已停止')
        logger.info('模型服务停止成功: id=%s', service.id)
        return Response({'message': '模型服务已停止'})


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='测试结果')})
class ModelServiceTestConnectionAPI(ModelServiceQuerysetMixin, APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def post(self, request):
        api_url = request.data.get('api_url', '')
        ok, message = _test_service_connection(api_url)
        status_code = status.HTTP_200_OK if ok else status.HTTP_400_BAD_REQUEST
        return Response({'ok': ok, 'message': message}, status=status_code)


@extend_schema(tags=['Model Services'], responses={200: OpenApiResponse(description='运行中服务')})
class ModelServiceRunningListAPI(ModelServiceQuerysetMixin, generics.ListAPIView):
    serializer_class = ModelServiceSerializer

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset().filter(service_status=ModelServiceStatus.RUNNING)
        items = []
        for item in qs:
            item.refresh_runtime_status()
            if item.service_status == ModelServiceStatus.RUNNING:
                items.append(item)
        serializer = self.get_serializer(items, many=True)
        return Response(serializer.data)
