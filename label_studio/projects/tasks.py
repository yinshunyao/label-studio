"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

异步任务：从数据集迁移文件到项目的标注文件列表
"""
import logging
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
from users.models import User

logger = logging.getLogger(__name__)


def get_file_url_from_data_source(data_source, relative_path: str) -> str:
    """根据数据源类型和相对路径，生成文件的访问URL
    
    Args:
        data_source: DataSource模型实例
        relative_path: 文件的相对路径
        
    Returns:
        文件的访问URL
    """
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    if storage_type == 'local':
        # 服务器文件存储：使用特殊格式的URL，标识这是本地存储的相对路径
        # 格式：local-storage://relative_path
        # 这样在Task.resolve_uri中可以识别并转换为API URL
        return f"local-storage://{relative_path}"
    elif storage_type == 'minio':
        # MinIO存储：构建MinIO的访问URL
        endpoint = config.get('endpoint', '').replace('http://', '').replace('https://', '')
        bucket_name = config.get('bucket_name', '')
        use_secure = config.get('endpoint', '').startswith('https://')
        protocol = 'https' if use_secure else 'http'
        return f"{protocol}://{endpoint}/{bucket_name}/{relative_path}"
    elif storage_type == 'sftp':
        # SFTP存储：返回相对路径，需要通过SFTP API访问
        return relative_path
    else:
        logger.warning(f"Unsupported storage type: {storage_type}")
        return relative_path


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
    
    # 根据项目的label_config，确定data字段的结构
    # 这里需要根据项目的data_types来确定字段名
    # 例如：如果data_types包含'image'，则使用'image'字段
    data_types = project.data_types or {}
    
    task_data = {}
    
    # 根据数据类型构建data字段
    if 'image' in data_types:
        task_data['image'] = file_url
    elif 'audio' in data_types:
        task_data['audio'] = file_url
    elif 'video' in data_types:
        task_data['video'] = file_url
    elif 'text' in data_types:
        # 文本类型可能需要读取文件内容
        task_data['text'] = file_url
    else:
        # 默认使用第一个数据类型
        if data_types:
            first_type = list(data_types.keys())[0]
            task_data[first_type] = file_url
        else:
            # 如果没有配置数据类型，使用默认字段
            task_data['data'] = file_url
    
    return task_data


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
                file_record = DataSourceFile.objects.filter(
                    data_source=data_source,
                    relative_path=relative_path
                ).first()
                
                if file_record:
                    files.append({
                        'relative_path': relative_path,
                        'file_type': file_record.file_type,
                        'type': 'file'
                    })
            elif item_type == 'directory' and relative_path:
                # 如果是目录，获取目录下的所有文件
                dir_files = DataSourceFile.objects.filter(
                    data_source=data_source,
                    relative_path__startswith=relative_path
                )
                for dir_file in dir_files:
                    files.append({
                        'relative_path': dir_file.relative_path,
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
                
                files.append({
                    'relative_path': relative_path,
                    'file_type': file_type,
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
        
        # 获取任务配置
        config = project.task_config or project.task_config_draft or {}
        dataset_id = config.get('dataset_id') or config.get('data_source_id')
        
        if not dataset_id:
            logger.warning(f"Project {project_id} has no dataset_id in config")
            # 如果没有数据集，直接转换状态为ANNOTATING
            _transition_to_annotating(project, user)
            return
        
        # 获取数据集
        try:
            dataset = Dataset.objects.get(id=dataset_id)
        except Dataset.DoesNotExist:
            logger.error(f"Dataset {dataset_id} not found")
            # 数据集不存在，转换状态为ANNOTATING（允许继续）
            _transition_to_annotating(project, user)
            return
        
        # 获取待标注文件列表
        files = get_files_from_dataset(dataset)
        
        if not files:
            logger.warning(f"No files found in dataset {dataset_id}")
            # 没有文件，转换状态为ANNOTATING（允许继续）
            _transition_to_annotating(project, user)
            return
        
        # 获取数据源
        data_source = dataset.data_source
        if not data_source:
            logger.warning(f"Dataset {dataset_id} has no data_source")
            _transition_to_annotating(project, user)
            return
        
        # 批量创建Task对象
        tasks_to_create = []
        batch_size = 1000  # 每批创建1000个任务
        
        for file_info in files:
            try:
                task_data = build_task_data_from_file(project, file_info, data_source)
                
                # 创建Task对象（不保存，先收集）
                task = Task(
                    data=task_data,
                    project=project,
                    overlap=project.maximum_annotations,
                    is_labeled=False,
                    total_predictions=0,
                    total_annotations=0,
                    cancelled_annotations=0,
                    allow_skip=project.show_skip_button,
                )
                tasks_to_create.append(task)
                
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
        
        logger.info(f"Successfully synced {len(files)} files from dataset {dataset_id} to project {project_id}")
        
        # 转换状态为ANNOTATING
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
        
        # 清除缓存
        from fsm.state_manager import get_fsm_cache
        cache_key = StateManager.get_cache_key(project)
        fsm_cache = get_fsm_cache()
        fsm_cache.delete(cache_key)
        
        logger.info(f"Project {project.id} state transitioned to ANNOTATING")
        
    except Exception as e:
        logger.error(f"Failed to transition project {project.id} to ANNOTATING: {e}", exc_info=True)
