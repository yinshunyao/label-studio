"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import csv
import io
import logging
import mimetypes
import os
from urllib.parse import urlparse

try:
    import ujson as json
except:  # noqa: E722
    import json

from core.label_config import extract_json_value_type_fields
from core.utils.common import timeit
from core.utils.io import ssrf_safe_get, json_load
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.exceptions import ValidationError

from .models import FileUpload

logger = logging.getLogger(__name__)
csv.field_size_limit(131072 * 10)


def is_binary(f):
    return isinstance(f, (io.RawIOBase, io.BufferedIOBase))


def csv_generate_header(file):
    """Generate column names for headless csv file"""
    file.seek(0)
    names = []
    line = file.readline()

    num_columns = len(line.split(b',' if isinstance(line, bytes) else ','))
    for i in range(num_columns):
        names.append('column' + str(i + 1))
    file.seek(0)
    return names


def check_max_task_number(tasks):
    # max tasks
    if len(tasks) > settings.TASKS_MAX_NUMBER:
        raise ValidationError(
            f'Maximum task number is {settings.TASKS_MAX_NUMBER}, ' f'current task number is {len(tasks)}'
        )


def expand_json_file_fields(tasks, project):
    """Expand JSON file paths: read JSON files and extract fields to task data
    
    When a field in task data has valueType="json" in label config and the value
    is a file path, this function reads the JSON file and extracts all fields
    from it into the task data.
    
    Args:
        tasks: List of task dictionaries
        project: Project instance
        
    Returns:
        List of task dictionaries with expanded JSON fields
    """
    if not tasks or not project.label_config:
        return tasks
    
    # Extract fields with valueType="json" from label config
    json_fields = extract_json_value_type_fields(project.label_config)
    
    if not json_fields:
        return tasks
    
    logger.debug(f'Found JSON valueType fields: {json_fields}')
    
    expanded_tasks = []
    for task in tasks:
        task_data = task.get('data', task) if isinstance(task, dict) else task
        
        if not isinstance(task_data, dict):
            expanded_tasks.append(task)
            continue
        
        # Create a copy to avoid modifying original
        expanded_task_data = task_data.copy()
        
        # Process each JSON field
        for field_name, tag_name in json_fields.items():
            if field_name not in expanded_task_data:
                continue
            
            field_value = expanded_task_data[field_name]
            
            # Check if value is a file path (string and looks like a path/URL)
            if not isinstance(field_value, str):
                continue
            
            # Skip if it's already a full URL (http/https)
            if field_value.startswith(('http://', 'https://')):
                continue
            
            # Extract relative path from API URL format: /api/data-sources/local-storage/preview/?path=xxx
            relative_path = None
            if '/api/data-sources/local-storage/preview' in field_value:
                from urllib.parse import urlparse, parse_qs
                try:
                    parsed = urlparse(field_value)
                    query_params = parse_qs(parsed.query)
                    if 'path' in query_params:
                        relative_path = query_params['path'][0]
                        logger.debug(f'Extracted relative path from API URL: {relative_path}')
                except Exception as e:
                    logger.warning(f'Failed to parse API URL {field_value}: {e}')
            
            # Try to determine if it's a file path and locate the file
            file_path = None
            
            # 1. If we extracted a relative path from API URL, use DATA_ROOT_DIR
            if relative_path:
                try:
                    from django.conf import settings
                    from pathlib import Path
                    data_root = getattr(settings, 'DATA_ROOT_DIR', None)
                    if data_root:
                        data_root = Path(data_root).resolve()
                        full_path = (data_root / relative_path).resolve()
                        # Security check: ensure path is under data_root
                        if str(full_path).startswith(str(data_root)) and os.path.exists(full_path):
                            file_path = str(full_path)
                            logger.debug(f'Resolved API URL to file path: {file_path}')
                except Exception as e:
                    logger.warning(f'Failed to resolve relative path {relative_path} from DATA_ROOT_DIR: {e}')
            
            # 2. Check if it's an absolute file path
            if not file_path and os.path.isabs(field_value) and os.path.exists(field_value):
                file_path = field_value
            # 3. Check if it's a relative path in uploaded files directory
            elif not file_path and not field_value.startswith(('data:', 'file://')):
                # Try multiple possible locations
                possible_paths = [
                    # Relative to MEDIA_ROOT/upload
                    os.path.join(settings.MEDIA_ROOT, 'upload', field_value),
                    # Relative to MEDIA_ROOT
                    os.path.join(settings.MEDIA_ROOT, field_value),
                    # Relative to current directory
                    os.path.abspath(field_value),
                    # Try to find in FileUpload records
                    None,  # Will be handled separately
                ]
                
                for potential_path in possible_paths:
                    if potential_path and os.path.exists(potential_path):
                        file_path = potential_path
                        break
                
                # If still not found, try to find via FileUpload model
                if not file_path:
                    try:
                        from data_import.models import FileUpload
                        # Try to match by filename
                        filename = os.path.basename(field_value)
                        file_upload = FileUpload.objects.filter(
                            project=project,
                            file__endswith=filename
                        ).first()
                        
                        if file_upload and file_upload.file:
                            file_path = file_upload.file.path if hasattr(file_upload.file, 'path') else None
                            if file_path and not os.path.exists(file_path):
                                file_path = None
                    except Exception as e:
                        logger.debug(f'Error looking up FileUpload for {field_value}: {e}')
            
            if not file_path or not os.path.exists(file_path):
                continue
            
            # Read JSON file
            try:
                json_data = json_load(file_path)
                
                if isinstance(json_data, dict):
                    # Extract all fields from JSON to task data
                    for key, value in json_data.items():
                        # Always add new fields
                        if key not in expanded_task_data:
                            expanded_task_data[key] = value
                        # For the field that pointed to the JSON file, replace path with JSON object
                        elif key == field_name:
                            expanded_task_data[key] = value
                    
                    logger.debug(f'Expanded JSON fields from {file_path} for field {field_name}: extracted {list(json_data.keys())}')
            except Exception as e:
                logger.warning(f'Failed to read JSON file {file_path} for field {field_name}: {e}')
                # Continue without expansion if file can't be read
        
        # Update task with expanded data
        if isinstance(task, dict):
            if 'data' in task:
                task['data'] = expanded_task_data
            else:
                # Task data is at root level
                task.update(expanded_task_data)
        else:
            # Task is just the data dict
            task = expanded_task_data
        
        expanded_tasks.append(task)
    
    return expanded_tasks


