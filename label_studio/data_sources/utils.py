"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
import json
import csv
from pathlib import Path
from typing import Dict, List, Any, Optional
from datetime import date, timedelta, datetime
from urllib.parse import urlparse

import requests
from django.conf import settings

logger = logging.getLogger(__name__)
DEFAULT_GOVERNANCE_API_URL = 'http://203.83.234.27:8098/data-service/api/zlyj'
MAX_GOVERNANCE_PAGE_SIZE = 100
def get_data_root_dir():
    """Get the data root directory for local storage
    
    Note: This function is kept for backward compatibility.
    New code should use local_storage_access.get_data_root_dir() instead.
    """
    from .local_storage_access import get_data_root_dir as _get_data_root_dir
    return _get_data_root_dir()


def get_absolute_path(relative_path):
    """Convert relative path to absolute path, ensuring it's under DATA_ROOT_DIR
    
    Note: This function is kept for backward compatibility.
    New code should use local_storage_access.resolve_local_storage_path() instead.
    """
    from .local_storage_access import format_local_storage_path, resolve_local_storage_path
    
    if not relative_path:
        return get_data_root_dir()
    
    # Format path to local-storage:// format and resolve using unified interface
    formatted_path = format_local_storage_path(relative_path)
    return resolve_local_storage_path(formatted_path)


def test_storage_connection(data_source) -> Dict[str, Any]:
    """Test connection to a data source based on its storage type"""
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    try:
        if storage_type == 'local':
            return test_local_storage(config, data_source)
        elif storage_type == 'minio':
            return test_minio_storage(config)
        elif storage_type == 'sftp':
            return test_sftp_storage(config)
        elif storage_type == 'client':
            return {'success': True, 'message': '客户端上传无需连接测试'}
        elif storage_type == 'governance_platform':
            return test_governance_platform(config)
        else:
            return {'success': False, 'error': f'不支持的存储类型: {storage_type}'}
    except Exception as e:
        logger.error(f'Connection test failed for {data_source.name}: {e}', exc_info=True)
        return {'success': False, 'error': str(e)}


def _extract_relative_path_from_server_path(server_path: str) -> str:
    """Extract relative path from server_path field (local-storage:// format)
    
    Note: This function is kept for backward compatibility.
    New code should use local_storage_access.extract_relative_path() instead.
    """
    from .local_storage_access import extract_relative_path, is_local_storage_path
    
    if not server_path:
        return ''
    
    if is_local_storage_path(server_path):
        return extract_relative_path(server_path)
    
    return server_path


def test_local_storage(config: Dict, data_source=None) -> Dict[str, Any]:
    """Test local storage connection using relative path"""
    # Try to get server_path from data_source.server_path first, then from config
    relative_path = ''
    if data_source and hasattr(data_source, 'server_path') and data_source.server_path:
        relative_path = _extract_relative_path_from_server_path(data_source.server_path)
    
    if not relative_path:
        # Fallback to connection_config (for backward compatibility)
        relative_path = config.get('server_path', '') or config.get('path', '')
        if relative_path.startswith('local-storage://'):
            relative_path = _extract_relative_path_from_server_path(relative_path)
    
    if not relative_path:
        return {'success': False, 'error': '服务器路径不能为空'}
    
    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists():
            return {'success': False, 'error': f'路径不存在: {relative_path}'}
        if not abs_path.is_dir():
            return {'success': False, 'error': f'路径不是目录: {relative_path}'}
        if not os.access(abs_path, os.R_OK):
            return {'success': False, 'error': f'路径不可读: {relative_path}'}
        
        # Try to list files
        files = list(abs_path.iterdir())[:10]  # Just check first 10 files
        return {'success': True, 'message': f'连接成功，找到 {len(files)} 个文件/目录'}
    except ValueError as e:
        return {'success': False, 'error': str(e)}
    except Exception as e:
        return {'success': False, 'error': f'连接失败: {str(e)}'}


def test_minio_storage(config: Dict) -> Dict[str, Any]:
    """Test MinIO storage connection"""
    try:
        from minio import Minio
        from minio.error import S3Error
        
        endpoint = config.get('endpoint', '')
        access_key = config.get('access_key', '')
        secret_key = config.get('secret_key', '')
        bucket_name = config.get('bucket_name', '')
        
        if not all([endpoint, access_key, secret_key, bucket_name]):
            return {'success': False, 'error': 'MinIO配置不完整'}
        
        # Remove http:// or https:// from endpoint
        endpoint = endpoint.replace('http://', '').replace('https://', '')
        use_secure = config.get('endpoint', '').startswith('https://')
        
        client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=use_secure)
        
        # Test connection by checking if bucket exists
        if not client.bucket_exists(bucket_name):
            return {'success': False, 'error': f'存储桶不存在: {bucket_name}'}
        
        # Try to list objects
        objects = list(client.list_objects(bucket_name, recursive=False, max_keys=10))
        return {'success': True, 'message': f'连接成功，存储桶 {bucket_name} 可访问'}
    except ImportError:
        return {'success': False, 'error': 'MinIO客户端库未安装'}
    except S3Error as e:
        return {'success': False, 'error': f'MinIO连接失败: {str(e)}'}
    except Exception as e:
        return {'success': False, 'error': f'连接失败: {str(e)}'}


def test_sftp_storage(config: Dict) -> Dict[str, Any]:
    """Test SFTP storage connection"""
    try:
        import paramiko
        
        host = config.get('host', '')
        port = config.get('port', 22)
        username = config.get('username', '')
        password = config.get('password', '')
        private_key = config.get('private_key', '')
        remote_path = config.get('remote_path', '/')
        
        if not all([host, username]):
            return {'success': False, 'error': 'SFTP配置不完整'}
        
        ssh = paramiko.SSHClient()
        ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        
        try:
            if private_key:
                # Use private key authentication
                key = paramiko.RSAKey.from_private_key_file(private_key) if os.path.isfile(private_key) else paramiko.RSAKey.from_private_key(private_key.encode())
                ssh.connect(hostname=host, port=port, username=username, pkey=key, timeout=10)
            elif password:
                ssh.connect(hostname=host, port=port, username=username, password=password, timeout=10)
            else:
                return {'success': False, 'error': '必须提供密码或私钥'}
            
            sftp = ssh.open_sftp()
            try:
                sftp.listdir(remote_path)
                return {'success': True, 'message': f'连接成功，远程路径 {remote_path} 可访问'}
            finally:
                sftp.close()
        finally:
            ssh.close()
    except ImportError:
        return {'success': False, 'error': 'paramiko库未安装'}
    except Exception as e:
        return {'success': False, 'error': f'连接失败: {str(e)}'}


