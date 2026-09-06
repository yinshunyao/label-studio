import base64
import json
import math
import threading
import time
from urllib.parse import urljoin

import requests
from django.conf import settings

from .cache import RedisTokenStore, TokenCache


class BlackHoleError(RuntimeError):
    pass


def _safe_message(payload, fallback: str) -> str:
    if isinstance(payload, dict):
        message = payload.get('errMsg') or payload.get('message')
        if isinstance(message, str) and message.strip():
            return message.strip()[:1000]
    return fallback


def _jwt_expires_in(token: str) -> int | None:
    try:
        payload_part = token.split('.')[1]
        payload_part += '=' * (-len(payload_part) % 4)
        payload = json.loads(base64.urlsafe_b64decode(payload_part).decode('utf-8'))
        expires_at = int(payload.get('exp') or 0)
        if expires_at > 0:
            return max(1, expires_at - int(time.time()))
    except (IndexError, TypeError, ValueError, json.JSONDecodeError):
        return None
    return None


class BlackHoleTokenProvider:
    def __init__(self, *, session=None):
        self.session = session or requests.Session()
        self._cache = TokenCache(self._fetch, shared_store=RedisTokenStore())

    def _fetch(self) -> dict:
        base_url = str(settings.BLACKHOLE_BASE_URL or '').rstrip('/')
        if not base_url:
            raise BlackHoleError('黑洞服务未配置')
        auth_mode = str(settings.BLACKHOLE_AUTH_MODE or 'account').lower()
        if auth_mode == 'account':
            path = '/blackHole3D/basic/account/getToken'
            payload = {
                'UserNameOrPhone': settings.BLACKHOLE_USERNAME,
                'Password': settings.BLACKHOLE_PASSWORD,
            }
        elif auth_mode == 'client':
            path = '/blackHole3D/basic/account/getTokenByClientId'
            payload = {
                'clientId': settings.BLACKHOLE_CLIENT_ID,
                'secretKey': settings.BLACKHOLE_SECRET_KEY,
                'userId': settings.BLACKHOLE_USER_ID,
            }
        else:
            raise BlackHoleError('BLACKHOLE_AUTH_MODE 仅支持 account 或 client')

        response = self.session.post(
            f'{base_url}{path}',
            json=payload,
            timeout=settings.BLACKHOLE_REQUEST_TIMEOUT_SECONDS,
        )
        try:
            body = response.json()
        except ValueError as exc:
            raise BlackHoleError('黑洞认证服务响应格式无效') from exc
        if response.status_code >= 400 or not body.get('isSuccess') or not body.get('token'):
            raise BlackHoleError(_safe_message(body, '获取黑洞访问令牌失败'))
        token = str(body['token'])
        expires_in = (
            body.get('expiresIn')
            or body.get('expires_in')
            or _jwt_expires_in(token)
            or settings.BLACKHOLE_TOKEN_TTL_SECONDS
        )
        return {'access_token': token, 'expires_in': int(expires_in)}

    def get(self) -> str:
        return self._cache.get()

    def invalidate(self) -> None:
        self._cache.invalidate()


