import hashlib
import ftplib
import posixpath
import tempfile
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, ContextManager
from urllib.parse import urlparse

import requests
from django.conf import settings
from data_sources.local_storage_access import get_data_root_dir
from data_sources.utils import (
    _create_minio_client,
    _create_sftp_connection,
    extract_ftp_file_path,
    extract_minio_object_path,
    extract_sftp_file_path,
)


def fingerprint_from_metadata(storage_type: str, *, size: int | None, version: str) -> str:
    """Build a stable, storage-scoped source-version fingerprint."""
    payload = f'{storage_type}\0{size if size is not None else ""}\0{version or ""}'
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()


@dataclass(frozen=True)
class ResolvedSource:
    source_path: str
    file_name: str
    size: int | None
    fingerprint: str
    _open_stream: Callable[[], ContextManager[BinaryIO]]

    def open(self) -> ContextManager[BinaryIO]:
        return self._open_stream()


def _assert_path_within(path: Path, root: Path) -> Path:
    resolved_path = path.resolve()
    resolved_root = root.resolve()
    try:
        resolved_path.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError('文件路径不属于当前数据源') from exc
    return resolved_path


def _assert_file_within(path: Path, root: Path) -> Path:
    resolved_path = _assert_path_within(path, root)
    if not resolved_path.is_file():
        raise FileNotFoundError(f'文件不存在: {resolved_path.name}')
    return resolved_path


def _resolve_client_source(data_source, raw_path: str) -> ResolvedSource:
    normalized = str(raw_path or '').strip().replace('\\', '/')
    if normalized.startswith('local-storage://'):
        normalized = normalized[len('local-storage://'):]
    normalized = normalized.lstrip('/')
    source_prefix = f'data-sources/{data_source.id}/'
    if normalized.startswith('data-sources/') and not normalized.startswith(source_prefix):
        raise ValueError('文件路径不属于当前数据源')
    source_path = (
        normalized[len(source_prefix):].lstrip('/')
        if normalized.startswith(source_prefix)
        else _clean_remote_relative_path(normalized)
    )
    if not source_path:
        raise ValueError('文件路径不能为空')
    source_root = get_data_root_dir() / 'data-sources' / str(data_source.id)
    absolute_path = _assert_file_within(source_root / source_path, source_root)
    stat_result = absolute_path.stat()

    @contextmanager
    def open_stream():
        with absolute_path.open('rb') as stream:
            yield stream

    return ResolvedSource(
        source_path=source_path.replace('\\', '/'),
        file_name=absolute_path.name,
        size=stat_result.st_size,
        fingerprint=fingerprint_from_metadata(
            'client',
            size=stat_result.st_size,
            version=str(stat_result.st_mtime_ns),
        ),
        _open_stream=open_stream,
    )


def _local_relative_path(raw_path: str) -> str:
    normalized = str(raw_path or '').strip().replace('\\', '/')
    if normalized.startswith('local-storage://'):
        normalized = normalized[len('local-storage://'):]
    return normalized.lstrip('/')


def _resolve_local_source(data_source, raw_path: str) -> ResolvedSource:
    config = data_source.get_decrypted_config() or {}
    root_value = data_source.server_path or config.get('server_path') or config.get('path') or ''
    root_relative = _local_relative_path(root_value).rstrip('/')
    if not root_relative:
        raise ValueError('本地数据源根路径未配置')

    requested = _local_relative_path(raw_path)
    if requested == root_relative:
        source_path = ''
    elif requested.startswith(f'{root_relative}/'):
        source_path = requested[len(root_relative) + 1:]
    else:
        source_path = requested
    if not source_path:
        raise ValueError('文件路径不能为空')

    source_root = _assert_path_within(get_data_root_dir() / root_relative, get_data_root_dir())
    if not source_root.is_dir():
        raise ValueError('本地数据源根路径不是目录')
    absolute_path = _assert_file_within(source_root / source_path, source_root)
    stat_result = absolute_path.stat()

    @contextmanager
    def open_stream():
        with absolute_path.open('rb') as stream:
            yield stream

    return ResolvedSource(
        source_path=source_path.replace('\\', '/'),
        file_name=absolute_path.name,
        size=stat_result.st_size,
        fingerprint=fingerprint_from_metadata(
            'local',
            size=stat_result.st_size,
            version=str(stat_result.st_mtime_ns),
        ),
        _open_stream=open_stream,
    )