def _normalize_governance_date(raw_value: Any, default_value: str) -> str:
    text = str(raw_value or '').strip()
    if not text:
        return default_value
    try:
        parsed = datetime.strptime(text, '%Y-%m-%d').date()
        return parsed.strftime('%Y-%m-%d')
    except ValueError:
        return default_value


def _governance_default_dates() -> Dict[str, str]:
    today = date.today()
    last_time = today - timedelta(days=1)
    start_time = last_time - timedelta(days=30)
    return {
        'start_time': start_time.strftime('%Y-%m-%d'),
        'last_time': last_time.strftime('%Y-%m-%d'),
    }


def _parse_governance_image_url(raw_value: Any) -> str:
    if isinstance(raw_value, list):
        first = raw_value[0] if raw_value else {}
    elif isinstance(raw_value, str):
        try:
            parsed = json.loads(raw_value)
            first = parsed[0] if isinstance(parsed, list) and parsed else {}
        except Exception:
            return raw_value if raw_value.startswith('http') else ''
    else:
        first = {}

    if isinstance(first, dict):
        value = str(first.get('url') or '').strip()
        return value if value.startswith('http') else ''
    return ''


def _build_governance_name(image_url: str, row_index: int) -> str:
    if image_url:
        try:
            path = urlparse(image_url).path or ''
            name = os.path.basename(path)
            if name:
                return name
        except Exception:
            pass
    return f'governance_item_{row_index}'


def normalize_governance_config(config: Dict[str, Any]) -> Dict[str, Any]:
    defaults = _governance_default_dates()
    api_url = str((config or {}).get('api_url') or DEFAULT_GOVERNANCE_API_URL).strip() or DEFAULT_GOVERNANCE_API_URL
    size_raw = (config or {}).get('size', MAX_GOVERNANCE_PAGE_SIZE)
    try:
        size = int(size_raw)
    except (TypeError, ValueError):
        size = MAX_GOVERNANCE_PAGE_SIZE
    size = max(1, min(MAX_GOVERNANCE_PAGE_SIZE, size))

    start_time = _normalize_governance_date((config or {}).get('start_time'), defaults['start_time'])
    last_time = _normalize_governance_date((config or {}).get('last_time'), defaults['last_time'])
    if start_time > last_time:
        start_time = last_time

    return {
        'api_url': api_url,
        'start_time': start_time,
        'last_time': last_time,
        'size': size,
    }


def fetch_governance_page(config: Dict[str, Any], page: int, size: int = None, timeout_seconds: int = 20) -> Dict[str, Any]:
    normalized = normalize_governance_config(config)
    page_size = max(1, min(MAX_GOVERNANCE_PAGE_SIZE, int(size or normalized['size'])))
    params = {
        'start_time': normalized['start_time'],
        'last_time': normalized['last_time'],
        'page': max(1, int(page)),
        'size': page_size,
    }
    response = requests.get(normalized['api_url'], params=params, timeout=timeout_seconds)
    response.raise_for_status()
    payload = response.json()
    data = payload.get('data') if isinstance(payload, dict) else None
    if not isinstance(data, dict):
        return {'rows': [], 'total': 0}

    rows = data.get('rowData') if isinstance(data.get('rowData'), list) else []
    return {
        'rows': rows,
        'total': int(data.get('total') or 0),
        'params': params,
    }


