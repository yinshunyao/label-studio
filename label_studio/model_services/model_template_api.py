import logging
import tempfile
from pathlib import Path

from core.permissions import ViewClassPermission, all_permissions
from django.conf import settings
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .api import ML_BACKEND_EXAMPLES_ROOT, _discover_builtin_models, _is_admin_user
from .example_template_install import normalize_template_id
from .model_template_registry import (
    create_template_from_archive,
    delete_template,
    get_template,
    list_templates,
    register_uploaded_template,
    replace_example_template,
    update_template_metadata,
)

logger = logging.getLogger(__name__)


def _save_uploaded_archive(archive) -> Path:
    if archive is None:
        raise ValidationError({'archive': '请上传压缩包（.zip / .tar.gz / .tgz）'})
    original_name = (getattr(archive, 'name', '') or '').lower()
    if not any(original_name.endswith(ext) for ext in ('.zip', '.tar.gz', '.tgz', '.gz')):
        raise ValidationError({'archive': '仅支持 .zip、.tar.gz、.tgz 格式'})

    suffix = '.zip'
    if original_name.endswith('.tar.gz'):
        suffix = '.tar.gz'
    elif original_name.endswith('.tgz'):
        suffix = '.tgz'

    max_bytes = getattr(settings, 'MODEL_SERVICE_TEMPLATE_MAX_BYTES', 100 * 1024 * 1024)
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        temp_path = Path(tmp.name)
        total = 0
        for chunk in archive.chunks():
            total += len(chunk)
            if total > max_bytes:
                temp_path.unlink(missing_ok=True)
                raise ValidationError({'archive': f'压缩包超过大小上限（{max_bytes // (1024 * 1024)}MB）'})
            tmp.write(chunk)
    return temp_path


def _check_template_admin(request):
    if not _is_admin_user(request.user):
        return Response({'error': '仅管理员可操作模型模板管理'}, status=status.HTTP_403_FORBIDDEN)
    return None


@extend_schema(tags=['Model Templates'], responses={200: OpenApiResponse(description='模型模板列表')})
class ModelTemplateListCreateAPI(APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view, POST=all_permissions.projects_change)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get(self, request):
        if resp := _check_template_admin(request):
            return resp
        items = list_templates(ML_BACKEND_EXAMPLES_ROOT, _discover_builtin_models)
        return Response({'results': items, 'count': len(items)})

    def post(self, request):
        if resp := _check_template_admin(request):
            return resp

        archive = request.FILES.get('archive')
        template_id = request.data.get('template_id', '')
        display_name = request.data.get('display_name', '')
        description = request.data.get('description', '')

        temp_path = None
        try:
            temp_path = _save_uploaded_archive(archive)
            target_dir = create_template_from_archive(
                ML_BACKEND_EXAMPLES_ROOT,
                template_id,
                temp_path,
                display_name=display_name,
                description=description,
                user_id=getattr(request.user, 'id', None),
            )
        finally:
            if temp_path is not None:
                temp_path.unlink(missing_ok=True)

        template_id = normalize_template_id(template_id)
        item = get_template(ML_BACKEND_EXAMPLES_ROOT, template_id, _discover_builtin_models)
        logger.info('已创建模型模板: template_id=%s path=%s user=%s', template_id, target_dir, request.user.id)
        return Response(
            {
                **item,
                'message': '模板安装成功',
            },
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=['Model Templates'], responses={200: OpenApiResponse(description='模型模板详情')})
class ModelTemplateDetailAPI(APIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        PATCH=all_permissions.projects_change,
        DELETE=all_permissions.projects_change,
    )
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get(self, request, template_id):
        if resp := _check_template_admin(request):
            return resp
        item = get_template(ML_BACKEND_EXAMPLES_ROOT, template_id, _discover_builtin_models)
        return Response(item)

    def patch(self, request, template_id):
        if resp := _check_template_admin(request):
            return resp

        archive = request.FILES.get('archive')
        display_name = request.data.get('display_name')
        description = request.data.get('description')

        has_meta = display_name is not None or description is not None
        if not archive and not has_meta:
            raise ValidationError({'detail': '请提供 display_name / description 或上传新的压缩包'})

        temp_path = None
        try:
            if has_meta:
                update_template_metadata(
                    ML_BACKEND_EXAMPLES_ROOT,
                    template_id,
                    display_name=display_name if display_name is not None else None,
                    description=description if description is not None else None,
                )
            if archive:
                temp_path = _save_uploaded_archive(archive)
                replace_example_template(ML_BACKEND_EXAMPLES_ROOT, template_id, temp_path)
                register_uploaded_template(
                    ML_BACKEND_EXAMPLES_ROOT,
                    normalize_template_id(template_id),
                    display_name=str(display_name or '').strip(),
                    description=str(description or '').strip(),
                    user_id=getattr(request.user, 'id', None),
                )
        finally:
            if temp_path is not None:
                temp_path.unlink(missing_ok=True)

        item = get_template(ML_BACKEND_EXAMPLES_ROOT, template_id, _discover_builtin_models)
        logger.info('已更新模型模板: template_id=%s user=%s', normalize_template_id(template_id), request.user.id)
        return Response({**item, 'message': '模板已更新'})

    def delete(self, request, template_id):
        if resp := _check_template_admin(request):
            return resp
        delete_template(ML_BACKEND_EXAMPLES_ROOT, template_id)
        logger.info('已删除模型模板: template_id=%s user=%s', normalize_template_id(template_id), request.user.id)
        return Response({'message': '模板已删除', 'template_id': normalize_template_id(template_id)})
