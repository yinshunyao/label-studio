from django.db import transaction

from data_sources.models import BimPreviewAsset

from .source import resolve_source_file


def decide_asset_action(status: str, current_fingerprint: str, next_fingerprint: str, has_dataset: bool) -> str:
    """Return the smallest operation needed for a preview asset."""
    if current_fingerprint != next_fingerprint or not has_dataset:
        return 'upload'
    if status == BimPreviewAsset.Status.READY:
        return 'reuse'
    if status in {
        BimPreviewAsset.Status.PENDING,
        BimPreviewAsset.Status.UPLOADING,
        BimPreviewAsset.Status.CONVERTING,
    }:
        return 'join'
    if status == BimPreviewAsset.Status.FAILED:
        return 'reconvert'
    return 'upload'


def prepare_asset(data_source, raw_path: str) -> tuple[BimPreviewAsset, str]:
    """Resolve a source version and atomically decide whether to reuse or process it."""
    resolved = resolve_source_file(data_source, raw_path)
    with transaction.atomic():
        asset, created = BimPreviewAsset.objects.select_for_update().get_or_create(
            data_source=data_source,
            source_path=resolved.source_path,
            defaults={
                'source_fingerprint': resolved.fingerprint,
                'source_size': resolved.size,
                'status': BimPreviewAsset.Status.PENDING,
                'progress': 0,
            },
        )
        if created:
            return asset, 'upload'

        action = decide_asset_action(
            asset.status,
            asset.source_fingerprint,
            resolved.fingerprint,
            bool(asset.blackhole_dataset_id),
        )
        if action in {'reuse', 'join'}:
            return asset, action

        asset.source_fingerprint = resolved.fingerprint
        asset.source_size = resolved.size
        asset.status = BimPreviewAsset.Status.PENDING
        asset.progress = 0
        asset.error_message = ''
        if action == 'upload':
            asset.blackhole_file_id = ''
            asset.blackhole_dataset_id = ''
        asset.save(
            update_fields=[
                'source_fingerprint',
                'source_size',
                'status',
                'progress',
                'error_message',
                'blackhole_file_id',
                'blackhole_dataset_id',
                'updated_at',
            ]
        )
        return asset, action


def asset_payload(asset: BimPreviewAsset) -> dict:
    return {
        'asset_id': asset.id,
        'data_source_id': asset.data_source_id,
        'source_path': asset.source_path,
        'status': asset.status,
        'progress': asset.progress,
        'error': asset.error_message,
    }