def _governance_rows_to_files(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    files = []
    for idx, row in enumerate(rows, start=1):
        if not isinstance(row, dict):
            continue
        image_url = _parse_governance_image_url(row.get('image_url'))
        if not image_url:
            continue
        file_name = _build_governance_name(image_url, idx)
        file_ext = Path(urlparse(image_url).path or '').suffix.lstrip('.').lower() or 'jpg'
        files.append({
            'name': file_name,
            'type': 'file',
            'file_type': file_ext,
            'size': 0,
            'last_modified': 0,
            'relative_path': image_url,
            'risk_desc': str(row.get('risk_desc') or '').strip(),
            'create_time': str(row.get('create_time') or '').strip(),
            'isDirectory': False,
        })
    return files


def test_governance_platform(config: Dict[str, Any]) -> Dict[str, Any]:
    try:
        result = fetch_governance_page(config, page=1, size=1)
        return {
            'success': True,
            'message': f'连接成功，预览到 {len(result.get("rows", []))} 条数据',
        }
    except Exception as e:
        return {'success': False, 'error': f'数据治理平台连接失败: {str(e)}'}


def preview_governance_files(config: Dict[str, Any], limit: int = 10) -> Dict[str, Any]:
    preview_size = max(1, min(int(limit or 10), MAX_GOVERNANCE_PAGE_SIZE))
    result = fetch_governance_page(config, page=1, size=preview_size)
    files = _governance_rows_to_files(result.get('rows') or [])
    return {
        'files': files[:preview_size],
        'total': result.get('total') or len(files),
        'config': normalize_governance_config(config),
    }


def list_storage_files(
    data_source,
    limit: int = 100,
    recursive: bool = False,
    preview_file_filter: Optional[str] = None,
) -> Dict[str, Any]:
    """List files from a data source. When recursive=True (local only), list files in all subdirectories."""
    storage_type = data_source.storage_type
    config = dict(data_source.get_decrypted_config() or {})
    if preview_file_filter is not None:
        # 仅用于本次预览，不回写数据库配置
        config['file_filter'] = preview_file_filter

    try:
        if storage_type == 'local':
            if recursive:
                return list_local_files_recursive(config, limit, data_source)
            return list_local_files(config, limit, data_source)
        elif storage_type == 'minio':
            return list_minio_files(config, limit)
        elif storage_type == 'sftp':
            return list_sftp_files(config, limit)
        elif storage_type == 'client':
            # 客户端上传类型：从connection_config中获取已上传的文件列表
            uploaded_files = config.get('uploaded_files', [])
            if not isinstance(uploaded_files, list):
                uploaded_files = []
            
            # Setup file filter pattern
            import re
            file_filter = config.get('file_filter', '')
            pattern = parse_file_filter_to_regex(file_filter)
            
            # 转换为文件列表格式
            files = []
            for file_info in uploaded_files[:limit]:
                # file_info是字典，包含文件信息
                if isinstance(file_info, dict):
                    file_path = file_info.get('path', '')
                    file_name = file_info.get('name', '')
                    
                    # Check file filter pattern
                    if pattern and not pattern.match(file_name):
                        continue
                    
                    # 如果文件路径存在，检查文件是否真实存在
                    if file_path:
                        # 文件路径是相对于 DATA_ROOT_DIR 的
                        data_root = getattr(settings, 'DATA_ROOT_DIR', None)
                        if not data_root:
                            data_root = settings.MEDIA_ROOT
                        
                        full_path = os.path.join(data_root, file_path)
                        if os.path.exists(full_path):
                            file_stat = os.stat(full_path)
                            files.append({
                                'name': file_name,
                                'type': 'file',
                                'file_type': os.path.splitext(file_name)[1][1:] if os.path.splitext(file_name)[1] else 'file',
                                'size': file_stat.st_size,
                                'last_modified': file_stat.st_mtime,
                                'relative_path': file_path,  # 使用保存的路径（相对于DATA_ROOT_DIR）
                                'isDirectory': False,
                            })
                    else:
                        # 兼容旧格式（只有文件名）
                        files.append({
                            'name': file_name,
                            'type': 'file',
                            'file_type': os.path.splitext(file_name)[1][1:] if os.path.splitext(file_name)[1] else 'file',
                            'size': file_info.get('size', 0),
                            'last_modified': file_info.get('last_modified', 0),
                            'relative_path': file_name,
                            'isDirectory': False,
                        })
            
            return {
                'success': True,
                'files': files,
                'total': len(uploaded_files),
            }
        elif storage_type == 'governance_platform':
            preview_size = max(1, min(10 if limit <= 10 else limit, MAX_GOVERNANCE_PAGE_SIZE))
            result = fetch_governance_page(config, page=1, size=preview_size)
            files = _governance_rows_to_files(result.get('rows') or [])
            return {
                'success': True,
                'files': files[:limit],
                'total': result.get('total') or len(files),
            }
        else:
            return {'success': False, 'error': f'不支持的存储类型: {storage_type}', 'files': []}
    except Exception as e:
        logger.error(f'Failed to list files for {data_source.name}: {e}', exc_info=True)
        return {'success': False, 'error': str(e), 'files': []}


def list_local_files(config: Dict, limit: int = 100, data_source=None) -> Dict[str, Any]:
    """List files from local storage using relative path"""
    # Try to get server_path from data_source.server_path first, then from config
    relative_path = ''
    if data_source and hasattr(data_source, 'server_path') and data_source.server_path:
        relative_path = _extract_relative_path_from_server_path(data_source.server_path)
    
    if not relative_path:
        # Fallback to connection_config (for backward compatibility)
        relative_path = config.get('server_path', '') or config.get('path', '')
        if relative_path.startswith('local-storage://'):
            relative_path = _extract_relative_path_from_server_path(relative_path)
    
    file_filter = config.get('file_filter', '')
    
    if not relative_path:
        return {'success': False, 'error': '服务器路径不能为空', 'files': []}
    
    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists() or not abs_path.is_dir():
            return {'success': False, 'error': '路径不存在或不是目录', 'files': []}
        
        files = []
        directories = []
        # Parse file filter pattern (may contain comma-separated patterns)
        pattern = parse_file_filter_to_regex(file_filter)
        
        for item in sorted(abs_path.iterdir()):
            try:
                if item.is_file():
                    # Check file filter pattern
                    if pattern and not pattern.match(item.name):
                        continue
                    stat = item.stat()
                    files.append({
                        'name': item.name,
                        'type': 'file',
                        'file_type': item.suffix or 'unknown',
                        'size': stat.st_size,
                        'last_modified': stat.st_mtime,
                        'relative_path': str(Path(relative_path) / item.name) if relative_path else item.name,
                    })
                elif item.is_dir():
                    directories.append({
                        'name': item.name,
                        'type': 'directory',
                        'size': 0,
                        'last_modified': item.stat().st_mtime,
                        'relative_path': str(Path(relative_path) / item.name) if relative_path else item.name,
                    })
                
                if len(files) + len(directories) >= limit:
                    break
            except (OSError, PermissionError):
                # Skip items we can't access
                continue
        
        return {
            'success': True,
            'files': files,
            'directories': directories,
            'total': len(files) + len(directories)
        }
    except ValueError as e:
        return {'success': False, 'error': str(e), 'files': []}
    except Exception as e:
        return {'success': False, 'error': str(e), 'files': []}


def list_local_files_recursive(config: Dict, limit: int = 5000, data_source=None) -> Dict[str, Any]:
    """List all files from local storage recursively (including subdirectories)."""
    relative_path = ''
    if data_source and hasattr(data_source, 'server_path') and data_source.server_path:
        relative_path = _extract_relative_path_from_server_path(data_source.server_path)

    if not relative_path:
        relative_path = config.get('server_path', '') or config.get('path', '')
        if relative_path.startswith('local-storage://'):
            relative_path = _extract_relative_path_from_server_path(relative_path)

    file_filter = config.get('file_filter', '')

    if not relative_path:
        return {'success': False, 'error': '服务器路径不能为空', 'files': [], 'total': 0}

    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists() or not abs_path.is_dir():
            return {'success': False, 'error': '路径不存在或不是目录', 'files': [], 'total': 0}

        files = []
        pattern = parse_file_filter_to_regex(file_filter)

        def scan_directory(dir_path: Path, base_abs_path: Path):
            if len(files) >= limit:
                return
            try:
                for item in sorted(dir_path.iterdir()):
                    if len(files) >= limit:
                        return
                    try:
                        if item.is_file():
                            if pattern and not pattern.match(item.name):
                                continue
                            stat = item.stat()
                            try:
                                rel_to_base = str(item.relative_to(base_abs_path))
                                file_relative_path = str(Path(relative_path) / rel_to_base) if relative_path else rel_to_base
                            except ValueError:
                                file_relative_path = str(Path(relative_path) / item.name) if relative_path else item.name
                            files.append({
                                'name': item.name,
                                'type': 'file',
                                'file_type': item.suffix.lstrip('.') if item.suffix else 'unknown',
                                'size': stat.st_size,
                                'last_modified': stat.st_mtime,
                                'relative_path': file_relative_path,
                            })
                        elif item.is_dir():
                            scan_directory(item, base_abs_path)
                    except (OSError, PermissionError):
                        continue
            except (OSError, PermissionError):
                pass

        scan_directory(abs_path, abs_path)

        return {
            'success': True,
            'files': files,
            'total': len(files),
        }
    except ValueError as e:
        return {'success': False, 'error': str(e), 'files': [], 'total': 0}
    except Exception as e:
        return {'success': False, 'error': str(e), 'files': [], 'total': 0}


def list_minio_files(config: Dict, limit: int = 100) -> Dict[str, Any]:
    """List files from MinIO storage"""
    try:
        from minio import Minio
        
        endpoint = config.get('endpoint', '')
        access_key = config.get('access_key', '')
        secret_key = config.get('secret_key', '')
        bucket_name = config.get('bucket_name', '')
        prefix = config.get('prefix', '')
        
        endpoint = endpoint.replace('http://', '').replace('https://', '')
        use_secure = config.get('endpoint', '').startswith('https://')
        
        client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=use_secure)
        
        files = []
        for obj in client.list_objects(bucket_name, prefix=prefix, recursive=False):
            files.append({
                'name': obj.object_name,
                'type': Path(obj.object_name).suffix or 'unknown',
                'size': obj.size,
                'last_modified': obj.last_modified.timestamp() if obj.last_modified else 0,
            })
            if len(files) >= limit:
                break
        
        return {'success': True, 'files': files, 'total': len(files)}
    except Exception as e:
        return {'success': False, 'error': str(e), 'files': []}