def check_tasks_max_file_size(value):
    if value >= settings.TASKS_MAX_FILE_SIZE:
        raise ValidationError(
            f'Maximum total size of all files is {settings.TASKS_MAX_FILE_SIZE} bytes, '
            f'current size is {value} bytes'
        )


def check_extensions(files):
    for filename, file_obj in files.items():
        _, ext = os.path.splitext(file_obj.name)
        if ext.lower() not in settings.SUPPORTED_EXTENSIONS:
            raise ValidationError(f'{ext} extension is not supported')


def check_request_files_size(files):
    total = sum([file.size for _, file in files.items()])

    check_tasks_max_file_size(total)


def create_file_upload(user, project, file):
    instance = FileUpload(user=user, project=project, file=file)
    if settings.SVG_SECURITY_CLEANUP:
        content_type, encoding = mimetypes.guess_type(str(instance.file.name))
        if content_type in ['image/svg+xml']:
            clean_xml = allowlist_svg(instance.file.read().decode())
            instance.file.seek(0)
            instance.file.write(clean_xml.encode())
            instance.file.truncate()
    instance.save()
    return instance


def allowlist_svg(dirty_xml):
    """Filter out malicious/harmful content from SVG files
    by defining allowed tags
    """
    from lxml.html import clean

    allow_tags = [
        'xml',
        'svg',
        'circle',
        'ellipse',
        'line',
        'path',
        'polygon',
        'vector',
        'rect',
    ]

    cleaner = clean.Cleaner(
        allow_tags=allow_tags,
        style=True,
        links=True,
        add_nofollow=False,
        page_structure=True,
        safe_attrs_only=False,
        remove_unknown_tags=False,
    )

    clean_xml = cleaner.clean_html(dirty_xml)
    return clean_xml


def str_to_json(data):
    try:
        json_acceptable_string = data.replace("'", '"')
        return json.loads(json_acceptable_string)
    except ValueError:
        return None


