"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import hashlib
import logging
import os
import re
import shutil
from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime
from urllib.parse import unquote, urlparse

import ujson as json
from core import version
from core.feature_flags import flag_set
from core.utils.common import load_func
from core.utils.io import get_all_files_from_dir, get_temp_dir, path_to_open_binary_file
from django.conf import settings
from django.db import models
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils.translation import gettext_lazy as _
from label_studio_sdk.converter import Converter
from tasks.models import Annotation

logger = logging.getLogger(__name__)


ExportMixin = load_func(settings.EXPORT_MIXIN)


class Export(ExportMixin, models.Model):
    class Status(models.TextChoices):
        CREATED = 'created', _('Created')
        IN_PROGRESS = 'in_progress', _('In progress')
        FAILED = 'failed', _('Failed')
        COMPLETED = 'completed', _('Completed')

    title = models.CharField(
        _('title'),
        blank=True,
        default='',
        max_length=2048,
    )
    created_at = models.DateTimeField(
        _('created at'),
        auto_now_add=True,
        help_text='Creation time',
    )
    file = models.FileField(
        upload_to=settings.DELAYED_EXPORT_DIR,
        null=True,
    )
    md5 = models.CharField(
        _('md5 of file'),
        max_length=128,
        default='',
    )
    finished_at = models.DateTimeField(
        _('finished at'),
        help_text='Complete or fail time',
        null=True,
        default=None,
    )

    status = models.CharField(
        _('Export status'),
        max_length=64,
        choices=Status.choices,
        default=Status.CREATED,
    )
    counters = models.JSONField(
        _('Exporting meta data'),
        default=dict,
    )
    project = models.ForeignKey(
        'projects.Project',
        related_name='exports',
        on_delete=models.CASCADE,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name='+',
        on_delete=models.SET_NULL,
        null=True,
        verbose_name=_('created by'),
    )


@receiver(post_save, sender=Export)
def set_export_default_name(sender, instance, created, **kwargs):
    if created and not instance.title:
        instance.title = instance.get_default_title()
        instance.save()