def list_sftp_files(config: Dict, limit: int = 100) -> Dict[str, Any]:
    """List files from SFTP storage"""
    try:
        import paramiko
        
        host = config.get('host', '')
        port = config.get('port', 22)
        username = config.get('username', '')
        password = config.get('password', '')
        private_key = config.get('private_key', '')
        remote_path = config.get('remote_path', '/')
        
        ssh = paramiko.SSHClient()
        ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        
        try:
            if private_key:
                key = paramiko.RSAKey.from_private_key_file(private_key) if os.path.isfile(private_key) else paramiko.RSAKey.from_private_key(private_key.encode())
                ssh.connect(hostname=host, port=port, username=username, pkey=key, timeout=10)
            else:
                ssh.connect(hostname=host, port=port, username=username, password=password, timeout=10)
            
            sftp = ssh.open_sftp()
            files = []
            try:
                for item in sftp.listdir_attr(remote_path):
                    if item.st_mode & 0o100000:  # Regular file
                        files.append({
                            'name': item.filename,
                            'type': Path(item.filename).suffix or 'unknown',
                            'size': item.st_size,
                            'last_modified': item.st_mtime,
                        })
                        if len(files) >= limit:
                            break
            finally:
                sftp.close()
            
            return {'success': True, 'files': files, 'total': len(files)}
        finally:
            ssh.close()
    except Exception as e:
        return {'success': False, 'error': str(e), 'files': []}


def wildcard_to_regex(pattern: str) -> str:
    """Convert wildcard pattern (e.g., *.jpg) to regex pattern"""
    # Escape special regex characters except * and ?
    pattern = pattern.replace('.', r'\.')
    pattern = pattern.replace('*', '.*')
    pattern = pattern.replace('?', '.')
    return f'^{pattern}$'


def parse_file_filter_to_regex(file_filter: str):
    """Parse file filter (may contain comma-separated patterns) to regex pattern
    
    Args:
        file_filter: File filter string, may contain comma-separated patterns (e.g., "*.jpg,*.jpeg,*.png")
    
    Returns:
        Compiled regex pattern or None if file_filter is empty
    """
    import re
    if not file_filter:
        return None
    
    # Handle comma-separated multiple patterns (e.g., "*.jpg,*.jpeg,*.png")
    patterns = [p.strip() for p in file_filter.split(',') if p.strip()]
    if not patterns:
        return None
    
    regex_patterns = []
    for p in patterns:
        # Convert wildcard pattern to regex if needed
        if '*' in p or '?' in p:
            regex_patterns.append(wildcard_to_regex(p))
        else:
            # If no wildcard, treat as literal pattern
            regex_patterns.append(f'^{re.escape(p)}$')
    
    # Combine all patterns with OR operator
    combined_pattern = '|'.join(regex_patterns)
    return re.compile(combined_pattern, re.IGNORECASE)


def get_category_file_extensions(category: str) -> List[str]:
    """Get supported file extensions for a data category"""
    category_extensions = {
        'image': ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', 
                  '.tiff', '.tif', '.ico', '.heic', '.heif'],
        'text': ['.txt', '.log', '.json', '.xml', '.csv', '.md', '.html', 
                 '.htm', '.css', '.js', '.py', '.java', '.cpp', '.c', '.h'],
        'audio': ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a'],
        'video': ['.mp4', '.avi', '.mov', '.wmv', '.flv', '.mkv', '.webm', '.m4v'],
        'table': ['.xlsx', '.xls', '.csv', '.tsv'],
        'point_cloud': ['.ply', '.pcd', '.las', '.laz', '.xyz', '.pts'],
        'structure': ['.json', '.xml', '.yaml', '.yml'],
    }
    return category_extensions.get(category.lower(), [])


def get_default_file_filter_for_category(category: str) -> str:
    """Get default file filter pattern (wildcard format) for a data category
    
    Args:
        category: Data source category (e.g., 'image', 'text', 'audio')
        
    Returns:
        str: File filter pattern in wildcard format (e.g., '*.jpg,*.jpeg,*.png')
             Returns empty string if category is not recognized
    """
    if not category:
        return ''
    
    default_filters = {
        'image': '*.jpg,*.jpeg,*.png,*.gif,*.bmp,*.webp,*.svg,*.tiff,*.tif,*.ico,*.heic,*.heif',
        'text': '*.txt,*.log,*.json,*.xml,*.csv,*.md,*.html,*.htm,*.css,*.js,*.py,*.java,*.cpp,*.c,*.h',
        'audio': '*.mp3,*.wav,*.flac,*.aac,*.ogg,*.wma,*.m4a',
        'video': '*.mp4,*.avi,*.mov,*.wmv,*.flv,*.mkv,*.webm,*.m4v',
        'table': '*.xlsx,*.xls,*.csv,*.tsv',
        'point_cloud': '*.ply,*.pcd,*.las,*.laz,*.xyz,*.pts',
        # 结构化数据不再按后缀做硬限制，默认全量可见
        'structure': '*',
    }
    return default_filters.get(category.lower(), '')


def get_default_file_filter_for_data_structure(data_structure: str) -> str:
    """Get default file filter pattern for a data structure."""
    if not data_structure:
        return ''

    default_filters = {
        'structured': '*.csv,*.tsv,*.json,*.jsonl',
        'media': '*.jpg,*.jpeg,*.png,*.gif,*.bmp,*.webp,*.mp4,*.avi,*.mov,*.mkv,*.mp3,*.wav,*.flac',
        'time_series': '*.csv,*.tsv,*.json,*.jsonl',
        'time_series_multi': '*.csv,*.tsv,*.json,*.jsonl',
        'text_info': '*.txt,*.md,*.log,*.json,*.jsonl',
    }
    return default_filters.get(str(data_structure).lower(), '')


def is_file_type_supported(file_path: str, category: str) -> bool:
    """Check if file type is supported for the given category"""
    if not category:
        return True  # If no category specified, accept all files
    if category.lower() == 'structure':
        return True  # 结构化数据分类不做后缀白名单限制
    
    extensions = get_category_file_extensions(category)
    if not extensions:
        return True  # If no extensions defined for category, accept all files
    
    file_ext = Path(file_path).suffix.lower()
    return file_ext in extensions


