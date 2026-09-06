import hashlib
import math
import re
import time
from pathlib import Path

import django_rq
from django.conf import settings
from django.utils import timezone

from core import redis as core_redis
from data_sources.models import BimPreviewAsset

from .blackhole import get_blackhole_client
from .source import resolve_source_file


def build_blackhole_file_name(
    data_source_id: int,
    source_path: str,
    fingerprint: str,
    file_name: str,
) -> str:
    """Avoid filename collisions between data sources in one global BlackHole folder."""
    original = Path(str(file_name or 'model.ifc')).name
    stem = re.sub(r'[^A-Za-z0-9._-]+', '_', Path(original).stem).strip('._') or 'model'
    suffix = Path(original).suffix.lower()
    path_hash = hashlib.sha256(str(source_path or '').encode('utf-8')).hexdigest()[:12]
    prefix = f'ds{data_source_id}-{path_hash}-{fingerprint[:12]}-'
    max_stem = max(1, 240 - len(prefix) - len(suffix))
    return f'{prefix}{stem[:max_stem]}{suffix}'


def _update_asset(asset_id: int, fingerprint: str, **fields) -> bool:
    fields['updated_at'] = timezone.now()
    return bool(
        BimPreviewAsset.objects.filter(
            id=asset_id,
            source_fingerprint=fingerprint,
        )
        .exclude(status=BimPreviewAsset.Status.CLEANUP_PENDING)
        .update(**fields)
    )


def _safe_error(error: Exception) -> str:
    message = str(error or 'BIM 预览处理失败')
    message = re.sub(r'([?&](?:token|signature|secret|password)=[^&\s]+)', '', message, flags=re.I)
    return message[:1000]


def _job_lock_key(asset_id: int, fingerprint: str) -> str:
    return f'bim-preview:asset:{asset_id}:{fingerprint}'


def process_bim_preview_asset(asset_id: int, fingerprint: str, action: str = 'upload') -> None:
    """Upload one source version, convert it once, and persist stage progress."""
    lock_key = _job_lock_key(asset_id, fingerprint)
    try:
        asset = BimPreviewAsset.objects.select_related('data_source').filter(id=asset_id).first()
        if not asset or asset.source_fingerprint != fingerprint or not asset.data_source:
            return
        source = resolve_source_file(asset.data_source, asset.source_path)
        if source.fingerprint != fingerprint:
            raise ValueError('源文件已发生变化，请重新预览')

        client = get_blackhole_client()
        dataset_id = asset.blackhole_dataset_id
        if action == 'upload' or not dataset_id:
            if source.size is None or source.size <= 0:
                raise ValueError('BIM 文件大小无效')
            chunk_size = max(1, int(settings.BLACKHOLE_CHUNK_SIZE))
            blob_count = max(1, math.ceil(source.size / chunk_size))
            upload_name = build_blackhole_file_name(
                asset.data_source_id,
                source.source_path,
                fingerprint,
                source.file_name,
            )
            if not _update_asset(
                asset_id,
                fingerprint,
                status=BimPreviewAsset.Status.UPLOADING,
                progress=0,
                error_message='',
            ):
                return
            ticket = client.create_upload_ticket(
                file_name=upload_name,
                file_size=source.size,
                blob_count=blob_count,
            )
            dataset_id = str(ticket['dataSetId'])
            if not _update_asset(
                asset_id,
                fingerprint,
                blackhole_file_id=str(ticket['fileId']),
                blackhole_dataset_id=dataset_id,
            ):
                return
            with source.open() as stream:
                for index in range(blob_count):
                    chunk = stream.read(chunk_size)
                    if not chunk:
                        raise ValueError('读取 BIM 文件时提前结束')
                    client.append_chunk(ticket, chunk=chunk, file_name=upload_name, index=index)
                    if not _update_asset(
                        asset_id,
                        fingerprint,
                        progress=min(100, math.floor(((index + 1) / blob_count) * 100)),
                    ):
                        return

        if not _update_asset(
            asset_id,
            fingerprint,
            status=BimPreviewAsset.Status.CONVERTING,
            progress=0,
            error_message='',
        ):
            return
        client.queue_conversion(dataset_id)

        deadline = time.monotonic() + int(settings.BLACKHOLE_CONVERT_TIMEOUT_SECONDS)
        while time.monotonic() < deadline:
            state, progress, error_message = client.get_conversion_state(dataset_id)
            if state == 'ready':
                _update_asset(
                    asset_id,
                    fingerprint,
                    status=BimPreviewAsset.Status.READY,
                    progress=100,
                    error_message='',
                )
                return
            if state == 'failed':
                raise RuntimeError(error_message or '黑洞模型转换失败')
            if not _update_asset(asset_id, fingerprint, progress=progress):
                return
            time.sleep(max(1, int(settings.BLACKHOLE_CONVERT_POLL_SECONDS)))
        raise TimeoutError('黑洞模型转换超时')
    except Exception as exc:
        _update_asset(
            asset_id,
            fingerprint,
            status=BimPreviewAsset.Status.FAILED,
            progress=0,
            error_message=_safe_error(exc),
        )
        raise
    finally:
        core_redis.redis_delete(lock_key)


def enqueue_bim_preview_asset(asset_id: int, fingerprint: str, action: str) -> bool:
    """Enqueue one job per asset version; return False when Redis/RQ is unavailable."""
    if not core_redis.redis_connected() or core_redis._redis is None:
        return False
    lock_key = _job_lock_key(asset_id, fingerprint)
    ttl = max(300, int(settings.BLACKHOLE_CONVERT_TIMEOUT_SECONDS) + 600)
    acquired = core_redis._redis.set(lock_key, '1', nx=True, ex=ttl)
    if not acquired:
        return True
    try:
        queue = django_rq.get_queue(getattr(settings, 'SERVICE_QUEUE_NAME', 'default'))
        queue.enqueue(
            process_bim_preview_asset,
            asset_id,
            fingerprint,
            action,
            job_id=f'bim-preview-{asset_id}-{fingerprint[:16]}',
            job_timeout=ttl,
            failure_ttl=settings.RQ_FAILED_JOB_TTL,
        )
    except Exception:
        core_redis.redis_delete(lock_key)
        raise
    return True
