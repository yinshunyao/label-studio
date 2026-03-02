import hmac
import json
import logging
import os
from typing import Any

from flask import Flask, request, jsonify, Response

from .response import ModelResponse
from .model import LabelStudioMLBase
from .exceptions import exception_handler

logger = logging.getLogger(__name__)

_server = Flask(__name__)
MODEL_CLASS = LabelStudioMLBase
BASIC_AUTH = None


def _get_log_body_limit() -> int:
    raw = os.environ.get('LS_ML_LOG_BODY_MAX_CHARS', '2000')
    try:
        value = int(raw)
    except (TypeError, ValueError):
        value = 2000
    return max(200, value)


def _truncate_log_text(text: str) -> str:
    max_chars = _get_log_body_limit()
    if len(text) <= max_chars:
        return text
    return f'{text[:max_chars]} ... [truncated {len(text) - max_chars} chars]'


def _safe_preview(value: Any, max_chars: int = 120) -> str:
    text = str(value)
    if len(text) <= max_chars:
        return text
    return f'{text[:max_chars]} ... [truncated {len(text) - max_chars} chars]'


def _basename_if_path(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    if '/' in value or '\\' in value:
        return os.path.basename(value)
    return value


def _compact_body_for_log(raw_body) -> str:
    if raw_body is None:
        return ''

    if isinstance(raw_body, (bytes, bytearray)):
        text = raw_body.decode('utf-8', errors='replace')
    else:
        text = str(raw_body)
    text = text.strip()
    if not text:
        return text

    try:
        payload = json.loads(text)
    except Exception:
        return f'<non-json body, length={len(text)}, preview={_safe_preview(text, 300)}>'

    if isinstance(payload, dict):
        compact = {}
        for key, value in payload.items():
            if key in {'label_config', 'schema'} and isinstance(value, str):
                compact[key] = f'<omitted, length={len(value)}>'
                continue
            if key == 'tasks' and isinstance(value, list):
                task_ids = []
                data_keys = set()
                data_preview = {}
                for task in value[:3]:
                    if not isinstance(task, dict):
                        continue
                    task_id = task.get('id')
                    if task_id is not None:
                        task_ids.append(task_id)
                    task_data = task.get('data')
                    if isinstance(task_data, dict):
                        for k, v in task_data.items():
                            data_keys.add(k)
                            if k in ('image', 'data_file', 'text', 'audio', 'video') and k not in data_preview:
                                data_preview[k] = _basename_if_path(v)
                compact[key] = {
                    'count': len(value),
                    'task_ids_sample': task_ids,
                    'data_keys': sorted(data_keys),
                    'data_preview': data_preview,
                }
                continue
            if key == 'params' and isinstance(value, dict):
                compact[key] = {
                    'keys': sorted(value.keys()),
                    'context_keys': sorted(value.get('context', {}).keys()) if isinstance(value.get('context'), dict) else [],
                }
                continue
            if isinstance(value, (dict, list)):
                compact[key] = f'<{type(value).__name__}, size={len(value)}>'
                continue
            compact[key] = value
        return _truncate_log_text(json.dumps(compact, ensure_ascii=False))

    return _truncate_log_text(text)


def init_app(model_class, basic_auth_user=None, basic_auth_pass=None):
    global MODEL_CLASS
    global BASIC_AUTH

    if not issubclass(model_class, LabelStudioMLBase):
        raise ValueError('Inference class should be the subclass of ' + LabelStudioMLBase.__class__.__name__)

    MODEL_CLASS = model_class
    basic_auth_user = basic_auth_user or os.environ.get('BASIC_AUTH_USER')
    basic_auth_pass = basic_auth_pass or os.environ.get('BASIC_AUTH_PASS')
    if basic_auth_user and basic_auth_pass:
        BASIC_AUTH = (basic_auth_user, basic_auth_pass)

    return _server


@_server.route('/predict', methods=['POST'])
@_server.route('/predict/', methods=['POST'])
@exception_handler
def _predict():
    """
    Predict tasks

    Example request:
    request = {
            'tasks': tasks,
            'model_version': model_version,
            'project': '{project.id}.{int(project.created_at.timestamp())}',
            'label_config': project.label_config,
            'params': {
                'login': project.task_data_login,
                'password': project.task_data_password,
                'context': context,
            },
        }

    @return:
    Predictions in LS format
    """
    data = request.json
    tasks = data.get('tasks')
    label_config = data.get('label_config')
    project = data.get('project')
    if isinstance(project, dict):
        project_id = str(project.get('id') or '')
    else:
        project_str = str(project) if project is not None else ''
        project_id = project_str.split('.', 1)[0] if project_str else None
    params = data.get('params', {})
    context = params.pop('context', {})

    model = MODEL_CLASS(project_id=project_id,
                        label_config=label_config)

    # model.use_label_config(label_config)

    response = model.predict(tasks, context=context, **params)

    # if there is no model version we will take the default
    if isinstance(response, ModelResponse):
        if not response.has_model_version():
            mv = model.model_version
            if mv:
                response.set_version(str(mv))
        else:
            response.update_predictions_version()

        response = response.model_dump()

    res = response
    if res is None:
        res = []

    if isinstance(res, dict):
        res = response.get("predictions", response)

    return jsonify({'results': res})


@_server.route('/setup', methods=['POST'])
@_server.route('/setup/', methods=['POST'])
@exception_handler
def _setup():
    data = request.json
    project = data.get('project')
    if isinstance(project, dict):
        project_id = str(project.get('id') or '')
    else:
        project_str = str(project) if project is not None else ''
        project_id = project_str.split('.', 1)[0] if project_str else ''
    label_config = data.get('schema')
    extra_params = data.get('extra_params')
    model = MODEL_CLASS(project_id=project_id,
                        label_config=label_config)

    if extra_params:
        model.set_extra_params(extra_params)

    model_version = model.get('model_version')
    return jsonify({'model_version': model_version})


TRAIN_EVENTS = (
    'ANNOTATION_CREATED',
    'ANNOTATION_UPDATED',
    'ANNOTATION_DELETED',
    'START_TRAINING'
)


@_server.route('/webhook', methods=['POST'])
@_server.route('/webhook/', methods=['POST'])
def webhook():
    data = request.json
    event = data.pop('action')
    if event not in TRAIN_EVENTS:
        return jsonify({'status': 'Unknown event'}), 200
    project_id = str(data['project']['id'])
    label_config = data['project']['label_config']
    model = MODEL_CLASS(project_id, label_config=label_config)
    result = model.fit(event, data)

    try:
        response = jsonify({'result': result, 'status': 'ok'})
    except Exception as e:
        response = jsonify({'error': str(e), 'status': 'error'})

    return response, 201


@_server.route('/health', methods=['GET'])
@_server.route('/', methods=['GET'])
@exception_handler
def health():
    return jsonify({
        'status': 'UP',
        'model_class': MODEL_CLASS.__name__
    })


@_server.route('/metrics', methods=['GET'])
@exception_handler
def metrics():
    return jsonify({})


@_server.errorhandler(FileNotFoundError)
def file_not_found_error_handler(error):
    logger.warning('Got error: ' + str(error))
    return str(error), 404


@_server.errorhandler(AssertionError)
def assertion_error(error):
    logger.error(str(error), exc_info=True)
    return str(error), 500


@_server.errorhandler(IndexError)
def index_error(error):
    logger.error(str(error), exc_info=True)
    return str(error), 500


def safe_str_cmp(a, b):
    return hmac.compare_digest(a, b)


@_server.before_request
def check_auth():
    if BASIC_AUTH is not None:

        auth = request.authorization
        if not auth or not (safe_str_cmp(auth.username, BASIC_AUTH[0]) and safe_str_cmp(auth.password, BASIC_AUTH[1])):
            return Response('Unauthorized', 401, {'WWW-Authenticate': 'Basic realm="Login required"'})


@_server.before_request
def log_request_info():
    logger.debug('Request headers: %s', request.headers)
    logger.debug('Request body: %s', _compact_body_for_log(request.get_data()))


@_server.after_request
def log_response_info(response):
    logger.debug('Response status: %s', response.status)
    logger.debug('Response headers: %s', response.headers)
    logger.debug('Response body: %s', _compact_body_for_log(response.get_data()))
    return response