def _clean_remote_relative_path(value: str) -> str:
    normalized = str(value or '').strip().replace('\\', '/').lstrip('/')
    parts = [part for part in normalized.split('/') if part not in {'', '.'}]
    if not parts or '..' in parts:
        raise ValueError('远程文件路径无效')
    return '/'.join(parts)


def _resolve_minio_source(data_source, raw_path: str) -> ResolvedSource:
    source_path = _clean_remote_relative_path(
        extract_minio_object_path(raw_path, data_source_id=data_source.id)
    )
    config = data_source.get_decrypted_config() or {}
    bucket_name = str(config.get('bucket_name') or '').strip()
    if not bucket_name:
        raise ValueError('MinIO bucket_name 未配置')
    root_prefix = str(config.get('prefix') or '').strip().strip('/')
    object_name = '/'.join(part for part in (root_prefix, source_path) if part)
    client = _create_minio_client(config)
    metadata = client.stat_object(bucket_name, object_name)
    size = int(getattr(metadata, 'size', 0) or 0)
    version = str(getattr(metadata, 'version_id', '') or '').strip()
    if not version:
        etag = str(getattr(metadata, 'etag', '') or '').strip()
        modified = getattr(metadata, 'last_modified', None)
        modified_value = modified.isoformat() if modified else ''
        version = f'{etag}:{modified_value}'

    @contextmanager
    def open_stream():
        response = client.get_object(bucket_name, object_name)
        try:
            yield response
        finally:
            response.close()
            response.release_conn()

    return ResolvedSource(
        source_path=source_path,
        file_name=posixpath.basename(source_path),
        size=size,
        fingerprint=fingerprint_from_metadata('minio', size=size, version=version),
        _open_stream=open_stream,
    )


def _resolve_sftp_source(data_source, raw_path: str) -> ResolvedSource:
    source_path = _clean_remote_relative_path(
        extract_sftp_file_path(raw_path, data_source_id=data_source.id)
    )
    config = data_source.get_decrypted_config() or {}
    root_path = str(config.get('remote_path') or '/').strip().rstrip('/') or '/'
    full_path = posixpath.join(root_path, source_path)
    ssh, sftp = _create_sftp_connection(config)
    try:
        metadata = sftp.stat(full_path)
        size = int(getattr(metadata, 'st_size', 0) or 0)
        mtime = str(getattr(metadata, 'st_mtime', 0) or 0)
    finally:
        sftp.close()
        ssh.close()

    @contextmanager
    def open_stream():
        stream_ssh, stream_sftp = _create_sftp_connection(config)
        try:
            with stream_sftp.open(full_path, 'rb') as remote_stream:
                yield remote_stream
        finally:
            stream_sftp.close()
            stream_ssh.close()

    return ResolvedSource(
        source_path=source_path,
        file_name=posixpath.basename(source_path),
        size=size,
        fingerprint=fingerprint_from_metadata('sftp', size=size, version=mtime),
        _open_stream=open_stream,
    )


def _create_ftp_connection(config):
    host = str(config.get('host') or '').strip()
    if not host:
        raise ValueError('FTP host 未配置')
    ftp = ftplib.FTP()
    ftp.connect(host, int(config.get('port') or 21), timeout=30)
    ftp.login(str(config.get('username') or ''), str(config.get('password') or ''))
    return ftp


def _close_ftp(ftp) -> None:
    try:
        ftp.quit()
    except Exception:
        ftp.close()