class DataExport(object):
    @staticmethod
    def _normalize_export_format_for_filename(output_format):
        format_name = str(output_format or '').strip().lower()
        if not format_name:
            return 'unknown'
        # Keep filename-friendly chars only and normalize separators.
        format_name = re.sub(r'[^a-z0-9]+', '_', format_name)
        format_name = re.sub(r'_+', '_', format_name).strip('_')
        return format_name or 'unknown'

    @staticmethod
    def resolve_download_extension(output_format, content_type=None, generated_filename=None):
        """Infer download file extension from export type and generated artifact metadata."""
        _, ext = os.path.splitext(generated_filename or '')
        if ext and ext != '.':
            return ext.lower()

        content_type_lower = (content_type or '').lower()
        if 'zip' in content_type_lower:
            return '.zip'

        export_upper = str(output_format or '').upper()
        extension_by_format = {
            'JSON': '.json',
            'JSON_MIN': '.json',
            'JSONL': '.jsonl',
            'CSV': '.csv',
            'TSV': '.tsv',
            'VOC': '.xml',
            'CONLL2003': '.txt',
            'ASR_MANIFEST': '.json',
            'MD': '.zip',
        }
        if export_upper in extension_by_format:
            return extension_by_format[export_upper]
        return '.zip'

    @staticmethod
    @contextmanager
    def _suppress_expected_converter_warnings():
        converter_logger = logging.getLogger('label_studio_sdk.converter.converter')

        class _ExpectedWarningFilter(logging.Filter):
            def filter(self, record):
                message = record.getMessage() if record else ''
                return 'No annotations found for item #' not in message

        warning_filter = _ExpectedWarningFilter()
        converter_logger.addFilter(warning_filter)
        try:
            yield
        finally:
            converter_logger.removeFilter(warning_filter)

    @staticmethod
    def _extract_expected_input_specs(parsed_config):
        # return: {expected_key: set(object_types)}
        expected_specs = {}
        if not isinstance(parsed_config, dict):
            return expected_specs

        for config_item in parsed_config.values():
            inputs = config_item.get('inputs') if isinstance(config_item, dict) else None
            if not isinstance(inputs, list):
                continue
            for input_item in inputs:
                if not isinstance(input_item, dict):
                    continue
                value = input_item.get('value')
                if isinstance(value, str) and value.strip():
                    raw_value = value.strip()
                    key = raw_value[1:] if raw_value.startswith('$') else raw_value
                    if not key:
                        continue
                    object_type = str(input_item.get('type') or '').lower()
                    expected_specs.setdefault(key, set())
                    if object_type:
                        expected_specs[key].add(object_type)
        return expected_specs

    @staticmethod
    def _looks_like_media_value(value):
        if isinstance(value, str):
            lower = value.lower()
            if lower.startswith(
                ('http://', 'https://', 's3://', 'gs://', 'oss://', 'minio://', 'local-storage://', '/data/', '/files/')
            ):
                return True
            if '://' in lower or '/data/' in lower or '/files/' in lower:
                return True
            if re.search(r'\.(jpg|jpeg|png|bmp|webp|gif|tif|tiff|mp4|avi|mov|wav|mp3|flac)(\?.*)?$', lower):
                return True
        if isinstance(value, list) and value:
            first = value[0]
            return isinstance(first, str) and DataExport._looks_like_media_value(first)
        return False

    @staticmethod
    def _rewrite_local_storage_uri(value):
        if not isinstance(value, str):
            return value
        if not value.startswith('local-storage://'):
            return value
        try:
            from data_sources.local_storage_access import resolve_local_storage_path

            local_path = resolve_local_storage_path(value)
            if local_path and local_path.exists():
                return str(local_path)
        except Exception:
            logger.debug(f'Failed to resolve local-storage path for export: {value}', exc_info=True)
            return value
        return value

    @staticmethod
    def _normalize_local_storage_values(task):
        if not isinstance(task, dict):
            return
        for field in ('data', 'input'):
            data_map = task.get(field)
            if not isinstance(data_map, dict):
                continue
            for key, value in list(data_map.items()):
                if isinstance(value, list):
                    data_map[key] = [DataExport._rewrite_local_storage_uri(v) for v in value]
                else:
                    data_map[key] = DataExport._rewrite_local_storage_uri(value)

    @staticmethod
    def _pick_task_media_path(task):
        if not isinstance(task, dict):
            return None
        input_data = task.get('input') if isinstance(task.get('input'), dict) else {}
        data_data = task.get('data') if isinstance(task.get('data'), dict) else {}
        merged = dict(data_data)
        merged.update(input_data)

        preferred_keys = ('image', 'img', 'data_file', 'audio', 'video')
        for key in preferred_keys:
            value = merged.get(key)
            if isinstance(value, list) and value:
                value = value[0]
            if isinstance(value, str) and value:
                return value

        for value in merged.values():
            if isinstance(value, list) and value:
                value = value[0]
            if isinstance(value, str) and DataExport._looks_like_media_value(value):
                return value
        return None

    @staticmethod
    def _resolve_local_file_path_for_size(path_value):
        if not isinstance(path_value, str) or not path_value:
            return None
        if os.path.exists(path_value):
            return path_value
        if path_value.startswith('local-storage://'):
            try:
                from data_sources.local_storage_access import resolve_local_storage_path

                local_path = resolve_local_storage_path(path_value)
                if local_path and local_path.exists():
                    return str(local_path)
            except Exception:
                return None
        return None

    @staticmethod
    def _normalize_annotation_result_dimensions(tasks):
        from PIL import Image

        image_size_cache = {}
        for task in tasks:
            if not isinstance(task, dict):
                continue
            media_value = DataExport._pick_task_media_path(task)
            media_path = DataExport._resolve_local_file_path_for_size(media_value)
            size = None
            if media_path:
                if media_path not in image_size_cache:
                    try:
                        with Image.open(media_path) as img:
                            image_size_cache[media_path] = (int(img.width), int(img.height))
                    except Exception:
                        image_size_cache[media_path] = None
                size = image_size_cache.get(media_path)

            annotations = task.get('annotations')
            if not isinstance(annotations, list):
                continue
            for ann in annotations:
                if not isinstance(ann, dict):
                    continue
                results = ann.get('result')
                if not isinstance(results, list):
                    continue
                for result in results:
                    if not isinstance(result, dict):
                        continue
                    value = result.get('value') if isinstance(result.get('value'), dict) else None

                    if 'original_width' not in result:
                        if value and value.get('original_width') is not None:
                            result['original_width'] = value.get('original_width')
                        elif size:
                            result['original_width'] = size[0]
                    if 'original_height' not in result:
                        if value and value.get('original_height') is not None:
                            result['original_height'] = value.get('original_height')
                        elif size:
                            result['original_height'] = size[1]

                    # Keep value and top-level dimensions aligned for converters.
                    if value is not None:
                        if value.get('original_width') is None and result.get('original_width') is not None:
                            value['original_width'] = result.get('original_width')
                        if value.get('original_height') is None and result.get('original_height') is not None:
                            value['original_height'] = result.get('original_height')

        return tasks

    @staticmethod
    def _media_value_to_export_basename(value):
        """将单条媒体路径转为与数据列表一致的 basename，供 YOLO/VOC 等按文件名生成标注文件。"""
        if not isinstance(value, str) or not value.strip():
            return value
        if not DataExport._looks_like_media_value(value):
            return value
        resolved = DataExport._resolve_local_file_path_for_size(value)
        if resolved and os.path.isfile(resolved):
            return os.path.basename(resolved)
        if value.startswith('local-storage://'):
            rel = value.replace('local-storage://', '', 1).split('?', 1)[0].strip()
            return os.path.basename(rel) if rel else value
        if value.startswith(('http://', 'https://')):
            try:
                path = urlparse(value).path or ''
                base = os.path.basename(unquote(path))
                return base if base else value
            except Exception:
                return value
        if os.path.isabs(value):
            return os.path.basename(value)
        norm = value.replace('\\', '/')
        if '/' in norm:
            return os.path.basename(norm)
        return value

    @staticmethod
    def _strip_export_media_paths_to_basename_for_converter(tasks):
        """将 data/input 中的媒体字段改为 basename，与任务数据列表展示的文件名一致。

        label_studio_sdk Converter 对 YOLO 等格式通常用媒体路径最后一段作为图片/标签 stem；
        若保留完整绝对路径或深层相对路径，导出文件名会与列表不一致。
        含图导出请仍使用未 strip 的 tasks 调用 _materialize_with_images_resources。
        """
        for task in tasks:
            if not isinstance(task, dict):
                continue
            for field in ('data', 'input'):
                dm = task.get(field)
                if not isinstance(dm, dict):
                    continue
                for key, val in list(dm.items()):
                    if isinstance(val, list):
                        dm[key] = [
                            DataExport._media_value_to_export_basename(v) if isinstance(v, str) else v for v in val
                        ]
                    elif isinstance(val, str):
                        dm[key] = DataExport._media_value_to_export_basename(val)
        return tasks

    @staticmethod
    def _materialize_with_images_resources(tasks, output_dir):
        images_dir = os.path.join(output_dir, 'images')
        os.makedirs(images_dir, exist_ok=True)

        copied = 0
        existed = 0
        skipped = 0
        name_conflicts = {}
        existing_files = set(os.listdir(images_dir))
        for task in tasks:
            media_value = DataExport._pick_task_media_path(task)
            local_path = DataExport._resolve_local_file_path_for_size(media_value)
            if not local_path or not os.path.exists(local_path):
                skipped += 1
                continue

            base_name = os.path.basename(local_path)
            if not base_name:
                skipped += 1
                continue
            src_ext = os.path.splitext(base_name)[1]
            if not src_ext:
                src_ext = '.bin'

            # Avoid collisions for files sharing the same basename.
            if base_name in name_conflicts:
                name_conflicts[base_name] += 1
                task_id = task.get('id', 'unknown') if isinstance(task, dict) else 'unknown'
                target_name = f'{os.path.splitext(base_name)[0]}__{task_id}_{name_conflicts[base_name]}{src_ext}'
            else:
                name_conflicts[base_name] = 0
                target_name = base_name

            target_path = os.path.join(images_dir, target_name)
            if target_name in existing_files and os.path.exists(target_path):
                existed += 1
                continue
            try:
                shutil.copy2(local_path, target_path)
                copied += 1
                existing_files.add(target_name)
            except Exception:
                logger.debug(f'Failed to copy image for export: {local_path}', exc_info=True)
                skipped += 1

        logger.debug(
            f'WITH_IMAGES resource materialization finished: copied={copied}, existed={existed}, skipped={skipped}, images_dir={images_dir}'
        )

    @staticmethod
    def _select_best_candidate(input_data, expected_key, object_types):
        key_type = 'image'
        if any('audio' in t for t in object_types):
            key_type = 'audio'
        elif any('video' in t for t in object_types):
            key_type = 'video'

        type_keywords = {
            'image': ['image', 'img', 'photo', 'pic', 'picture'],
            'audio': ['audio', 'wav', 'mp3', 'voice', 'sound'],
            'video': ['video', 'mp4', 'movie', 'clip'],
        }

        scored = []
        for k, v in input_data.items():
            if not isinstance(k, str):
                continue
            lk = k.lower()
            score = 0
            if lk == expected_key.lower():
                score += 100
            if lk.endswith(expected_key.lower()):
                score += 80
            if expected_key.lower() in lk:
                score += 70
            if any(kw in lk for kw in type_keywords.get(key_type, [])):
                score += 60
            if DataExport._looks_like_media_value(v):
                score += 50
            if isinstance(v, (str, list)) and v:
                score += 10
            if score > 0:
                scored.append((score, k))

        if not scored and len(input_data) == 1:
            only_key = next(iter(input_data.keys()))
            return only_key if isinstance(only_key, str) else None

        if not scored:
            return None

        scored.sort(key=lambda item: item[0], reverse=True)
        top_score, top_key = scored[0]
        if top_score < 50:
            return None
        if len(scored) > 1 and scored[1][0] == top_score and top_score < 80:
            return None
        return top_key

    @staticmethod
    def _normalize_task_input_keys(tasks, parsed_config, hostname=None):
        expected_specs = DataExport._extract_expected_input_specs(parsed_config)
        if not expected_specs:
            for task in tasks:
                DataExport._normalize_local_storage_values(task)
            return tasks

        for task in tasks:
            if not isinstance(task, dict):
                continue
            DataExport._normalize_local_storage_values(task)

            input_data = task.get('input')
            if not isinstance(input_data, dict):
                data = task.get('data')
                if isinstance(data, dict):
                    input_data = dict(data)
                    task['input'] = input_data
                else:
                    continue

            task_data = task.get('data') if isinstance(task.get('data'), dict) else {}
            merged = dict(task_data)
            merged.update(input_data)

            for expected_key, object_types in expected_specs.items():
                if expected_key in input_data:
                    continue
                if expected_key in merged:
                    input_data[expected_key] = merged[expected_key]
                    continue

                candidate_key = DataExport._select_best_candidate(merged, expected_key, object_types)
                if candidate_key and candidate_key in merged:
                    input_data[expected_key] = merged[candidate_key]
                    if isinstance(task_data, dict) and expected_key not in task_data:
                        task_data[expected_key] = merged[candidate_key]
                    logger.debug(
                        f'Export key normalized for task {task.get("id", "-")}: {candidate_key} -> {expected_key}'
                    )

        return tasks

    # TODO: deprecated
    @staticmethod
    def save_export_files(project, now, get_args, data, md5, name):
        """Generate two files: meta info and result file and store them locally for logging"""
        filename_results = os.path.join(settings.EXPORT_DIR, name + '.json')
        filename_info = os.path.join(settings.EXPORT_DIR, name + '-info.json')
        annotation_number = Annotation.objects.filter(project=project).count()
        try:
            platform_version = version.get_git_version()
        except:  # noqa: E722
            platform_version = 'none'
            logger.error('Version is not detected in save_export_files()')
        info = {
            'project': {
                'title': project.title,
                'id': project.id,
                'created_at': project.created_at.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'created_by': project.created_by.email,
                'task_number': project.tasks.count(),
                'annotation_number': annotation_number,
            },
            'platform': {'version': platform_version},
            'download': {
                'GET': dict(get_args),
                'time': now.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'result_filename': filename_results,
                'md5': md5,
            },
        }

        with open(filename_results, 'w', encoding='utf-8') as f:
            f.write(data)
        with open(filename_info, 'w', encoding='utf-8') as f:
            json.dump(info, f, ensure_ascii=False)
        return filename_results

    @staticmethod
    def get_export_formats(project):
        from data_export.jsonl_export import get_jsonl_export_format_entry
        from data_export.markdown_export import get_md_export_format_entry, project_supports_md_export

        converter = Converter(config=project.get_parsed_config(), project_dir=None)
        formats = []
        supported_formats = set(converter.supported_formats)
        for format, format_info in converter.all_formats().items():
            format_info = deepcopy(format_info)
            format_info['name'] = format.name
            if format.name not in supported_formats:
                format_info['disabled'] = True
            formats.append(format_info)
        # JSONL: always available for ExportDataSerializer-based task dumps (Dingo / line-oriented).
        formats.insert(0, get_jsonl_export_format_entry())
        if project_supports_md_export(project):
            formats.insert(0, get_md_export_format_entry())
        return sorted(formats, key=lambda f: f.get('disabled', False))

    @staticmethod
    def generate_export_file(project, tasks, output_format, download_resources, get_args, hostname=None):
        """Generate export file and return it as an open file object.

        Be sure to close the file after using it, to avoid wasting disk space.
        """

        parsed_config = project.get_parsed_config()
        tasks = DataExport._normalize_task_input_keys(tasks, parsed_config, hostname=hostname)
        tasks = DataExport._normalize_annotation_result_dimensions(tasks)
        output_format_upper = str(output_format or '').upper()
        output_format_for_filename = DataExport._normalize_export_format_for_filename(output_format)
        if output_format_upper.endswith('_WITH_IMAGES'):
            download_resources = True

        if output_format_upper == 'MD':
            from data_export.markdown_export import pack_markdown_export_zip

            now = datetime.now()
            md5 = hashlib.md5(json.dumps(tasks, ensure_ascii=False).encode('utf-8')).hexdigest()  # nosec
            name = 'project-' + str(project.id) + '-at-' + now.strftime('%Y-%m-%d-%H-%M') + f'-{md5[0:8]}'
            with get_temp_dir() as tmp_dir:
                zip_path = pack_markdown_export_zip(project, tasks, tmp_dir)
                out = path_to_open_binary_file(zip_path)
                filename = f'{name}-{output_format_for_filename}.zip'
                return out, 'application/zip', filename

        if output_format_upper == 'JSONL':
            from data_export.jsonl_export import write_jsonl_to_temp_file

            now = datetime.now()
            md5 = hashlib.md5(json.dumps(tasks, ensure_ascii=False).encode('utf-8')).hexdigest()  # nosec
            name = 'project-' + str(project.id) + '-at-' + now.strftime('%Y-%m-%d-%H-%M') + f'-{md5[0:8]}'
            with get_temp_dir() as tmp_dir:
                jsonl_path = write_jsonl_to_temp_file(tasks, tmp_dir, filename=f'{name}-jsonl.jsonl')
                out = path_to_open_binary_file(jsonl_path)
                filename = f'{name}-{output_format_for_filename}.jsonl'
                return out, 'application/x-ndjson', filename

        # Converter 入参：媒体路径使用 basename，与数据列表/任务详情文件名一致（YOLO 标签 stem 等）
        tasks_for_converter = deepcopy(tasks)
        tasks_for_converter = DataExport._strip_export_media_paths_to_basename_for_converter(tasks_for_converter)

        # prepare for saving
        now = datetime.now()
        data = json.dumps(tasks_for_converter, ensure_ascii=False)
        md5 = hashlib.md5(json.dumps(data).encode('utf-8')).hexdigest()   # nosec
        name = 'project-' + str(project.id) + '-at-' + now.strftime('%Y-%m-%d-%H-%M') + f'-{md5[0:8]}'

        input_json = DataExport.save_export_files(project, now, get_args, data, md5, name)

        converter = Converter(
            config=parsed_config,
            project_dir=None,
            upload_dir=os.path.join(settings.MEDIA_ROOT, settings.UPLOAD_DIR),
            download_resources=download_resources,
            access_token=project.organization.created_by.auth_token.key,
            hostname=hostname,
        )
        with get_temp_dir() as tmp_dir:
            try:
                with DataExport._suppress_expected_converter_warnings():
                    converter.convert(input_json, tmp_dir, output_format, is_dir=False)
            except KeyError as e:
                key_name = str(e).strip("'")
                if key_name in {'image', 'audio', 'video'}:
                    raise ValueError(
                        f'导出失败：任务输入字段缺失 `{key_name}`，请检查标注模板对象字段与数据键是否一致'
                    ) from e
                raise
            if output_format_upper.endswith('_WITH_IMAGES'):
                # 复制原图仍用完整路径解析，不能用 basename 版 tasks
                DataExport._materialize_with_images_resources(tasks, tmp_dir)
            files = get_all_files_from_dir(tmp_dir)
            # if only one file is exported - no need to create archive
            if len(os.listdir(tmp_dir)) == 1:
                output_file = files[0]
                file_ext = os.path.splitext(output_file)[-1]
                if not file_ext or file_ext == '.':
                    file_ext = DataExport.resolve_download_extension(
                        output_format,
                        generated_filename=output_file,
                    )
                content_type = f'application/{file_ext.lstrip(".")}' if file_ext else 'application/octet-stream'
                out = path_to_open_binary_file(output_file)
                filename = f'{name}-{output_format_for_filename}{file_ext}'
                return out, content_type, filename

            # otherwise pack output directory into archive
            shutil.make_archive(tmp_dir, 'zip', tmp_dir)
            out = path_to_open_binary_file(os.path.abspath(tmp_dir + '.zip'))
            content_type = 'application/zip'
            filename = f'{name}-{output_format_for_filename}.zip'
            return out, content_type, filename