def _extract_file_ext(file_info: Dict[str, Any]) -> str:
    raw_ext = str(file_info.get('file_type') or '').strip().lower().lstrip('.')
    if raw_ext:
        return raw_ext
    raw_path = str(file_info.get('relative_path') or '').strip()
    return Path(raw_path).suffix.lower().lstrip('.')


def _resolve_scanned_local_file_path(data_source, storage_type: str, relative_path: str):
    """Resolve scanned relative path to absolute local file path for validation."""
    relative_path = str(relative_path or '').strip()
    if not relative_path:
        return None

    # Accept local-storage:// path from UI selection payload.
    if relative_path.startswith('local-storage://'):
        relative_path = _extract_relative_path_from_server_path(relative_path)

    if storage_type == 'local':
        base_path = _extract_relative_path_from_server_path(getattr(data_source, 'server_path', '') or '')
        if base_path and (relative_path == base_path or relative_path.startswith(base_path + '/')):
            joined = relative_path
        else:
            joined = str(Path(base_path) / relative_path) if base_path else relative_path
    elif storage_type == 'client':
        base_path = f'data-sources/{data_source.id}'
        if relative_path == base_path or relative_path.startswith(base_path + '/'):
            joined = relative_path
        else:
            joined = str(Path(base_path) / relative_path)
    else:
        return None

    try:
        return get_absolute_path(joined)
    except Exception:
        return None


def _validate_structured_file_content(file_info: Dict[str, Any], data_source, storage_type: str) -> bool:
    ext = _extract_file_ext(file_info)

    rel_path = file_info.get('relative_path')
    if storage_type in {'local', 'client'}:
        abs_path = _resolve_scanned_local_file_path(data_source, storage_type, rel_path)
        if not abs_path or not abs_path.exists() or not abs_path.is_file():
            logger.warning(f'Structured file not found or invalid: {rel_path}')
            return False
    else:
        # Remote storage types currently do not perform content-level parse checks.
        return True

    # Known structured formats use format-specific lightweight parsing.
    try:
        if ext in {'csv', 'tsv'}:
            delimiter = ',' if ext == 'csv' else '\t'
            with open(abs_path, 'r', encoding='utf-8') as f:
                reader = csv.reader(f, delimiter=delimiter)
                _ = next(reader, None)
            return True
        if ext == 'json':
            with open(abs_path, 'r', encoding='utf-8') as f:
                payload = json.load(f)
            return isinstance(payload, (dict, list))
        if ext == 'jsonl':
            with open(abs_path, 'r', encoding='utf-8') as f:
                for line in f:
                    text = line.strip()
                    if not text:
                        continue
                    json.loads(text)
                    return True
            return True
        # Unknown suffix: do not reject by extension alone; keep file if it is readable.
        with open(abs_path, 'rb') as f:
            _ = f.read(1)
        return True
    except Exception as exc:
        logger.warning(f'Structured parse validation failed for {rel_path}: {exc}')
        return False


def _apply_data_structure_strategy(files: List[Dict[str, Any]], data_source, storage_type: str) -> List[Dict[str, Any]]:
    """Apply scan strategy by data_structure."""
    data_structure = str(getattr(data_source, 'data_structure', 'media') or 'media')
    if data_structure != 'structured':
        # media / time_series / time_series_multi currently use path-based scan behavior
        return files

    filtered = []
    for item in files:
        if _validate_structured_file_content(item, data_source, storage_type):
            filtered.append(item)
    logger.info(
        f'Applied structured scan strategy for data source {data_source.id}: '
        f'{len(filtered)}/{len(files)} files kept'
    )
    return filtered


def _normalize_structured_task_data(record: Any) -> Dict[str, Any]:
    """Normalize one parsed record into Label Studio task.data shape."""
    if isinstance(record, dict):
        if isinstance(record.get('data'), dict):
            return record.get('data')
        normalized = {}
        for key, value in record.items():
            text_key = str(key).strip()
            if not text_key:
                continue
            normalized[text_key] = '' if value is None else value
        return normalized
    return {'value': record}


def parse_structured_task_data(file_info: Dict[str, Any], data_source, storage_type: str = None) -> List[Dict[str, Any]]:
    """Parse a structured file into Label Studio task.data records.

    Returns:
        List[Dict[str, Any]]: each item is one task.data object.
    """
    if str(getattr(data_source, 'data_structure', 'media') or 'media') != 'structured':
        return []

    storage_type = storage_type or getattr(data_source, 'storage_type', '')
    if storage_type not in {'local', 'client'}:
        # Structured parsing currently supports local-readable files only.
        return []

    rel_path = file_info.get('relative_path')
    ext = _extract_file_ext(file_info)
    abs_path = _resolve_scanned_local_file_path(data_source, storage_type, rel_path)
    if not abs_path or not abs_path.exists() or not abs_path.is_file():
        return []

    records: List[Dict[str, Any]] = []
    try:
        if ext in {'csv', 'tsv'}:
            delimiter = ',' if ext == 'csv' else '\t'
            with open(abs_path, 'r', encoding='utf-8-sig', newline='') as f:
                reader = csv.DictReader(f, delimiter=delimiter)
                if not reader.fieldnames:
                    return []
                for row in reader:
                    if not row:
                        continue
                    normalized = _normalize_structured_task_data(row)
                    # Skip blank rows to keep row->task mapping predictable.
                    if not any(str(v).strip() for v in normalized.values()):
                        continue
                    records.append(normalized)
            return records

        if ext == 'json':
            with open(abs_path, 'r', encoding='utf-8') as f:
                payload = json.load(f)
            if isinstance(payload, list):
                for item in payload:
                    records.append(_normalize_structured_task_data(item))
            else:
                records.append(_normalize_structured_task_data(payload))
            return records

        if ext == 'jsonl':
            with open(abs_path, 'r', encoding='utf-8') as f:
                for line in f:
                    text = line.strip()
                    if not text:
                        continue
                    records.append(_normalize_structured_task_data(json.loads(text)))
            return records
    except Exception as exc:
        logger.warning(f'Failed parsing structured file {rel_path}: {exc}')
        return []

    # Unknown extension: no structured row expansion.
    return []


def count_structured_task_records(files: List[Dict[str, Any]], data_source, storage_type: str = None) -> int:
    """Count parsed task records for structured files."""
    if str(getattr(data_source, 'data_structure', 'media') or 'media') != 'structured':
        return len(files or [])

    storage_type = storage_type or getattr(data_source, 'storage_type', '')
    total = 0
    for item in files or []:
        total += len(parse_structured_task_data(item, data_source, storage_type=storage_type))
    return total


