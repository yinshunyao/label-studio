"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
from pathlib import Path
from typing import List, Dict, Any
from django.conf import settings

logger = logging.getLogger(__name__)


def count_files_in_selected_items(selected_data_items: List[Dict[str, Any]], data_source) -> int:
    """Calculate the actual file count from selected_data_items
    
    Args:
        selected_data_items: List of selected items, each with 'relative_path' and 'type' ('file' or 'directory')
        data_source: DataSource model instance
        
    Returns:
        Total file count
    """
    if not selected_data_items:
        return 0
    
    if not data_source:
        return 0
    
    total_count = 0
    is_structured = str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured'
    
    # Try to use DataSourceFile if available (data source has been scanned)
    from data_sources.models import DataSourceFile
    has_file_records = DataSourceFile.objects.filter(data_source=data_source).exists()
    
    for item in selected_data_items:
        relative_path = item.get('relative_path', '') if isinstance(item, dict) else item
        item_type = item.get('type', 'file') if isinstance(item, dict) else 'file'
        
        if item_type == 'file':
            if is_structured:
                from data_sources.utils import count_structured_task_records
                _, ext = os.path.splitext(str(relative_path or ''))
                file_type = ext.lstrip('.').lower() if ext else 'unknown'
                total_count += count_structured_task_records(
                    [{'relative_path': relative_path, 'file_type': file_type}],
                    data_source,
                    storage_type=getattr(data_source, 'storage_type', None),
                )
            else:
                # File counts as 1
                total_count += 1
        elif item_type == 'directory':
            # Directory needs to be traversed
            if has_file_records:
                # Use database records if available
                # Count files where relative_path starts with the directory path
                # Directory path should be treated as a prefix
                # Normalize path: remove trailing slash, then add one back to ensure exact prefix match
                dir_path = relative_path.rstrip('/')
                if dir_path:
                    # If directory path is not empty, match paths starting with "dir_path/"
                    dir_path = dir_path + '/'
                    dir_qs = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=dir_path
                    )
                else:
                    # If directory path is empty (root), count all files
                    dir_qs = DataSourceFile.objects.filter(
                        data_source=data_source
                    )

                if is_structured:
                    from data_sources.utils import count_structured_task_records
                    file_infos = [
                        {'relative_path': row.relative_path, 'file_type': row.file_type}
                        for row in dir_qs.only('relative_path', 'file_type')
                    ]
                    total_count += count_structured_task_records(
                        file_infos,
                        data_source,
                        storage_type=getattr(data_source, 'storage_type', None),
                    )
                else:
                    total_count += dir_qs.count()
            else:
                # Need to scan directory in real-time (only supports local storage)
                if data_source.storage_type == 'local':
                    file_count = _count_local_directory_files(relative_path, data_source)
                    total_count += file_count
                else:
                    # For other storage types without file records, we can't count
                    # Log a warning and continue
                    logger.warning(
                        f'Cannot count files in directory {relative_path} for storage type {data_source.storage_type} '
                        f'without file records. Data source may need to be scanned first.'
                    )
                    # Return 0 or some default value? For now, skip it
                    continue
    
    return total_count


def _count_local_directory_files(relative_path: str, data_source) -> int:
    """Count files in a local directory recursively
    
    Args:
        relative_path: Relative path of the directory
        data_source: DataSource model instance
        
    Returns:
        File count in the directory
    """
    try:
        from data_sources.utils import is_file_type_supported, wildcard_to_regex
        from data_sources.local_storage_access import format_local_storage_path, resolve_local_storage_path, extract_relative_path
        import re
        
        # Get server_path from data_source.server_path or connection_config
        base_path = ''
        if data_source and hasattr(data_source, 'server_path') and data_source.server_path:
            base_path = extract_relative_path(data_source.server_path)
        
        if not base_path:
            config = data_source.get_decrypted_config()
            base_path = config.get('server_path', '') or config.get('path', '')
            if base_path.startswith('local-storage://'):
                base_path = extract_relative_path(base_path)
        
        # Format and resolve using unified interface
        if base_path:
            if relative_path:
                full_path = f'{base_path}/{relative_path}'
            else:
                full_path = base_path
            formatted_path = format_local_storage_path(full_path)
            abs_dir_path = resolve_local_storage_path(formatted_path)
        else:
            # Fallback: use relative_path directly
            if relative_path:
                formatted_path = format_local_storage_path(relative_path)
                abs_dir_path = resolve_local_storage_path(formatted_path)
            else:
                from data_sources.local_storage_access import get_data_root_dir
                abs_dir_path = get_data_root_dir()
        
        if not abs_dir_path.exists() or not abs_dir_path.is_dir():
            return 0
        
        file_filter = config.get('file_filter', '')
        category = data_source.category
        
        # Setup file filter pattern
        pattern = None
        if file_filter:
            if '*' in file_filter or '?' in file_filter:
                regex_pattern = wildcard_to_regex(file_filter)
            else:
                regex_pattern = file_filter
            pattern = re.compile(regex_pattern, re.IGNORECASE)
        
        file_count = 0
        
        def count_files_in_directory(dir_path: Path):
            """Recursively count files in directory"""
            nonlocal file_count
            try:
                for item in dir_path.iterdir():
                    try:
                        if item.is_file():
                            # Check file filter pattern
                            if pattern and not pattern.match(item.name):
                                continue
                            
                            # Check file type based on category
                            if category and not is_file_type_supported(item.name, category):
                                continue
                            
                            file_count += 1
                        elif item.is_dir():
                            # Recursively count in subdirectory
                            count_files_in_directory(item)
                    except (OSError, PermissionError):
                        # Skip items we can't access
                        continue
            except (OSError, PermissionError):
                # Skip directories we can't access
                pass
        
        count_files_in_directory(abs_dir_path)
        return file_count
    except Exception as e:
        logger.error(f'Failed to count files in directory {relative_path}: {e}', exc_info=True)
        return 0

