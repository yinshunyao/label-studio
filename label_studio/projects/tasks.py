"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

异步任务：从数据集迁移文件到项目的标注文件列表
"""
import logging
from pathlib import Path
from typing import List, Dict, Any
from django.db import transaction
from django.conf import settings
from projects.models import Project
from datasets.models import Dataset
from tasks.models import Task
from fsm.state_manager import StateManager
from fsm.state_choices import ProjectStateChoices
from fsm.state_models import ProjectState
from core.current_request import CurrentContext
from pre_annotate.config_utils import normalize_bool
from users.models import User
from data_sources.utils import parse_structured_task_data, get_category_file_extensions
from data_sources.local_storage_access import read_file

logger = logging.getLogger(__name__)

IMAGE_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('image')}
AUDIO_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('audio')}
VIDEO_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('video')}
TIME_SERIES_FILE_EXTENSIONS = {'csv', 'tsv', 'json', 'jsonl'}
TEXT_INFO_CODE_LANGUAGE_BY_EXT = {
    'py': 'python',
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'java': 'java',
    'go': 'go',
    'rs': 'rust',
    'cpp': 'cpp',
    'c': 'c',
    'h': 'c',
    'hpp': 'cpp',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'sql': 'sql',
    'sh': 'bash',
}


def get_file_url_from_data_source(data_source, relative_path: str) -> str:
    """根据数据源类型和相对路径，生成文件的访问URL
    
    Args:
        data_source: DataSource模型实例
        relative_path: 文件的相对路径（可能已经包含 local-storage:// 前缀）
        
    Returns:
        文件的访问URL
    """
    # 如果路径已经包含 local-storage:// 前缀，直接返回（避免重复添加）
    if isinstance(relative_path, str) and relative_path.startswith('local-storage://'):
        return relative_path
    
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    if storage_type == 'local':
        # 服务器文件存储：统一使用 local-storage:// 前缀，后续由 Task.resolve_uri 转换为可访问URL
        from data_sources.local_storage_access import format_local_storage_path
        return format_local_storage_path(str(relative_path or ''))
    elif storage_type == 'client':
        # 客户端上传文件同样走本地文件协议，确保标注组件拿到 URL-like 值而不是裸相对路径
        from data_sources.local_storage_access import format_local_storage_path

        normalized = str(relative_path or '').strip()
        if normalized.startswith('local-storage://'):
            return normalized

        normalized = normalized.lstrip('/')
        data_source_id = getattr(data_source, 'id', None)
        client_prefix = f'data-sources/{data_source_id}/' if data_source_id else 'data-sources/'
        if normalized and not normalized.startswith('data-sources/'):
            normalized = f'{client_prefix}{normalized}'

        return format_local_storage_path(normalized)
    elif storage_type == 'minio':
        # MinIO存储：统一转为内部协议，后续由 Task.resolve_uri 代理到 Django 接口
        from data_sources.utils import format_minio_storage_path
        object_path = str(relative_path or '').strip()
        return format_minio_storage_path(getattr(data_source, 'id', None), object_path)
    elif storage_type == 'sftp':
        from data_sources.utils import format_sftp_storage_path
        file_path = str(relative_path or '').strip()
        return format_sftp_storage_path(getattr(data_source, 'id', None), file_path)
    elif storage_type == 'ftp':
        from data_sources.utils import format_ftp_storage_path
        file_path = str(relative_path or '').strip()
        return format_ftp_storage_path(getattr(data_source, 'id', None), file_path)
    else:
        logger.warning(f"Unsupported storage type: {storage_type}")
        return relative_path


def _normalize_file_extension(file_info: Dict[str, Any]) -> str:
    raw_ext = str(file_info.get('file_type') or '').strip().lower().lstrip('.')
    if raw_ext:
        return raw_ext
    relative_path = str(file_info.get('relative_path') or '').strip()
    return Path(relative_path).suffix.lower().lstrip('.')


def _infer_task_data_keys(file_info: Dict[str, Any], data_source) -> List[str]:
    keys: List[str] = []
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()
    category = str(getattr(data_source, 'category', '') or '').strip().lower()
    ext = _normalize_file_extension(file_info)

    # 时间序列场景：兼容模板常见变量（$csv / $timeseriesUrl）与后缀变量
    if data_structure in {'time_series', 'time_series_multi'}:
        if ext in TIME_SERIES_FILE_EXTENSIONS:
            keys.append('csv')
            keys.append('timeseriesUrl')
            keys.append(ext)
        return list(dict.fromkeys([k for k in keys if k]))

    # 媒体文件优先按后缀推断，避免 media 场景误按 category 绑定（如视频被映射成 image）。
    if data_structure == 'media':
        if ext in IMAGE_EXTENSIONS:
            return ['image']
        if ext in AUDIO_EXTENSIONS:
            return ['audio']
        if ext in VIDEO_EXTENSIONS:
            return ['video']

    if category in {'image', 'audio', 'video'}:
        keys.append(category)
        return keys

    if not ext:
        return []

    if ext in IMAGE_EXTENSIONS:
        keys.append('image')
    if ext in AUDIO_EXTENSIONS:
        keys.append('audio')
    if ext in VIDEO_EXTENSIONS:
        keys.append('video')
    return keys


def _build_text_info_task_data(file_url: str, file_info: Dict[str, Any], data_source) -> Dict[str, Any]:
    ext = _normalize_file_extension(file_info)
    render_type = 'plain_text'
    if ext in {'md', 'markdown'}:
        render_type = 'markdown'
    elif ext in TEXT_INFO_CODE_LANGUAGE_BY_EXT:
        render_type = 'code'

    task_data = {
        'data_file': file_url,
        'file_suffix': ext,
        'text_render_type': render_type,
    }

    try:
        content = read_file(file_url, mode='r')
    except Exception:
        content = ''
    if not isinstance(content, str):
        content = str(content or '')

    if content:
        task_data['text'] = content
        task_data['data_file_content'] = content
        if render_type == 'markdown':
            task_data['markdown_text'] = content
        elif render_type == 'code':
            task_data['code_text'] = content
            task_data['code_language'] = TEXT_INFO_CODE_LANGUAGE_BY_EXT.get(ext, 'text')

    return task_data


def build_task_data_from_file(project: Project, file_info: Dict[str, Any], data_source) -> Dict[str, Any]:
    """根据项目配置和文件信息，构建Task的data字段
    
    Args:
        project: Project模型实例
        file_info: 文件信息字典，包含relative_path等
        data_source: DataSource模型实例
        
    Returns:
        Task的data字段字典
    """
    relative_path = file_info.get('relative_path', '')
    file_url = get_file_url_from_data_source(data_source, relative_path)
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()

    if data_structure == 'text_info':
        return _build_text_info_task_data(file_url, file_info, data_source)
    
    # 保留 data_file 作为统一文件字段，兼容现有列表/文件名提取逻辑
    task_data = {
        'data_file': file_url
    }

    # 补齐媒体/时间序列字段，确保模板 value="$audio|$image|$video|$csv|$timeseriesUrl" 命中任务数据
    for key in _infer_task_data_keys(file_info, data_source):
        task_data[key] = file_url
    
    return task_data


def _build_task_data_batch_from_file(project: Project, file_info: Dict[str, Any], data_source) -> List[Dict[str, Any]]:
    """Return one or many task.data records from one file entry."""
    if str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured':
        parsed = parse_structured_task_data(
            file_info,
            data_source,
            storage_type=getattr(data_source, 'storage_type', ''),
        )
        if parsed:
            return parsed
        return []
    return [build_task_data_from_file(project, file_info, data_source)]


def get_files_from_dataset(dataset: Dataset) -> List[Dict[str, Any]]:
    """从数据集中获取待标注文件列表
    
    Args:
        dataset: Dataset模型实例
        
    Returns:
        文件信息列表
    """
    selected_data_items = dataset.selected_data_items or []
    data_source = dataset.data_source
    
    if not data_source:
        logger.warning(f"Dataset {dataset.id} has no data_source")
        return []
    
    files = []
    
    # 如果数据集有扫描的文件记录（DataSourceFile），优先使用
    from data_sources.models import DataSourceFile
    has_file_records = DataSourceFile.objects.filter(data_source=data_source).exists()
    
    if has_file_records:
        # 从DataSourceFile中获取文件
        for item in selected_data_items:
            relative_path = item.get('relative_path', '')
            item_type = item.get('type', 'file')
            
            if item_type == 'file' and relative_path:
                # 检查DataSourceFile中是否存在该文件
                # relative_path from selected_data_items should already be formatted
                # Try to find by the provided relative_path
                file_record = DataSourceFile.objects.filter(
                    data_source=data_source,
                    relative_path=relative_path
                ).first()
                
                # If not found and relative_path doesn't start with local-storage://,
                # try to find by matching the filename
                if not file_record and not relative_path.startswith('local-storage://'):
                    from pathlib import Path
                    filename = Path(relative_path).name
                    # Search for files that end with this filename
                    file_records = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__endswith=filename
                    )
                    if file_records.count() == 1:
                        file_record = file_records.first()
                
                if file_record:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = file_record.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type == 'client':
                            formatted_path = f"local-storage://data-sources/{data_source.id}/{formatted_path}"
                    
                    files.append({
                        'relative_path': formatted_path,
                        'file_type': file_record.file_type,
                        'type': 'file'
                    })
            elif item_type == 'directory' and relative_path:
                # 如果是目录，获取目录下的所有文件
                dir_path = relative_path.rstrip('/')
                
                # Try to find files in this directory
                if dir_path.startswith('local-storage://'):
                    # Already formatted, use as is
                    search_path = dir_path + '/' if dir_path else ''
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=search_path
                    )
                else:
                    # Not formatted, try both formatted and original
                    config = data_source.get_decrypted_config()
                    storage_type = data_source.storage_type
                    
                    if storage_type == 'local':
                        formatted_dir_path = f"local-storage://{dir_path}/"
                    elif storage_type == 'client':
                        formatted_dir_path = f"local-storage://data-sources/{data_source.id}/{dir_path}/"
                    else:
                        formatted_dir_path = f"{dir_path}/"
                    
                    # Try formatted path first
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=formatted_dir_path
                    )
                    # Also try original path for backward compatibility
                    original_dir_path = dir_path + '/' if dir_path else ''
                    dir_files_original = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=original_dir_path
                    )
                    # Combine and deduplicate
                    dir_files = (dir_files | dir_files_original).distinct()
                
                for dir_file in dir_files:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = dir_file.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type == 'client':
                            formatted_path = f"local-storage://data-sources/{data_source.id}/{formatted_path}"
                    
                    files.append({
                        'relative_path': formatted_path,
                        'file_type': dir_file.file_type,
                        'type': 'file'
                    })
    else:
        # 如果没有文件记录，直接从selected_data_items中提取
        for item in selected_data_items:
            relative_path = item.get('relative_path', '')
            item_type = item.get('type', 'file')
            
            if item_type == 'file' and relative_path:
                # 从路径中提取文件类型
                import os
                _, ext = os.path.splitext(relative_path)
                file_type = ext.lstrip('.') if ext else 'unknown'
                
                # Format path according to local file format for 'local' and 'client' storage types
                storage_type = data_source.storage_type if data_source else None
                if storage_type == 'local':
                    # For local storage, relative_path is already the full path from server_path
                    # Format: local-storage://{relative_path}
                    formatted_path = f"local-storage://{relative_path}"
                elif storage_type == 'client':
                    # For client upload, format: local-storage://data-sources/{id}/{relative_path}
                    formatted_path = f"local-storage://data-sources/{data_source.id}/{relative_path}"
                else:
                    # For other storage types, keep original path
                    formatted_path = relative_path
                
                files.append({
                    'relative_path': formatted_path,
                    'file_type': file_type,
                    'type': 'file'
                })
    
    return files


def get_files_from_data_source(data_source) -> List[Dict[str, Any]]:
    """从数据源获取待标注文件列表（任务直接关联数据源时使用）

    Args:
        data_source: DataSource 模型实例

    Returns:
        文件信息列表，格式与 get_files_from_dataset 一致
    """
    from data_sources.models import DataSourceFile

    files = []
    storage_type = data_source.storage_type
    _NETWORK_PREFIXES = {'sftp-storage://', 'ftp-storage://', 'minio-storage://'}
    file_records = DataSourceFile.objects.filter(data_source=data_source).order_by('relative_path')
    for file_record in file_records:
        formatted_path = file_record.relative_path
        already_prefixed = (
            formatted_path.startswith('local-storage://')
            or any(formatted_path.startswith(p) for p in _NETWORK_PREFIXES)
        )
        if not already_prefixed:
            if storage_type == 'local':
                formatted_path = f"local-storage://{formatted_path}"
            elif storage_type == 'client':
                formatted_path = f"local-storage://data-sources/{data_source.id}/{formatted_path}"
            elif storage_type == 'minio':
                from data_sources.utils import format_minio_storage_path
                formatted_path = format_minio_storage_path(data_source.id, formatted_path)
            elif storage_type == 'sftp':
                from data_sources.utils import format_sftp_storage_path
                formatted_path = format_sftp_storage_path(data_source.id, formatted_path)
            elif storage_type == 'ftp':
                from data_sources.utils import format_ftp_storage_path
                formatted_path = format_ftp_storage_path(data_source.id, formatted_path)
        files.append({
            'relative_path': formatted_path,
            'file_type': getattr(file_record, 'file_type', ''),
            'type': 'file'
        })
    return files


def sync_dataset_files_to_project_background(project_id: int, user_id: int):
    """异步任务：从数据集迁移文件到项目的标注文件列表
    
    Args:
        project_id: 项目ID
        user_id: 用户ID（用于状态转换）
    """
    try:
        project = Project.objects.get(id=project_id)
        user = User.objects.get(id=user_id)
        
        # 设置当前用户上下文
        CurrentContext.set_user(user)
        
        # 检查项目状态，确保只有在 STARTING 状态时才创建子任务
        # 这样可以防止在启动失败后仍然创建子任务
        # 注意：当 FSM 禁用时，StateManager.get_current_state_value 会返回 None
        # 所以我们需要直接查询 ProjectState 模型来获取状态
        is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
        if is_fsm_enabled:
            current_state = StateManager.get_current_state_value(project)
        else:
            # FSM 禁用时，直接查询 ProjectState 模型
            current_state_record = ProjectState.objects.filter(
                project_id=project_id
            ).order_by('-id').first()
            current_state = current_state_record.state if current_state_record else None
        
        if current_state != ProjectStateChoices.STARTING and current_state != 'STARTING':
            logger.warning(
                f"Project {project_id} is not in STARTING state (current: {current_state}, "
                f"is_fsm_enabled={is_fsm_enabled}), "
                f"skipping task creation to prevent duplicate tasks. "
                f"This may happen if the start operation failed and rolled back."
            )
            # 如果状态不是 STARTING，不创建子任务，直接返回
            # 这样可以避免在启动失败后仍然创建子任务
            return
        
        logger.info(
            f"Starting file sync for project {project_id} in STARTING state, "
            f"user_id={user_id}"
        )
        
        # 获取任务配置（支持 dataset_id 或 data_source_id；任务可直接关联数据源）
        config = project.task_config or project.task_config_draft or {}
        config_id = config.get('dataset_id') or config.get('data_source_id')

        if not config_id:
            logger.warning(f"Project {project_id} has no dataset_id/data_source_id in config")
            _transition_to_annotating(project, user)
            return

        data_source = None
        files = []

        # 优先按数据源解析：若配置的 id 对应数据源，则直接从数据源取文件
        from data_sources.models import DataSource
        try:
            data_source = DataSource.objects.filter(id=config_id).first()
            if data_source:
                files = get_files_from_data_source(data_source)
        except Exception as e:
            logger.warning(f"Resolving config_id {config_id} as DataSource failed: {e}")

        # 若非数据源或未取到文件，则按数据集解析（兼容旧任务）
        if not files:
            try:
                dataset = Dataset.objects.get(id=config_id)
                files = get_files_from_dataset(dataset)
                data_source = dataset.data_source
            except Dataset.DoesNotExist:
                logger.error(f"Dataset/DataSource {config_id} not found")
                _transition_to_annotating(project, user)
                return

        if not files:
            logger.warning(f"No files found for dataset/data_source {config_id}")
            _transition_to_annotating(project, user)
            return

        if not data_source:
            logger.warning(f"No data_source for config_id {config_id}")
            _transition_to_annotating(project, user)
            return
        
        # 检查项目是否已经有任务
        # 如果项目状态是 STARTING，说明是启动操作，应该清理旧任务（如果有）
        # 这样可以避免在启动失败后重复创建任务
        # 注意：由于前面已经检查了状态必须是 STARTING，所以这里可以直接清理旧任务
        existing_tasks_count = Task.objects.filter(project=project).count()
        if existing_tasks_count > 0:
            logger.warning(
                f"Project {project_id} already has {existing_tasks_count} tasks in STARTING state. "
                f"Deleting existing tasks before creating new ones to prevent duplicates."
            )
            # 删除现有任务，避免重复创建
            deleted_count = Task.objects.filter(project=project).delete()[0]
            logger.info(f"Deleted {deleted_count} existing tasks for project {project_id}")
        
        # 标注员数量（标注重叠）：优先使用 task_config.annotator_count_per_task，与启动任务时一致
        overlap_value = config.get('annotator_count_per_task')
        if overlap_value is None:
            overlap_value = getattr(project, 'maximum_annotations', 1)
        overlap_value = max(1, min(3, int(overlap_value)))
        
        # 批量创建Task对象
        tasks_to_create = []
        batch_size = 1000  # 每批创建1000个任务
        created_task_total = 0
        
        for file_info in files:
            try:
                task_data_batch = _build_task_data_batch_from_file(project, file_info, data_source)
                if not task_data_batch:
                    continue

                for task_data in task_data_batch:
                    # 创建Task对象（不保存，先收集）
                    task = Task(
                        data=task_data,
                        project=project,
                        overlap=overlap_value,
                        is_labeled=False,
                        total_predictions=0,
                        total_annotations=0,
                        cancelled_annotations=0,
                        allow_skip=project.show_skip_button,
                    )
                    tasks_to_create.append(task)
                    created_task_total += 1
                
                # 批量创建
                if len(tasks_to_create) >= batch_size:
                    Task.objects.bulk_create(tasks_to_create, ignore_conflicts=True)
                    logger.info(f"Created {len(tasks_to_create)} tasks for project {project_id}")
                    tasks_to_create = []
                    
            except Exception as e:
                logger.error(f"Failed to create task for file {file_info.get('relative_path', '')}: {e}", exc_info=True)
                continue
        
        # 创建剩余的任务
        if tasks_to_create:
            Task.objects.bulk_create(tasks_to_create, ignore_conflicts=True)
            logger.info(f"Created {len(tasks_to_create)} tasks for project {project_id}")
        
        logger.info(
            f"Successfully synced files from dataset/data_source {config_id} to project {project_id}, "
            f"source_files={len(files)}, created_tasks={created_task_total}"
        )
        
        # 检查是否开启预标注
        if _should_pre_annotate(project):
            _transition_to_pre_annotating(project, user)
        else:
            # 未开启预标注，直接转换状态为ANNOTATING
            _transition_to_annotating(project, user)
        
    except Project.DoesNotExist:
        logger.error(f"Project {project_id} not found")
    except User.DoesNotExist:
        logger.error(f"User {user_id} not found")
    except Exception as e:
        logger.error(f"Failed to sync dataset files to project {project_id}: {e}", exc_info=True)
        # 即使失败，也尝试转换状态为ANNOTATING，避免任务卡在STARTING状态
        try:
            project = Project.objects.get(id=project_id)
            user = User.objects.get(id=user_id)
            CurrentContext.set_user(user)
            _transition_to_annotating(project, user)
        except Exception as e2:
            logger.error(f"Failed to transition to ANNOTATING after error: {e2}", exc_info=True)


def _transition_to_annotating(project: Project, user: User):
    """将项目状态转换为ANNOTATING"""
    try:
        is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
        
        if not is_fsm_enabled:
            # FSM未启用，直接创建状态记录
            ProjectState.objects.create(
                project=project,
                state=ProjectStateChoices.ANNOTATING,
                previous_state=ProjectStateChoices.STARTING,
                transition_name='task_started_async',
                triggered_by=user,
                context_data={},
                reason='异步文件迁移完成，任务启动',
                organization_id=user.active_organization_id,
                created_by_id=project.created_by_id if project.created_by_id else None,
            )
        else:
            # FSM已启用，使用transition_state
            StateManager.transition_state(
                entity=project,
                new_state=ProjectStateChoices.ANNOTATING,
                transition_name='task_started_async',
                user=user,
                organization_id=user.active_organization_id,
                reason='异步文件迁移完成，任务启动',
                force_state_record=True
            )
        
        # 同步更新 project_status 字段
        from projects.choices import ProjectStatusChoices
        project.project_status = ProjectStatusChoices.ANNOTATING
        project.save(update_fields=['project_status'])
        logger.info(f"Project {project.id} project_status updated to ANNOTATING")
        
        # 清除缓存
        from fsm.state_manager import get_fsm_cache
        cache_key = StateManager.get_cache_key(project)
        fsm_cache = get_fsm_cache()
        fsm_cache.delete(cache_key)
        
        logger.info(f"Project {project.id} state transitioned to ANNOTATING")
        
    except Exception as e:
        logger.error(f"Failed to transition project {project.id} to ANNOTATING: {e}", exc_info=True)


def _should_pre_annotate(project: Project) -> bool:
    """判断项目是否需要进行预标注"""
    task_config = project.task_config or {}
    return normalize_bool(task_config.get('preannotation_enabled'), default=False)


def _transition_to_pre_annotating(project: Project, user: User):
    """
    将项目状态转换为预标注状态。
    
    步骤：
    1. 验证预标注配置和已保存提示词
    2. 将所有子任务的 pre_annotate_status 设置为 pending
    3. 更新项目状态为"预标注"
    4. 通知预标注服务开始处理
    """
    from pre_annotate.prompt_generator import validate_pre_annotate_config
    from tasks.choices import PreAnnotateStatusChoices
    
    try:
        # 1. 验证预标注配置
        error = validate_pre_annotate_config(project)
        if error:
            logger.error(f"[预标注] 项目 {project.id} 预标注配置验证失败: {error}")
            # 配置不完整，直接进入标注中状态
            _transition_to_annotating(project, user)
            return
        
        # 2. 启动阶段不再生成提示词；仅在启用大模型时要求已保存提示词
        task_config = project.task_config or {}
        llm_enabled = normalize_bool(task_config.get('preannotation_llm_enabled'), default=True)
        if llm_enabled and not (project.pre_annotate_system_prompt or '').strip():
            logger.error(f"[预标注] 项目 {project.id} 启用了大模型但未找到已保存的系统提示词，回退到标注中状态")
            _transition_to_annotating(project, user)
            return
        
        # 3. 将所有子任务的 pre_annotate_status 设置为 pending
        updated_count = Task.objects.filter(
            project_id=project.id,
        ).update(
            pre_annotate_status=PreAnnotateStatusChoices.PENDING,
        )
        logger.info(f"[预标注] 项目 {project.id} 已设置 {updated_count} 个子任务为待预标注")
        
        # 4. 更新项目状态为预标注
        from projects.choices import ProjectStatusChoices
        project.project_status = ProjectStatusChoices.PRE_ANNOTATING
        project.save(update_fields=['project_status'])
        
        # 5. 更新 FSM 状态
        try:
            is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
            
            if not is_fsm_enabled:
                ProjectState.objects.create(
                    project=project,
                    state=ProjectStateChoices.PRE_ANNOTATING,
                    previous_state=ProjectStateChoices.STARTING,
                    transition_name='task_pre_annotating',
                    triggered_by=user,
                    context_data={},
                    reason='异步文件迁移完成，进入预标注状态',
                    organization_id=user.active_organization_id,
                    created_by_id=project.created_by_id if project.created_by_id else None,
                )
            else:
                StateManager.transition_state(
                    entity=project,
                    new_state=ProjectStateChoices.PRE_ANNOTATING,
                    transition_name='task_pre_annotating',
                    user=user,
                    organization_id=user.active_organization_id,
                    reason='异步文件迁移完成，进入预标注状态',
                    force_state_record=True,
                )
            
            # 清除缓存
            from fsm.state_manager import get_fsm_cache
            cache_key = StateManager.get_cache_key(project)
            fsm_cache = get_fsm_cache()
            fsm_cache.delete(cache_key)
            
        except Exception as e:
            logger.error(f"[预标注] 项目 {project.id} FSM 状态转换失败: {e}", exc_info=True)
        
        logger.info(f"[预标注] 项目 {project.id} 状态已切换为预标注")
        
        # 6. 通知预标注服务
        try:
            from pre_annotate.service import notify_new_project
            notify_new_project(project.id)
        except Exception as e:
            logger.warning(f"[预标注] 通知预标注服务失败（服务可能未启动，将在下次轮询时处理）: {e}")
        
    except Exception as e:
        logger.error(f"[预标注] 项目 {project.id} 进入预标注状态失败: {e}", exc_info=True)
        # 异常时回退到标注中状态
        _transition_to_annotating(project, user)