def scan_local_files_recursive(config: Dict, category: str = None, data_source=None) -> List[Dict[str, Any]]:
    """Recursively scan all files from local storage"""
    # Try to get server_path from data_source.server_path first, then from config
    relative_path = ''
    if data_source and hasattr(data_source, 'server_path') and data_source.server_path:
        relative_path = _extract_relative_path_from_server_path(data_source.server_path)
    
    if not relative_path:
        # Fallback to connection_config (for backward compatibility)
        relative_path = config.get('server_path', '') or config.get('path', '')
        if relative_path.startswith('local-storage://'):
            relative_path = _extract_relative_path_from_server_path(relative_path)
    
    file_filter = config.get('file_filter', '')
    
    if not relative_path:
        return []
    
    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists() or not abs_path.is_dir():
            return []
        
        files = []
        # Parse file filter pattern (may contain comma-separated patterns)
        pattern = parse_file_filter_to_regex(file_filter)
        
        # Statistics for debugging
        stats = {
            'total_files': 0,
            'filtered_by_pattern': 0,
            'accepted': 0
        }
        
        def scan_directory(dir_path: Path, base_abs_path: Path):
            """Recursively scan directory
            
            Args:
                dir_path: Absolute path of the directory to scan
                base_abs_path: Absolute path of the base directory (server_path)
            """
            try:
                for item in dir_path.iterdir():
                    try:
                        if item.is_file():
                            stats['total_files'] += 1
                            
                            # Check file filter pattern
                            if pattern and not pattern.match(item.name):
                                stats['filtered_by_pattern'] += 1
                                logger.debug(f'File {item.name} filtered out by file_filter pattern')
                                continue
                            
                            stats['accepted'] += 1
                            
                            # Calculate relative path from base_abs_path (server_path)
                            # This gives us the path relative to the data source root
                            # For example: if base_abs_path is /home/data/木虱 and file is /home/data/木虱/微信图片_20251216112242.jpg
                            # then file_relative_path should be "微信图片_20251216112242.jpg"
                            try:
                                file_relative_path = str(item.relative_to(base_abs_path))
                            except ValueError:
                                # If relative_to fails (shouldn't happen in normal cases), use just the filename
                                file_relative_path = item.name
                            
                            files.append({
                                'file_type': item.suffix.lstrip('.') or 'unknown',
                                'relative_path': file_relative_path,
                            })
                        elif item.is_dir():
                            # Recursively scan subdirectory
                            scan_directory(item, base_abs_path)
                    except (OSError, PermissionError):
                        # Skip items we can't access
                        continue
            except (OSError, PermissionError):
                # Skip directories we can't access
                pass
        
        # Use absolute path as base for calculating relative paths
        scan_directory(abs_path, abs_path)
        
        # Log statistics for debugging
        if stats['total_files'] > 0:
            logger.info(
                f'Scan statistics for {data_source.name if data_source else "data source"}: '
                f'total={stats["total_files"]}, '
                f'accepted={stats["accepted"]}, '
                f'filtered_by_pattern={stats["filtered_by_pattern"]}'
            )
        
        return files
    except Exception as e:
        logger.error(f'Failed to scan local files recursively: {e}', exc_info=True)
        return []


def scan_minio_files_recursive(config: Dict, category: str = None) -> List[Dict[str, Any]]:
    """Recursively scan all files from MinIO storage"""
    try:
        from minio import Minio
        
        endpoint = config.get('endpoint', '')
        access_key = config.get('access_key', '')
        secret_key = config.get('secret_key', '')
        bucket_name = config.get('bucket_name', '')
        prefix = config.get('prefix', '')
        file_filter = config.get('file_filter', '')
        
        endpoint = endpoint.replace('http://', '').replace('https://', '')
        use_secure = config.get('endpoint', '').startswith('https://')
        
        client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=use_secure)
        
        files = []
        # Parse file filter pattern (may contain comma-separated patterns)
        pattern = parse_file_filter_to_regex(file_filter)
        
        # List all objects recursively
        for obj in client.list_objects(bucket_name, prefix=prefix, recursive=True):
            # Skip if it's a directory (ends with /)
            if obj.object_name.endswith('/'):
                continue
            
            # Get just the filename for pattern matching
            filename = Path(obj.object_name).name
            
            # Check file filter pattern
            if pattern and not pattern.match(filename):
                continue
            
            # Get relative path (remove prefix if exists)
            relative_path = obj.object_name
            if prefix and relative_path.startswith(prefix):
                relative_path = relative_path[len(prefix):].lstrip('/')
            
            file_ext = Path(obj.object_name).suffix.lstrip('.') or 'unknown'
            files.append({
                'file_type': file_ext,
                'relative_path': relative_path,
            })
        
        return files
    except Exception as e:
        logger.error(f'Failed to scan MinIO files recursively: {e}', exc_info=True)
        return []


def scan_client_files_recursive(config: Dict, category: str = None, data_source=None) -> List[Dict[str, Any]]:
    """Recursively scan all files from client upload storage
    
    Client upload files are stored in connection_config.uploaded_files.
    Files are physically stored in DATA_ROOT_DIR/data-sources/{data_source_id}/
    """
    uploaded_files = config.get('uploaded_files', [])
    if not isinstance(uploaded_files, list):
        return []
    
    files = []
    data_root = getattr(settings, 'DATA_ROOT_DIR', None)
    if not data_root:
        data_root = settings.MEDIA_ROOT
    
    data_root = Path(data_root).resolve()
    
    # Parse file filter pattern (may contain comma-separated patterns)
    file_filter = config.get('file_filter', '')
    pattern = parse_file_filter_to_regex(file_filter)
    
    for file_info in uploaded_files:
        try:
            if not isinstance(file_info, dict):
                continue
            
            # Get file path (relative to DATA_ROOT_DIR)
            file_path = file_info.get('path', '')
            file_name = file_info.get('name', '')
            
            # Use path if available, otherwise use name
            if not file_path:
                file_path = file_name
            
            if not file_path:
                continue
            
            # Check file filter pattern
            if pattern and not pattern.match(file_name):
                continue
            
            # Verify file exists on disk
            full_path = data_root / file_path
            try:
                # Resolve path to prevent directory traversal
                full_path = full_path.resolve()
                if not str(full_path).startswith(str(data_root)):
                    logger.warning(f'File path outside data root: {file_path}')
                    continue
                
                if not full_path.exists() or not full_path.is_file():
                    logger.warning(f'File does not exist: {file_path}')
                    continue
            except (OSError, ValueError) as e:
                logger.warning(f'Cannot access file {file_path}: {e}')
                continue
            
            # Get file extension
            file_ext = Path(file_name).suffix.lstrip('.') or 'unknown'
            
            # Extract relative path from data-sources/{id}/ directory
            # file_path is like "data-sources/9/filename.jpg" or "data-sources/9/subdir/filename.jpg"
            # We need to extract the part relative to "data-sources/{id}/"
            # For now, we'll extract the filename or relative path from the data-sources/{id}/ prefix
            # This will be handled in scan_data_source_files_async when formatting the path
            # But to avoid duplication, we should extract the relative part here
            relative_path = file_path
            if data_source and hasattr(data_source, 'id') and data_source.id:
                # Extract path relative to data-sources/{id}/
                prefix = f'data-sources/{data_source.id}/'
                if file_path.startswith(prefix):
                    relative_path = file_path[len(prefix):]
                elif file_path.startswith(f'data-sources/{data_source.id}'):
                    relative_path = file_path[len(f'data-sources/{data_source.id}'):].lstrip('/')
            
            files.append({
                'file_type': file_ext,
                'relative_path': relative_path,  # Relative path from data-sources/{id}/ directory
            })
        except Exception as e:
            logger.warning(f'Error processing file {file_info}: {e}')
            continue
    
    return files


