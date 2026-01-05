"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
from pathlib import Path
from typing import Dict, List, Any

logger = logging.getLogger(__name__)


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
    """Test local storage connection"""
    path = config.get('path', '')
    if not path:
        return {'success': False, 'error': '服务器路径不能为空'}
    
    try:
        path_obj = Path(path)
        if not path_obj.exists():
            return {'success': False, 'error': f'路径不存在: {path}'}
        if not path_obj.is_dir():
            return {'success': False, 'error': f'路径不是目录: {path}'}
        if not os.access(path, os.R_OK):
            return {'success': False, 'error': f'路径不可读: {path}'}
        
        # Try to list files
        files = list(path_obj.iterdir())[:10]  # Just check first 10 files
        return {'success': True, 'message': f'连接成功，找到 {len(files)} 个文件/目录'}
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
    """List files from local storage"""
    path = config.get('path', '')
    file_filter = config.get('file_filter', '')
    
    if not path:
        return {'success': False, 'error': '服务器路径不能为空', 'files': []}
    
    try:
        path_obj = Path(path)
        if not path_obj.exists() or not path_obj.is_dir():
            return {'success': False, 'error': '路径不存在或不是目录', 'files': []}
        
        files = []
        import re
        pattern = re.compile(file_filter) if file_filter else None
        
        for item in path_obj.iterdir():
            if item.is_file():
                if pattern and not pattern.match(item.name):
                    continue
                stat = item.stat()
                files.append({
                    'name': item.name,
                    'type': item.suffix or 'unknown',
                    'size': stat.st_size,
                    'last_modified': stat.st_mtime,
                })
                if len(files) >= limit:
                    break
        
        return {'success': True, 'files': files, 'total': len(files)}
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

