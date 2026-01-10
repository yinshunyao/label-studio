"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
from pathlib import Path
from typing import Dict, List, Any
from django.conf import settings

logger = logging.getLogger(__name__)


def get_data_root_dir():
    """Get the data root directory for local storage"""
    data_root = getattr(settings, 'DATA_ROOT_DIR', None)
    if not data_root:
        raise ValueError('DATA_ROOT_DIR 未配置')
    return Path(data_root).resolve()


def get_absolute_path(relative_path):
    """Convert relative path to absolute path, ensuring it's under DATA_ROOT_DIR"""
    if not relative_path:
        return get_data_root_dir()
    
    data_root = get_data_root_dir()
    # Join and resolve to prevent directory traversal
    full_path = (data_root / relative_path).resolve()
    # Ensure the resolved path is still under data_root
    if not str(full_path).startswith(str(data_root)):
        raise ValueError('路径超出数据根目录范围')
    return full_path


def test_storage_connection(data_source) -> Dict[str, Any]:
    """Test connection to a data source based on its storage type"""
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    try:
        if storage_type == 'local':
            return test_local_storage(config)
        elif storage_type == 'minio':
            return test_minio_storage(config)
        elif storage_type == 'sftp':
            return test_sftp_storage(config)
        elif storage_type == 'client':
            return {'success': True, 'message': '客户端上传无需连接测试'}
        else:
            return {'success': False, 'error': f'不支持的存储类型: {storage_type}'}
    except Exception as e:
        logger.error(f'Connection test failed for {data_source.name}: {e}', exc_info=True)
        return {'success': False, 'error': str(e)}


def test_local_storage(config: Dict) -> Dict[str, Any]:
    """Test local storage connection using relative path"""
    relative_path = config.get('server_path', '') or config.get('path', '')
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


def list_storage_files(data_source, limit: int = 100) -> Dict[str, Any]:
    """List files from a data source"""
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    try:
        if storage_type == 'local':
            return list_local_files(config, limit)
        elif storage_type == 'minio':
            return list_minio_files(config, limit)
        elif storage_type == 'sftp':
            return list_sftp_files(config, limit)
        else:
            return {'success': False, 'error': f'不支持的存储类型: {storage_type}', 'files': []}
    except Exception as e:
        logger.error(f'Failed to list files for {data_source.name}: {e}', exc_info=True)
        return {'success': False, 'error': str(e), 'files': []}


def list_local_files(config: Dict, limit: int = 100) -> Dict[str, Any]:
    """List files from local storage using relative path"""
    relative_path = config.get('server_path', '') or config.get('path', '')
    file_filter = config.get('file_filter', '')
    
    if not relative_path:
        return {'success': False, 'error': '服务器路径不能为空', 'files': []}
    
    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists() or not abs_path.is_dir():
            return {'success': False, 'error': '路径不存在或不是目录', 'files': []}
        
        files = []
        directories = []
        import re
        pattern = re.compile(file_filter) if file_filter else None
        
        for item in sorted(abs_path.iterdir()):
            try:
                if item.is_file():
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
    }
    return category_extensions.get(category.lower(), [])


def is_file_type_supported(file_path: str, category: str) -> bool:
    """Check if file type is supported for the given category"""
    if not category:
        return True  # If no category specified, accept all files
    
    extensions = get_category_file_extensions(category)
    if not extensions:
        return True  # If no extensions defined for category, accept all files
    
    file_ext = Path(file_path).suffix.lower()
    return file_ext in extensions


def scan_local_files_recursive(config: Dict, category: str = None) -> List[Dict[str, Any]]:
    """Recursively scan all files from local storage"""
    relative_path = config.get('server_path', '') or config.get('path', '')
    file_filter = config.get('file_filter', '')
    
    if not relative_path:
        return []
    
    try:
        abs_path = get_absolute_path(relative_path)
        if not abs_path.exists() or not abs_path.is_dir():
            return []
        
        files = []
        import re
        # Convert wildcard pattern to regex if needed
        if file_filter:
            # If it looks like a wildcard pattern (contains * or ?), convert it
            if '*' in file_filter or '?' in file_filter:
                regex_pattern = wildcard_to_regex(file_filter)
            else:
                regex_pattern = file_filter
            pattern = re.compile(regex_pattern, re.IGNORECASE)
        else:
            pattern = None
        
        def scan_directory(dir_path: Path, base_relative_path: str):
            """Recursively scan directory"""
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
                            
                            file_relative_path = str(Path(base_relative_path) / item.name) if base_relative_path else item.name
                            files.append({
                                'file_type': item.suffix.lstrip('.') or 'unknown',
                                'relative_path': file_relative_path,
                            })
                        elif item.is_dir():
                            # Recursively scan subdirectory
                            sub_relative_path = str(Path(base_relative_path) / item.name) if base_relative_path else item.name
                            scan_directory(item, sub_relative_path)
                    except (OSError, PermissionError):
                        # Skip items we can't access
                        continue
            except (OSError, PermissionError):
                # Skip directories we can't access
                pass
        
        scan_directory(abs_path, relative_path)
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
        import re
        # Convert wildcard pattern to regex if needed
        if file_filter:
            # If it looks like a wildcard pattern (contains * or ?), convert it
            if '*' in file_filter or '?' in file_filter:
                regex_pattern = wildcard_to_regex(file_filter)
            else:
                regex_pattern = file_filter
            pattern = re.compile(regex_pattern, re.IGNORECASE)
        else:
            pattern = None
        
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
            
            # Check file type based on category
            if category and not is_file_type_supported(obj.object_name, category):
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


def scan_data_source_files(data_source) -> Dict[str, Any]:
    """Scan all files from a data source and return file list
    
    This function is used when enabling a data source to scan all files
    and store them in the database.
    """
    storage_type = data_source.storage_type
    category = data_source.category
    config = data_source.get_decrypted_config()
    
    # Check if storage type is supported
    if storage_type not in ['local', 'minio']:
        return {
            'success': False,
            'error': f'不支持的存储类型: {storage_type}。目前仅支持服务器文件存储和MinIO分布式存储',
            'files': []
        }
    
    try:
        if storage_type == 'local':
            files = scan_local_files_recursive(config, category)
        elif storage_type == 'minio':
            files = scan_minio_files_recursive(config, category)
        else:
            return {
                'success': False,
                'error': f'不支持的存储类型: {storage_type}',
                'files': []
            }
        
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
        
        # Update database in transaction
        with transaction.atomic():
            # Delete old file records (if any)
            DataSourceFile.objects.filter(data_source=data_source).delete()
            
            # Bulk create file records
            if files:
                file_objects = [
                    DataSourceFile(
                        data_source=data_source,
                        file_type=file_info.get('file_type', 'unknown'),
                        relative_path=file_info.get('relative_path', '')
                    )
                    for file_info in files
                ]
                # Use bulk_create with batch_size for better performance
                DataSourceFile.objects.bulk_create(file_objects, batch_size=1000)
                logger.info(f'Successfully created {file_count} file records for data source {data_source_id}')
            
            # Update data source status and data count
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
            data_source.data_count = file_count
            data_source.save(update_fields=['enable_status', 'is_enabled', 'data_count'])
        
        logger.info(f'Async scan completed for data source {data_source_id}: {file_count} files found')
        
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