def scan_data_source_files(data_source) -> Dict[str, Any]:
    """Scan all files from a data source and return file list
    
    This function is used when enabling a data source to scan all files
    and store them in the database.
    """
    storage_type = data_source.storage_type
    category = data_source.category
    config = data_source.get_decrypted_config()
    
    # Log scanning parameters for debugging
    logger.info(f'Scanning data source: {data_source.name} (ID: {data_source.id}), '
                f'storage_type: {storage_type}, category: {category}, '
                f'file_filter: {config.get("file_filter", "")}')
    
    # Check if storage type is supported
    if storage_type not in ['local', 'minio', 'client', 'governance_platform']:
        return {
            'success': False,
            'error': f'不支持的存储类型: {storage_type}。目前仅支持服务器文件存储、MinIO分布式存储、客户端上传和数据治理平台',
            'files': []
        }
    
    try:
        if storage_type == 'local':
            files = scan_local_files_recursive(config, category, data_source)
        elif storage_type == 'minio':
            files = scan_minio_files_recursive(config, category)
        elif storage_type == 'client':
            files = scan_client_files_recursive(config, category, data_source)
        elif storage_type == 'governance_platform':
            files = []
            normalized = normalize_governance_config(config)
            page = 1
            seen_relative_paths = set()
            while True:
                result = fetch_governance_page(normalized, page=page, size=normalized['size'])
                page_files = _governance_rows_to_files(result.get('rows') or [])
                if not page_files:
                    break
                for item in page_files:
                    relative_path = item.get('relative_path') or ''
                    if not relative_path or relative_path in seen_relative_paths:
                        continue
                    seen_relative_paths.add(relative_path)
                    files.append({
                        'file_type': item.get('file_type') or 'jpg',
                        'relative_path': relative_path,
                    })
                page += 1
        else:
            return {
                'success': False,
                'error': f'不支持的存储类型: {storage_type}',
                'files': []
            }

        files = _apply_data_structure_strategy(files, data_source, storage_type)
        
        # Log warning if no files found but category is set
        if len(files) == 0 and category:
            logger.warning(
                f'No files found for data source {data_source.name} (ID: {data_source.id}) '
                f'with category={category}. This might be because:\n'
                f'1. Files in the directory do not match the category file extensions\n'
                f'2. File filter rules are too restrictive\n'
                f'3. Category is incorrectly set (e.g., image files with text category)'
            )
        
        return {
            'success': True,
            'files': files,
            'count': len(files)
        }
    except Exception as e:
        logger.error(f'Failed to scan files for data source {data_source.name}: {e}', exc_info=True)
        return {
            'success': False,
            'error': str(e),
            'files': []
        }


def scan_data_source_files_async(data_source_id: int):
    """Async task to scan files from a data source and update database
    
    This function is called asynchronously when enabling a data source.
    It scans all files, stores them in DataSourceFile table, and updates
    the data source status.
    
    Args:
        data_source_id: ID of the data source to scan
    """
    from django.db import transaction
    from .models import DataSource, DataSourceFile
    
    try:
        # Get data source
        data_source = DataSource.objects.get(id=data_source_id)
        
        # Check if still in scanning status (might have been disabled)
        if data_source.enable_status != DataSource.EnableStatus.SCANNING:
            logger.info(f'Data source {data_source_id} is no longer in scanning status, aborting scan')
            return
        
        logger.info(f'Starting async scan for data source: {data_source.name} (ID: {data_source_id})')
        
        # Scan files
        scan_result = scan_data_source_files(data_source)
        
        # Check if still in scanning status (might have been disabled during scan)
        data_source.refresh_from_db()
        if data_source.enable_status != DataSource.EnableStatus.SCANNING:
            logger.info(f'Data source {data_source_id} was disabled during scan, aborting')
            return
        
        if not scan_result.get('success'):
            # Scan failed, set status back to disabled
            with transaction.atomic():
                data_source.enable_status = DataSource.EnableStatus.DISABLED
                data_source.is_enabled = False
                data_source.save(update_fields=['enable_status', 'is_enabled'])
            logger.error(f'Scan failed for data source {data_source_id}: {scan_result.get("error")}')
            return
        
        files = scan_result.get('files', [])
        file_count = len(files)
        
        # Get data source config for path construction
        config = data_source.get_decrypted_config()
        storage_type = data_source.storage_type
        
        # Update database in transaction
        with transaction.atomic():
            # Delete old file records (if any)
            DataSourceFile.objects.filter(data_source=data_source).delete()
            
            # Bulk create file records
            if files:
                file_objects = []
                seen_formatted_paths = set()
                
                for file_info in files:
                    original_path = file_info.get('relative_path', '')
                    
                    # Format path according to local file format for 'local' and 'client' storage types
                    # Path format: local-storage://{data_source_path}/{file_relative_path}
                    if storage_type == 'local':
                        # For local storage, get server_path from data_source.server_path
                        # original_path is relative to server_path (e.g., "subdir/file.jpg" or just "file.jpg")
                        # Format: local-storage://{server_path}/{original_path}
                        if data_source.server_path:
                            # server_path is already in local-storage:// format
                            # Extract the base path and append file path
                            base_path = _extract_relative_path_from_server_path(data_source.server_path)
                            if base_path:
                                # Ensure no duplicate path segments
                                if original_path.startswith(base_path + '/'):
                                    # original_path already contains base_path, use it directly
                                    formatted_path = f"local-storage://{original_path}"
                                else:
                                    formatted_path = f"local-storage://{base_path}/{original_path}"
                            else:
                                formatted_path = f"local-storage://{original_path}"
                        else:
                            # Fallback: original_path is already the full path
                            formatted_path = f"local-storage://{original_path}"
                    elif storage_type == 'client':
                        # For client upload, get server_path from data_source.server_path
                        # original_path from scan_client_files_recursive is now relative to data-sources/{id}/ (e.g., "filename.jpg")
                        # Format: local-storage://{server_path}/{original_path}
                        if data_source.server_path:
                            # server_path is already in local-storage:// format (e.g., "local-storage://data-sources/9")
                            # original_path is already relative to data-sources/{id}/, so just append it
                            formatted_path = f"{data_source.server_path}/{original_path}"
                        else:
                            # Fallback: use data-sources/{id} format
                            formatted_path = f"local-storage://data-sources/{data_source_id}/{original_path}"
                    else:
                        # For other storage types (e.g., minio), keep original path
                        formatted_path = original_path

                    # 防止上游返回重复路径触发唯一索引冲突
                    if not formatted_path or formatted_path in seen_formatted_paths:
                        continue
                    seen_formatted_paths.add(formatted_path)
                    
                    file_objects.append(
                        DataSourceFile(
                            data_source=data_source,
                            file_type=file_info.get('file_type', 'unknown'),
                            relative_path=formatted_path
                        )
                    )
                
                # Use bulk_create with batch_size for better performance
                DataSourceFile.objects.bulk_create(file_objects, batch_size=1000)
                file_count = len(file_objects)
                logger.info(f'Successfully created {file_count} file records for data source {data_source_id}')
            
            parsed_task_count = file_count
            if str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured':
                parsed_task_count = count_structured_task_records(files, data_source, storage_type=storage_type)

            # Update data source status and data count
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
            data_source.data_count = parsed_task_count
            data_source.save(update_fields=['enable_status', 'is_enabled', 'data_count'])
        
        logger.info(
            f'Async scan completed for data source {data_source_id}: '
            f'files={file_count}, parsed_tasks={data_source.data_count}'
        )
        
    except DataSource.DoesNotExist:
        logger.error(f'Data source {data_source_id} not found')
    except Exception as e:
        logger.error(f'Failed to scan data source {data_source_id}: {e}', exc_info=True)
        # Try to set status back to disabled on error
        try:
            data_source = DataSource.objects.get(id=data_source_id)
            with transaction.atomic():
                data_source.enable_status = DataSource.EnableStatus.DISABLED
                data_source.is_enabled = False
                data_source.save(update_fields=['enable_status', 'is_enabled'])
        except Exception:
            pass


