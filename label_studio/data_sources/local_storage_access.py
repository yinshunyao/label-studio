"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
"""
统一本地文件访问接口

提供统一的接口来访问本地文件，所有本地文件访问都通过 local-storage:// 前缀进行识别，
并使用 DATA_ROOT_DIR 配置的路径进行访问。

设计原则：
1. 所有本地文件路径统一使用 local-storage:// 前缀
2. 通过 DATA_ROOT_DIR 配置的路径进行访问
3. 提供统一的解析和访问接口
4. 确保路径安全性（防止目录遍历攻击）
"""
import logging
import os
from pathlib import Path
from typing import Optional, Union
from django.conf import settings
from django.core.exceptions import ValidationError

logger = logging.getLogger(__name__)


def get_data_root_dir() -> Path:
    """Get the data root directory for local storage
    
    Returns:
        Path: Resolved absolute path of DATA_ROOT_DIR
        
    Raises:
        ValueError: If DATA_ROOT_DIR is not configured
    """
    data_root = getattr(settings, 'DATA_ROOT_DIR', None)
    if not data_root:
        raise ValueError('DATA_ROOT_DIR 未配置')
    return Path(data_root).resolve()


def is_local_storage_path(path: str) -> bool:
    """Check if a path is a local storage path (starts with local-storage://)
    
    Args:
        path: Path string to check
        
    Returns:
        bool: True if path starts with local-storage://
    """
    return isinstance(path, str) and path.startswith('local-storage://')


def extract_relative_path(local_storage_path: str) -> str:
    """Extract relative path from local-storage:// format
    
    Args:
        local_storage_path: Path in local-storage:// format (e.g., local-storage://data-sources/9/file.csv)
        
    Returns:
        str: Relative path without local-storage:// prefix (e.g., data-sources/9/file.csv)
            Returns empty string if path is just 'local-storage://'
        
    Raises:
        ValueError: If path is not in local-storage:// format
    """
    if not is_local_storage_path(local_storage_path):
        raise ValueError(f'路径不是本地存储格式: {local_storage_path}')
    
    # Remove local-storage:// prefix
    relative_path = local_storage_path.replace('local-storage://', '', 1)
    return relative_path


def resolve_local_storage_path(local_storage_path: str) -> Path:
    """Resolve local-storage:// path to absolute file system path
    
    This is the unified interface for accessing local files.
    All local file access should use this function.
    
    Args:
        local_storage_path: Path in local-storage:// format (e.g., local-storage://data-sources/9/file.csv)
        
    Returns:
        Path: Absolute path to the file on the file system
        
    Raises:
        ValueError: If path is not in local-storage:// format or DATA_ROOT_DIR is not configured
        ValidationError: If resolved path is outside DATA_ROOT_DIR (security check)
        
    Example:
        >>> resolve_local_storage_path('local-storage://data-sources/9/file.csv')
        Path('/home/data/data-sources/9/file.csv')
    """
    if not is_local_storage_path(local_storage_path):
        raise ValueError(f'路径不是本地存储格式: {local_storage_path}')
    
    # Get relative path
    relative_path = extract_relative_path(local_storage_path)
    
    if not relative_path:
        # Empty path means data root directory
        return get_data_root_dir()
    
    # Get data root directory
    data_root = get_data_root_dir()
    
    # Join and resolve to prevent directory traversal
    full_path = (data_root / relative_path).resolve()
    
    # Security check: Ensure the resolved path is still under data_root
    if not str(full_path).startswith(str(data_root)):
        raise ValidationError(f'路径超出数据根目录范围: {local_storage_path}')
    
    return full_path


def ensure_data_source_scoped_relative_path(data_source_id: int, relative_path: str) -> str:
    """Ensure a file path is under ``data-sources/{id}/`` (relative to DATA_ROOT).

    Used by client upload and api_interface ingest images stored as
    ``ingest/images/...`` without the data source prefix in DataSourceFile rows.
    """
    normalized = str(relative_path or '').strip().replace('\\', '/')
    if not normalized:
        return ''
    if is_local_storage_path(normalized):
        normalized = extract_relative_path(normalized)
    normalized = normalized.lstrip('/')
    if not normalized:
        return ''
    if normalized.startswith('data-sources/'):
        return normalized
    return f'data-sources/{int(data_source_id)}/{normalized}'


def format_data_source_local_uri(data_source_id: int, relative_path: str) -> str:
    """Format a data-source file path as ``local-storage://data-sources/{id}/...``."""
    scoped = ensure_data_source_scoped_relative_path(data_source_id, relative_path)
    if not scoped:
        return 'local-storage://'
    return format_local_storage_path(scoped)


def format_local_storage_path(relative_path: str) -> str:
    """Format a relative path to local-storage:// format
    
    Args:
        relative_path: Relative path (e.g., data-sources/9/file.csv)
        
    Returns:
        str: Path in local-storage:// format (e.g., local-storage://data-sources/9/file.csv)
    """
    if not relative_path:
        return 'local-storage://'
    
    # Remove leading slash if present
    relative_path = relative_path.lstrip('/')
    
    # If already formatted, return as is
    if relative_path.startswith('local-storage://'):
        return relative_path
    
    return f'local-storage://{relative_path}'