class BlackHoleClient:
    def __init__(
        self,
        *,
        base_url: str,
        project_id: str,
        model_folder_id: str,
        token_provider,
        session=None,
        timeout: int | None = None,
    ):
        self.base_url = str(base_url or '').rstrip('/')
        self.project_id = str(project_id or '')
        self.model_folder_id = str(model_folder_id or '')
        self.token_provider = token_provider
        self.session = session or requests.Session()
        self.timeout = timeout or int(getattr(settings, 'BLACKHOLE_REQUEST_TIMEOUT_SECONDS', 120))

    def _request(self, method: str, path: str, **kwargs):
        url = urljoin(f'{self.base_url}/blackHole3D/project/', path.lstrip('/'))
        request_headers = dict(kwargs.pop('headers', {}) or {})
        for attempt in range(2):
            headers = dict(request_headers)
            headers['Authorization'] = self.token_provider.get()
            response = self.session.request(
                method,
                url,
                headers=headers,
                timeout=self.timeout,
                **kwargs,
            )
            if response.status_code == 401 and attempt == 0:
                self.token_provider.invalidate()
                continue
            try:
                body = response.json()
            except ValueError as exc:
                raise BlackHoleError('黑洞服务响应格式无效') from exc
            if response.status_code >= 400:
                raise BlackHoleError(_safe_message(body, f'黑洞服务请求失败（HTTP {response.status_code}）'))
            if not isinstance(body, dict) or not body.get('isSuccess'):
                raise BlackHoleError(_safe_message(body, '黑洞服务返回失败'))
            return body.get('data')
        raise BlackHoleError('黑洞认证已失效')

    def create_upload_ticket(self, *, file_name: str, file_size: int, blob_count: int) -> dict:
        result = self._request(
            'POST',
            '/modelFile/v3/createInFolder',
            json={
                'fileName': file_name,
                'fileSize': file_size,
                'blobCount': blob_count,
                'blobSize': int(settings.BLACKHOLE_CHUNK_SIZE),
                'projId': self.project_id,
                'nodeId': self.model_folder_id,
                'isOverWrite': True,
            },
        )
        required = ('fileId', 'fileDataId', 'fileKey', 'dataSetId')
        if not isinstance(result, dict) or any(not result.get(key) for key in required):
            raise BlackHoleError('黑洞服务未返回完整上传凭据')
        return result

    def append_chunk(self, ticket: dict, *, chunk: bytes, file_name: str, index: int) -> None:
        self._request(
            'POST',
            '/modelFile/v3/append',
            data={
                'FileId': ticket['fileId'],
                'FileDataId': ticket['fileDataId'],
                'Key': ticket['fileKey'],
                'Index': str(index),
            },
            files={'FileInfo': (file_name, chunk, 'application/octet-stream')},
        )

    def queue_conversion(self, dataset_id: str) -> None:
        self._request(
            'POST',
            '/modelFile/v3/addToConvertQueue',
            json={'dataSetId': dataset_id, 'paramFilter': {}, 'useDefaultConfig': True},
        )

    def get_conversion_state(self, dataset_id: str) -> tuple[str, int, str]:
        status_result = self._request('POST', '/dataSet/v3/getConvertStatus', json={'dataSetId': dataset_id})
        progress_result = self._request(
            'POST',
            '/dataSet/v3/getConvertingProgress',
            json={'dataSetId': dataset_id},
        )
        raw_status = status_result
        if isinstance(status_result, dict):
            raw_status = next(
                (status_result.get(key) for key in ('convertStatus', 'dataSetStatus', 'status', 'state') if key in status_result),
                None,
            )
        status_number = int(raw_status) if str(raw_status or '').isdigit() else None
        if status_number == 10 or str(raw_status).lower() in {'ready', 'finished', 'complete', 'success'}:
            state = 'ready'
        elif status_number == 20 or 'fail' in str(raw_status).lower() or 'error' in str(raw_status).lower():
            state = 'failed'
        else:
            state = 'converting'

        raw_progress = progress_result
        error = ''
        if isinstance(progress_result, dict):
            raw_progress = next(
                (progress_result.get(key) for key in ('ratio', 'progress', 'percent') if key in progress_result),
                0,
            )
            error = str(progress_result.get('errMsg') or progress_result.get('message') or '')[:1000]
        try:
            progress_value = float(raw_progress or 0)
        except (TypeError, ValueError):
            progress_value = 0
        if progress_value > 100:
            progress_value /= 10000
        progress = 100 if state == 'ready' else max(0, min(99, math.floor(progress_value)))
        return state, progress, error

    def get_preview_info(self, dataset_id: str) -> dict:
        result = self._request(
            'POST',
            '/componentLibrary/public/viewDataSetModel',
            json={'dataSetIds': [dataset_id]},
        )
        dataset = result[0] if isinstance(result, list) and result else None
        if (
            not isinstance(dataset, dict)
            or str(dataset.get('dataSetId') or '') != str(dataset_id)
            or not str(dataset.get('resourcesAddress') or '').strip()
        ):
            raise BlackHoleError('未获取到有效的模型预览参数')
        return dataset


_client = None
_client_lock = threading.Lock()


def get_blackhole_client() -> BlackHoleClient:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                if not settings.BLACKHOLE_BASE_URL:
                    raise BlackHoleError('黑洞服务未配置')
                _client = BlackHoleClient(
                    base_url=settings.BLACKHOLE_BASE_URL,
                    project_id=settings.BLACKHOLE_PROJECT_ID,
                    model_folder_id=settings.BLACKHOLE_MODEL_FOLDER_ID,
                    token_provider=BlackHoleTokenProvider(),
                )
    return _client