def apply_selected_files_async(data_source_id: int):
    """Apply selected_data_items from connection_config to DataSourceFile table (async).

    Called after "确认创建" (confirm create) when the user has chosen files in step 5.
    - On entry, data source is already in SCANNING (启用中).
    - On success: sets enable_status=ENABLED (已启用), is_enabled=True.
    - On exception: sets enable_status=ERROR (异常), is_enabled=False.
    """
    from django.db import transaction
    from .models import DataSource, DataSourceFile

    try:
        data_source = DataSource.objects.get(id=data_source_id)
    except DataSource.DoesNotExist:
        logger.error(f'Data source {data_source_id} not found for apply_selected_files')
        return

    try:
        config = data_source.get_decrypted_config()
        selected_data_items = config.get('selected_data_items') or []
        if not isinstance(selected_data_items, list):
            logger.warning(f'Data source {data_source_id}: selected_data_items is not a list, skipping apply')
            data_source.enable_status = DataSource.EnableStatus.ERROR
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])
            return

        storage_type = data_source.storage_type
        logger.info(f'Applying {len(selected_data_items)} selected files for data source {data_source.name} (ID: {data_source_id})')

        with transaction.atomic():
            DataSourceFile.objects.filter(data_source=data_source).delete()

            file_objects = []
            seen_formatted_paths = set()
            skipped_invalid_structured = 0
            structured_count_inputs = []
            if selected_data_items:
                for item in selected_data_items:
                    if isinstance(item, dict):
                        original_path = item.get('relative_path') or item.get('path') or ''
                    else:
                        original_path = str(item or '').strip()
                    if not original_path:
                        continue
                    file_ext = Path(
                        _extract_relative_path_from_server_path(original_path)
                        if original_path.startswith('local-storage://')
                        else original_path
                    ).suffix.lstrip('.') or 'unknown'

                    # Keep selected-file flow aligned with structured scan behavior.
                    if str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured':
                        if not _validate_structured_file_content(
                            {'relative_path': original_path, 'file_type': file_ext},
                            data_source,
                            storage_type,
                        ):
                            skipped_invalid_structured += 1
                            continue

                    if storage_type == 'local':
                        base_path = _extract_relative_path_from_server_path(data_source.server_path or '')
                        if base_path:
                            if original_path.startswith('local-storage://'):
                                formatted_path = original_path
                            elif original_path.startswith(base_path + '/'):
                                formatted_path = f"local-storage://{original_path}"
                            else:
                                formatted_path = f"local-storage://{base_path}/{original_path}"
                        else:
                            formatted_path = f"local-storage://{original_path}" if not original_path.startswith('local-storage://') else original_path
                    elif storage_type == 'client':
                        if data_source.server_path:
                            if original_path.startswith('local-storage://') or original_path.startswith('data-sources/'):
                                formatted_path = f"local-storage://{original_path}" if not original_path.startswith('local-storage://') else original_path
                            else:
                                formatted_path = f"{data_source.server_path}/{original_path}"
                        else:
                            formatted_path = f"local-storage://data-sources/{data_source_id}/{original_path}"
                    else:
                        formatted_path = original_path

                    if not formatted_path or formatted_path in seen_formatted_paths:
                        continue
                    seen_formatted_paths.add(formatted_path)

                    file_objects.append(
                        DataSourceFile(
                            data_source=data_source,
                            file_type=file_ext[:50],
                            relative_path=formatted_path[:1000],
                        )
                    )
                    structured_count_inputs.append({'relative_path': original_path, 'file_type': file_ext})

                if file_objects:
                    DataSourceFile.objects.bulk_create(file_objects, batch_size=1000)
                    logger.info(f'Applied {len(file_objects)} file records for data source {data_source_id}')
                if skipped_invalid_structured:
                    logger.warning(
                        f'Data source {data_source_id} skipped {skipped_invalid_structured} '
                        'selected structured files due to parse validation failure'
                    )

            parsed_task_count = len(file_objects)
            if str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured':
                parsed_task_count = count_structured_task_records(
                    structured_count_inputs,
                    data_source,
                    storage_type=storage_type,
                )

            data_source.data_count = parsed_task_count
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
            data_source.save(update_fields=['data_count', 'enable_status', 'is_enabled'])

        logger.info(
            f'Apply selected files completed for data source {data_source_id}: '
            f'data_count={data_source.data_count}, status=已启用'
        )
    except Exception as e:
        logger.error(f'Apply selected files failed for data source {data_source_id}: {e}', exc_info=True)
        try:
            data_source.refresh_from_db()
            data_source.enable_status = DataSource.EnableStatus.ERROR
            data_source.is_enabled = False
            data_source.save(update_fields=['enable_status', 'is_enabled'])
        except Exception:
            pass