def _resolve_ftp_source(data_source, raw_path: str) -> ResolvedSource:
    source_path = _clean_remote_relative_path(
        extract_ftp_file_path(raw_path, data_source_id=data_source.id)
    )
    config = data_source.get_decrypted_config() or {}
    root_path = str(config.get('remote_path') or '/').strip().rstrip('/') or '/'
    full_path = posixpath.join(root_path, source_path)
    ftp = _create_ftp_connection(config)
    try:
        size_value = ftp.size(full_path)
        size = int(size_value) if size_value is not None else None
        try:
            modified = str(ftp.sendcmd(f'MDTM {full_path}') or '').removeprefix('213').strip()
        except ftplib.all_errors:
            modified = ''
    finally:
        _close_ftp(ftp)

    @contextmanager
    def open_stream():
        stream_ftp = _create_ftp_connection(config)
        spool = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024, mode='w+b')
        try:
            stream_ftp.retrbinary(f'RETR {full_path}', spool.write, blocksize=1024 * 1024)
            spool.seek(0)
            yield spool
        finally:
            spool.close()
            _close_ftp(stream_ftp)

    return ResolvedSource(
        source_path=source_path,
        file_name=posixpath.basename(source_path),
        size=size,
        fingerprint=fingerprint_from_metadata('ftp', size=size, version=modified),
        _open_stream=open_stream,
    )


def _http_version(headers) -> tuple[int | None, str]:
    length_value = str(headers.get('Content-Length') or '').strip()
    try:
        size = int(length_value) if length_value else None
    except ValueError:
        size = None
    etag = str(headers.get('ETag') or '').strip()
    modified = str(headers.get('Last-Modified') or '').strip()
    return size, etag or modified


def _resolve_http_source(raw_path: str) -> ResolvedSource:
    url = str(raw_path or '').strip()
    parsed = urlparse(url)
    if parsed.scheme not in {'http', 'https'} or not parsed.netloc:
        raise ValueError('在线文件 URL 无效')

    timeout = int(getattr(settings, 'BLACKHOLE_SOURCE_TIMEOUT_SECONDS', 60))
    verify = getattr(settings, 'VERIFY_SSL_CERTS', True)
    response = requests.head(url, allow_redirects=True, timeout=timeout, verify=verify)
    response.raise_for_status()
    size, version = _http_version(response.headers)
    if not version:
        hash_response = requests.get(url, stream=True, timeout=timeout, verify=verify)
        try:
            hash_response.raise_for_status()
            digest = hashlib.sha256()
            hashed_size = 0
            for chunk in hash_response.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    digest.update(chunk)
                    hashed_size += len(chunk)
            version = f'sha256:{digest.hexdigest()}'
            if size is None:
                size, _ = _http_version(hash_response.headers)
                if size is None:
                    size = hashed_size
        finally:
            hash_response.close()

    @contextmanager
    def open_stream():
        body_response = requests.get(url, stream=True, timeout=timeout, verify=verify)
        try:
            body_response.raise_for_status()
            yield body_response.raw
        finally:
            body_response.close()

    return ResolvedSource(
        source_path=url,
        file_name=posixpath.basename(parsed.path) or 'model.ifc',
        size=size,
        fingerprint=fingerprint_from_metadata('http', size=size, version=version),
        _open_stream=open_stream,
    )


def resolve_source_file(data_source, raw_path: str) -> ResolvedSource:
    if data_source.storage_type in {'client', 'api_interface'}:
        return _resolve_client_source(data_source, raw_path)
    if data_source.storage_type == 'local':
        return _resolve_local_source(data_source, raw_path)
    if data_source.storage_type == 'minio':
        return _resolve_minio_source(data_source, raw_path)
    if data_source.storage_type == 'sftp':
        return _resolve_sftp_source(data_source, raw_path)
    if data_source.storage_type == 'ftp':
        return _resolve_ftp_source(data_source, raw_path)
    if data_source.storage_type == 'governance_platform':
        return _resolve_http_source(raw_path)
    raise ValueError(f'暂不支持的数据源类型: {data_source.storage_type}')