class ConvertedFormat(models.Model):
    class Status(models.TextChoices):
        CREATED = 'created', _('Created')
        IN_PROGRESS = 'in_progress', _('In progress')
        FAILED = 'failed', _('Failed')
        COMPLETED = 'completed', _('Completed')

    project = models.ForeignKey(
        'projects.Project',
        null=True,
        related_name='export_conversions',
        on_delete=models.CASCADE,
    )
    organization = models.ForeignKey(
        'organizations.Organization',
        null=True,
        on_delete=models.CASCADE,
        related_name='export_conversions',
    )
    export = models.ForeignKey(
        Export,
        related_name='converted_formats',
        on_delete=models.CASCADE,
        help_text='Export snapshot for this converted file',
    )
    file = models.FileField(
        upload_to=settings.DELAYED_EXPORT_DIR,
        null=True,
    )
    status = models.CharField(
        max_length=64,
        choices=Status.choices,
        default=Status.CREATED,
    )
    traceback = models.TextField(null=True, blank=True, help_text='Traceback report in case of errors')
    export_type = models.CharField(max_length=64)
    created_at = models.DateTimeField(
        _('created at'),
        null=True,
        auto_now_add=True,
        help_text='Creation time',
    )
    updated_at = models.DateTimeField(
        _('updated at'),
        null=True,
        auto_now_add=True,
        help_text='Updated time',
    )
    finished_at = models.DateTimeField(
        _('finished at'),
        help_text='Complete or fail time',
        null=True,
        default=None,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name='+',
        on_delete=models.SET_NULL,
        null=True,
        verbose_name=_('created by'),
    )

    def delete(self, *args, **kwargs):
        if flag_set('ff_back_dev_4664_remove_storage_file_on_export_delete_29032023_short'):
            if self.file:
                self.file.delete()
        super().delete(*args, **kwargs)