def tasks_from_url(file_upload_ids, project, user, url, could_be_tasks_list):
    """Download file using URL and read tasks from it"""
    # process URL with tasks
    try:
        filename = url.rsplit('/', 1)[-1]

        response = ssrf_safe_get(
            url, verify=project.organization.should_verify_ssl_certs(), stream=True, headers={'Accept-Encoding': None}
        )

        # Try to get filename from resolved URL after redirects
        resolved_url = response.url if hasattr(response, 'url') else url
        if resolved_url != url:
            # Parse filename from the resolved URL after redirect
            from urllib.parse import unquote, urlparse

            parsed_url = urlparse(resolved_url)
            path = unquote(parsed_url.path)
            resolved_filename = path.rsplit('/', 1)[-1]
            # Remove query parameters
            if '?' in resolved_filename:
                resolved_filename = resolved_filename.split('?')[0]
            _, resolved_ext = os.path.splitext(resolved_filename)
            filename = resolved_filename

        # Check file extension
        _, ext = os.path.splitext(filename)
        if ext and ext.lower() not in settings.SUPPORTED_EXTENSIONS:
            raise ValidationError(f'{ext} extension is not supported')

        # Check file size before downloading
        content_length = response.headers.get('content-length')
        if content_length:
            check_tasks_max_file_size(int(content_length))

        file_content = response.content
        file_upload = create_file_upload(user, project, SimpleUploadedFile(filename, file_content))
        if file_upload.format_could_be_tasks_list:
            could_be_tasks_list = True
        file_upload_ids.append(file_upload.id)
        tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(project, file_upload_ids)

    except ValidationError as e:
        raise e
    except Exception as e:
        raise ValidationError(str(e))
    return data_keys, found_formats, tasks, file_upload_ids, could_be_tasks_list


@timeit
def create_file_uploads(user, project, FILES):
    could_be_tasks_list = False
    file_upload_ids = []
    check_request_files_size(FILES)
    check_extensions(FILES)
    for _, file in FILES.items():
        file_upload = create_file_upload(user, project, file)
        if file_upload.format_could_be_tasks_list:
            could_be_tasks_list = True
        file_upload_ids.append(file_upload.id)

    logger.debug(f'created file uploads: {file_upload_ids} could_be_tasks_list: {could_be_tasks_list}')
    return file_upload_ids, could_be_tasks_list


def load_tasks_for_async_import(project_import, user):
    """Load tasks from different types of request.data / request.files saved in project_import model"""
    file_upload_ids, found_formats, data_keys = [], [], set()

    if project_import.file_upload_ids:
        file_upload_ids = project_import.file_upload_ids
        tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(
            project_import.project, file_upload_ids
        )

    # take tasks from url address
    elif project_import.url:
        url = project_import.url
        # try to load json with task or tasks from url as string
        json_data = str_to_json(url)
        if json_data:
            file_upload = create_file_upload(
                user,
                project_import.project,
                SimpleUploadedFile('inplace.json', url.encode()),
            )
            file_upload_ids.append(file_upload.id)
            tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(
                project_import.project, file_upload_ids
            )

        # download file using url and read tasks from it
        else:
            could_be_tasks_list = False
            (
                data_keys,
                found_formats,
                tasks,
                file_upload_ids,
                could_be_tasks_list,
            ) = tasks_from_url(file_upload_ids, project_import.project, user, url, could_be_tasks_list)
            if could_be_tasks_list:
                project_import.could_be_tasks_list = True
                project_import.save(update_fields=['could_be_tasks_list'])

    elif project_import.tasks:
        tasks = project_import.tasks

    # check is data root is list
    if not isinstance(tasks, list):
        raise ValidationError('load_tasks: Data root must be list')

    # empty tasks error
    if not tasks:
        raise ValidationError('load_tasks: No tasks added')

    check_max_task_number(tasks)
    return tasks, file_upload_ids, found_formats, list(data_keys)