def get_file_info(local_storage_path: str) -> dict:
    """Get file information for a local storage path
    
    Args:
        local_storage_path: Path in local-storage:// format
        
    Returns:
        dict: File information including:
            - exists: bool
            - is_file: bool
            - is_dir: bool
            - size: int (if file exists)
            - absolute_path: Path
            
    Raises:
        ValueError: If path is not in local-storage:// format
    """
    absolute_path = resolve_local_storage_path(local_storage_path)
    
    info = {
        'exists': absolute_path.exists(),
        'is_file': absolute_path.is_file() if absolute_path.exists() else False,
        'is_dir': absolute_path.is_dir() if absolute_path.exists() else False,
        'absolute_path': absolute_path,
    }
    
    if info['is_file']:
        try:
            info['size'] = absolute_path.stat().st_size
        except OSError:
            info['size'] = 0
    
    return info


def read_file(local_storage_path: str, mode: str = 'rb') -> Union[bytes, str]:
    """Read file content from local storage
    
    Args:
        local_storage_path: Path in local-storage:// format
        mode: File open mode ('rb' for binary, 'r' for text)
        
    Returns:
        bytes or str: File content
        
    Raises:
        ValueError: If path is not in local-storage:// format
        FileNotFoundError: If file does not exist
        ValidationError: If path is outside DATA_ROOT_DIR
    """
    absolute_path = resolve_local_storage_path(local_storage_path)
    
    if not absolute_path.exists():
        raise FileNotFoundError(f'文件不存在: {local_storage_path}')
    
    if not absolute_path.is_file():
        raise ValueError(f'路径不是文件: {local_storage_path}')
    
    if 'b' in mode:
        with open(absolute_path, mode) as f:
            return f.read()

    try:
        with open(absolute_path, mode, encoding='utf-8-sig') as f:
            return f.read()
    except UnicodeDecodeError:
        with open(absolute_path, mode, encoding='utf-8', errors='replace') as f:
            return f.read()


def write_file(local_storage_path: str, content: str, encoding: str = 'utf-8') -> None:
    """Write text content to a local storage file."""
    absolute_path = resolve_local_storage_path(local_storage_path)
    absolute_path.parent.mkdir(parents=True, exist_ok=True)
    with open(absolute_path, 'w', encoding=encoding) as f:
        f.write(content)


def file_exists(local_storage_path: str) -> bool:
    """Check if a file exists in local storage
    
    Args:
        local_storage_path: Path in local-storage:// format
        
    Returns:
        bool: True if file exists
        
    Raises:
        ValueError: If path is not in local-storage:// format
    """
    try:
        absolute_path = resolve_local_storage_path(local_storage_path)
        return absolute_path.exists() and absolute_path.is_file()
    except (ValueError, ValidationError):
        return False


def directory_exists(local_storage_path: str) -> bool:
    """Check if a directory exists in local storage
    
    Args:
        local_storage_path: Path in local-storage:// format
        
    Returns:
        bool: True if directory exists
        
    Raises:
        ValueError: If path is not in local-storage:// format
    """
    try:
        absolute_path = resolve_local_storage_path(local_storage_path)
        return absolute_path.exists() and absolute_path.is_dir()
    except (ValueError, ValidationError):
        return False


def list_directory(local_storage_path: str, include_files: bool = True, include_dirs: bool = True) -> list:
    """List files and directories in a local storage directory
    
    Args:
        local_storage_path: Path in local-storage:// format (must be a directory)
        include_files: Whether to include files in the result
        include_dirs: Whether to include directories in the result
        
    Returns:
        list: List of dictionaries with file/directory information:
            - name: str
            - path: str (in local-storage:// format)
            - is_file: bool
            - is_dir: bool
            - size: int (for files)
            
    Raises:
        ValueError: If path is not in local-storage:// format or is not a directory
    """
    absolute_path = resolve_local_storage_path(local_storage_path)
    
    if not absolute_path.exists():
        raise FileNotFoundError(f'目录不存在: {local_storage_path}')
    
    if not absolute_path.is_dir():
        raise ValueError(f'路径不是目录: {local_storage_path}')
    
    items = []
    base_relative_path = extract_relative_path(local_storage_path)
    
    try:
        for item in absolute_path.iterdir():
            try:
                item_relative_path = str(item.relative_to(absolute_path))
                if base_relative_path:
                    full_relative_path = f'{base_relative_path}/{item_relative_path}'
                else:
                    full_relative_path = item_relative_path
                
                item_info = {
                    'name': item.name,
                    'path': format_local_storage_path(full_relative_path),
                    'is_file': item.is_file(),
                    'is_dir': item.is_dir(),
                }
                
                if item.is_file() and include_files:
                    try:
                        item_info['size'] = item.stat().st_size
                    except OSError:
                        item_info['size'] = 0
                    items.append(item_info)
                elif item.is_dir() and include_dirs:
                    items.append(item_info)
            except (OSError, PermissionError):
                # Skip items we can't access
                continue
    except (OSError, PermissionError):
        # Directory not accessible
        pass
    
    return items