def load_tasks_for_async_import_streaming(project_import, user, batch_size=1000):
    """Load tasks from different types of request.data / request.files saved in project_import model,
    yielding tasks in batches to reduce memory usage"""
    from django.conf import settings

    if not batch_size:
        batch_size = settings.IMPORT_BATCH_SIZE

    all_file_upload_ids = []
    all_found_formats = {}
    all_data_keys = set()

    if project_import.file_upload_ids:
        file_upload_ids = project_import.file_upload_ids
        all_file_upload_ids = file_upload_ids.copy()

        for batch_tasks, batch_formats, batch_data_keys in FileUpload.load_tasks_from_uploaded_files_streaming(
            project_import.project, file_upload_ids, batch_size=batch_size
        ):
            all_found_formats.update(batch_formats)
            all_data_keys.update(batch_data_keys)

            # Validate each batch
            if not isinstance(batch_tasks, list):
                raise ValidationError('load_tasks: Data root must be list')
            if not batch_tasks:
                continue  # Skip empty batches

            check_max_task_number(batch_tasks)
            
            # Process JSON file paths: extract fields from JSON files when valueType="json"
            batch_tasks = expand_json_file_fields(batch_tasks, project_import.project)
            
            yield batch_tasks, file_upload_ids, batch_formats, list(batch_data_keys)

    elif project_import.url:
        # For URL imports, we still need to load everything at once
        # since we don't have streaming support for URL-based imports yet
        url = project_import.url
        file_upload_ids, found_formats, data_keys = [], [], set()

        # try to load json with task or tasks from url as string
        json_data = str_to_json(url)
        if json_data:
            file_upload = create_file_upload(
                user,
                project_import.project,
                SimpleUploadedFile('inplace.json', url.encode()),
            )
            file_upload_ids.append(file_upload.id)
            tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(
                project_import.project, file_upload_ids
            )
        else:
            could_be_tasks_list = False
            (
                data_keys,
                found_formats,
                tasks,
                file_upload_ids,
                could_be_tasks_list,
            ) = tasks_from_url(file_upload_ids, project_import.project, user, url, could_be_tasks_list)
            if could_be_tasks_list:
                project_import.could_be_tasks_list = True
                project_import.save(update_fields=['could_be_tasks_list'])

        if not isinstance(tasks, list):
            raise ValidationError('load_tasks: Data root must be list')
        if not tasks:
            raise ValidationError('load_tasks: No tasks added')

        check_max_task_number(tasks)

        all_file_upload_ids = file_upload_ids.copy()
        all_found_formats = found_formats.copy()
        all_data_keys = data_keys.copy()

        for i in range(0, len(tasks), batch_size):
            batch_tasks = tasks[i : i + batch_size]
            yield batch_tasks, file_upload_ids, found_formats, list(data_keys)

    elif project_import.tasks:
        tasks = project_import.tasks

        if not isinstance(tasks, list):
            raise ValidationError('load_tasks: Data root must be list')
        if not tasks:
            raise ValidationError('load_tasks: No tasks added')

        check_max_task_number(tasks)

        for i in range(0, len(tasks), batch_size):
            batch_tasks = tasks[i : i + batch_size]
            yield batch_tasks, [], {}, []

    else:
        raise ValidationError('load_tasks: No tasks added')

    return all_file_upload_ids, all_found_formats, list(all_data_keys)


def load_tasks(request, project):
    """Load tasks from different types of request.data / request.files"""
    file_upload_ids, found_formats, data_keys = [], [], set()
    could_be_tasks_list = False

    # take tasks from request FILES
    if len(request.FILES):
        check_request_files_size(request.FILES)
        check_extensions(request.FILES)
        for filename, file in request.FILES.items():
            file_upload = create_file_upload(request.user, project, file)
            if file_upload.format_could_be_tasks_list:
                could_be_tasks_list = True
            file_upload_ids.append(file_upload.id)
        tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(project, file_upload_ids)

    # take tasks from url address
    elif 'application/x-www-form-urlencoded' in request.content_type:
        # empty url
        url = request.data.get('url')
        if not url:
            raise ValidationError('"url" is not found in request data')

        # try to load json with task or tasks from url as string
        json_data = str_to_json(url)
        if json_data:
            file_upload = create_file_upload(request.user, project, SimpleUploadedFile('inplace.json', url.encode()))
            file_upload_ids.append(file_upload.id)
            tasks, found_formats, data_keys = FileUpload.load_tasks_from_uploaded_files(project, file_upload_ids)

        # download file using url and read tasks from it
        else:
            (
                data_keys,
                found_formats,
                tasks,
                file_upload_ids,
                could_be_tasks_list,
            ) = tasks_from_url(file_upload_ids, project, request.user, url, could_be_tasks_list)

    # take one task from request DATA
    elif 'application/json' in request.content_type and isinstance(request.data, dict):
        tasks = [request.data]

    # take many tasks from request DATA
    elif 'application/json' in request.content_type and isinstance(request.data, list):
        tasks = request.data

    # incorrect data source
    else:
        raise ValidationError('load_tasks: No data found in DATA or in FILES')

    # check is data root is list
    if not isinstance(tasks, list):
        raise ValidationError('load_tasks: Data root must be list')

    # empty tasks error
    if not tasks:
        raise ValidationError('load_tasks: No tasks added')

    check_max_task_number(tasks)
    
    # Process JSON file paths: extract fields from JSON files when valueType="json"
    tasks = expand_json_file_fields(tasks, project)
    
    return tasks, file_upload_ids, could_be_tasks_list, found_formats, list(data_keys)
