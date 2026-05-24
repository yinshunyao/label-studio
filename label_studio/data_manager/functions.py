"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
from collections import OrderedDict
from typing import Any, Iterable, Tuple
from urllib.parse import unquote

import ujson as json
from core.feature_flags import flag_set
from core.utils.common import int_from_request
from data_manager.models import View
from data_manager.prepare_params import PrepareParams
from django.conf import settings
from rest_framework.generics import get_object_or_404
from tasks.models import Task

TASKS = 'tasks:'
logger = logging.getLogger(__name__)


class DataManagerException(Exception):
    pass


def _get_data_source_category(project):
    """Get data source category from project's task config -> dataset -> data source"""
    try:
        config = None
        if project.task_config and isinstance(project.task_config, dict) and len(project.task_config) > 0:
            config = project.task_config
        elif project.task_config_draft and isinstance(project.task_config_draft, dict) and len(project.task_config_draft) > 0:
            config = project.task_config_draft

        if not config:
            logger.info(f'_get_data_source_category: project {project.id} has no task_config or task_config_draft')
            return None

        dataset_id = config.get('dataset_id') or config.get('data_source_id')
        logger.info(f'_get_data_source_category: project {project.id} dataset_id={dataset_id} from config keys={list(config.keys())}')
        if not dataset_id:
            return None

        from datasets.models import Dataset
        dataset = Dataset.objects.select_related('data_source').filter(id=dataset_id).first()
        if not dataset:
            logger.warning(f'_get_data_source_category: Dataset {dataset_id} not found for project {project.id}')
            if any(value == 'Image' for value in (project.data_types or {}).values()):
                logger.info(f'_get_data_source_category: fallback to image by project.data_types for project {project.id}')
                return 'image'
            return None
        if not dataset.data_source:
            logger.warning(f'_get_data_source_category: Dataset {dataset_id} has no data_source for project {project.id}')
            if any(value == 'Image' for value in (project.data_types or {}).values()):
                logger.info(f'_get_data_source_category: fallback to image by project.data_types for project {project.id}')
                return 'image'
            return None

        category = dataset.data_source.category
        logger.info(f'_get_data_source_category: project {project.id} -> dataset {dataset_id} -> data_source {dataset.data_source.id} -> category={category}')
        return category
    except Exception as e:
        logger.warning(f'Failed to get data_source_category for project {project.id}: {e}', exc_info=True)
    return None


def get_all_columns(project, *_):
    """Make columns info for the frontend data manager"""
    result = {'columns': []}
    result['data_source_category'] = _get_data_source_category(project)

    # frontend uses MST data model, so we need two directional referencing parent <-> child
    task_data_children = []
    i = 0

    data_types = OrderedDict()

    # add data types from config again
    project_data_types = {}
    for key, value in project.data_types.items():
        # skip keys from Repeater tag, because we already have its base data,
        # e.g.: skip 'image[{{idx}}]' because we have 'image' list already
        if '[' not in key:
            project_data_types[key] = value
    data_types.update(project_data_types.items())

    # all data types from import data
    all_data_columns = project.summary.all_data_columns
    logger.info(f'get_all_columns: project_id={project.id} {all_data_columns=} {data_types=}')
    if all_data_columns:
        data_types.update({key: 'Unknown' for key in all_data_columns if key not in data_types})
    logger.info(f'get_all_columns: project_id={project.id} {data_types=}')

    # remove $undefined$ if there is one type at least in labeling config, because it will be resolved automatically
    if len(project_data_types) > 0:
        data_types.pop(settings.DATA_UNDEFINED_NAME, None)
    logger.info(f'get_all_columns: project_id={project.id} {data_types=} {project_data_types=}')

    for key, data_type in list(data_types.items()):  # make data types from labeling config first
        # 汉化数据列标题
        title_map = {
            'image': '图片',
            'audio': '音频',
            'video': '视频',
            'text': '文本',
        }
        column_title = title_map.get(key.lower(), key) if key != settings.DATA_UNDEFINED_NAME else 'data'
        
        column = {
            'id': key,
            'title': column_title if key != settings.DATA_UNDEFINED_NAME else 'data',
            'type': data_type if data_type in ['Image', 'Audio', 'AudioPlus', 'Video', 'Unknown'] else 'String',
            'target': 'tasks',
            'parent': 'data',
            'visibility_defaults': {
                'explore': True,
                'labeling': key in project_data_types or key == settings.DATA_UNDEFINED_NAME,
            },
            'project_defined': True,
        }
        result['columns'].append(column)
        task_data_children.append(column['id'])
        i += 1

    remove_members_schema = flag_set('fflag_feat_fit_449_datamanager_filter_members_short', user='auto')

    # --- Data root ---
    data_root = {
        'id': 'data',
        'title': '数据',
        'type': 'List',
        'target': 'tasks',
        'children': task_data_children,
        'project_defined': False,
    }

    result['columns'] += [
        # --- Tasks ---
        {
            'id': 'id',
            'title': 'ID',
            'type': 'Number',
            'help': '任务ID',
            'target': 'tasks',
            'visibility_defaults': {'explore': True, 'labeling': False},
            'project_defined': False,
        }
    ]

    result['columns'] += [
        {
            'id': 'inner_id',
            'title': '内部ID',
            'type': 'Number',
            'help': '内部任务ID，从1开始',
            'target': 'tasks',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        }
    ]

    if remove_members_schema:
        project_members = []
    else:
        project_members = project.all_members.values_list('id', flat=True)

    result['columns'] += [
        {
            'id': 'completed_at',
            'title': '完成时间',
            'type': 'Datetime',
            'target': 'tasks',
            'help': '最后标注日期',
            'visibility_defaults': {'explore': True, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'total_annotations',
            'title': '标注个数',
            'type': 'Number',
            'target': 'tasks',
            'help': '每个任务的标注总数',
            'visibility_defaults': {'explore': True, 'labeling': True},
            'project_defined': False,
        },
        {
            'id': 'cancelled_annotations',
            'title': '取消个数',
            'type': 'Number',
            'target': 'tasks',
            'help': '取消（跳过）的标注总数',
            'visibility_defaults': {'explore': True, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'total_predictions',
            'title': '预测个数',
            'type': 'Number',
            'target': 'tasks',
            'help': '每个任务的预测总数',
            'visibility_defaults': {'explore': True, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'annotators',
            'title': '标注人',
            'type': 'List',
            'target': 'tasks',
            'help': '完成该任务的所有用户',
            **({'schema': {'items': project_members}} if not remove_members_schema else {}),
            'visibility_defaults': {'explore': True, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'annotations_results',
            'title': '标注结果',
            'type': 'String',
            'target': 'tasks',
            'help': '所有标注的标注结果堆叠',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'annotations_ids',
            'title': '标注ID',
            'type': 'String',
            'target': 'tasks',
            'help': '所有标注的标注ID堆叠',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'predictions_score',
            'title': '预测评分',
            'type': 'Number',
            'target': 'tasks',
            'help': '所有任务预测结果的平均预测得分',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'predictions_model_versions',
            'title': '预测模型版本',
            'type': 'List',
            'target': 'tasks',
            'help': '所有预测结果中聚合的模型版本',
            'schema': {'items': project.get_model_versions(), 'multiple': True},
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'predictions_results',
            'title': '预测结果',
            'type': 'String',
            'target': 'tasks',
            'help': '所有预测结果',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'file_upload',
            'title': '上传文件',
            'type': 'String',
            'target': 'tasks',
            'help': '上传文件',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'storage_filename',
            'title': '文件名称',
            'type': 'String',
            'target': 'tasks',
            'help': '文件名称',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'created_at',
            'title': '创建时间',
            'type': 'Datetime',
            'target': 'tasks',
            'help': '任务创建时间',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'updated_at',
            'title': '更新时间',
            'type': 'Datetime',
            'target': 'tasks',
            'help': '任务更新时间',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'updated_by',
            'title': '更新用户',
            'type': 'List',
            'target': 'tasks',
            'help': '最后更新任务的用户',
            **({'schema': {'items': project_members}} if not remove_members_schema else {}),
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'avg_lead_time',
            'title': '平均执行时间',
            'type': 'Number',
            'help': '所有标注的平均执行时间（秒）',
            'target': 'tasks',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'draft_exists',
            'title': '是否存在草稿',
            'type': 'Boolean',
            'help': '如果该任务至少存在一个草稿，则为真',
            'target': 'tasks',
            'visibility_defaults': {'explore': False, 'labeling': False},
            'project_defined': False,
        },
        {
            'id': 'task_status',
            'title': '状态',
            'type': 'String',
            'help': '子任务状态：标注中、整改中、质检中、复检中、审核中、复核中、已完成',
            'target': 'tasks',
            'visibility_defaults': {'explore': True, 'labeling': True},
            'project_defined': False,
        },
        {
            'id': 'quality_inspector',
            'title': '质检人',
            'type': 'List',
            'help': '质检人员',
            'target': 'tasks',
            **({'schema': {'items': project_members}} if not remove_members_schema else {}),
            'visibility_defaults': {'explore': True, 'labeling': True},
            'project_defined': False,
        },
    ]

    result['columns'].append(data_root)

    return result


def get_prepare_params(request, project):
    """This function extract prepare_params from
    * view_id if it's inside of request data
    * selectedItems, filters, ordering if they are in request and there is no view id
    """
    # use filters and selected items from view
    view_id = int_from_request(request.GET, 'view', 0) or int_from_request(request.data, 'view', 0)
    if view_id > 0:
        view = get_object_or_404(View, pk=view_id)
        if view.project.pk != project.pk:
            raise DataManagerException('Project and View mismatch')
        prepare_params = view.get_prepare_tasks_params(add_selected_items=True)
        prepare_params.request = request
        # 质检模式：从 request 读取（GET 或 POST body）
        req_data = getattr(request, 'data', None)
        _qc = int_from_request(request.GET, 'quality_check', 0) or (isinstance(req_data, dict) and req_data.get('quality_check'))
        prepare_params.quality_check = _qc in (1, '1', True)
        _gam = int_from_request(request.GET, 'grid_annotate_mode', 0) or (
            isinstance(req_data, dict) and req_data.get('grid_annotate_mode')
        )
        prepare_params = prepare_params.model_copy(
            update={'grid_annotate_mode': _gam in (1, '1', True)},
        )

    # use filters and selected items from request if it's specified
    else:
        # query arguments from url
        if 'query' in request.GET:
            data = json.loads(unquote(request.GET['query']))
        # data payload from body
        else:
            data = request.data if request.data is not None else {}

        selected = data.get('selectedItems', {'all': True, 'excluded': []})
        if not isinstance(selected, dict):
            if isinstance(selected, str):
                # try to parse JSON string
                try:
                    selected = json.loads(selected)
                except Exception as e:
                    logger.error(f'Error parsing selectedItems: {e}')
                    raise DataManagerException(
                        'selectedItems must be JSON encoded string for dict: {"all": [true|false], '
                        '"excluded | included": [...task_ids...]}. '
                        f'Found: {selected}'
                    )
            else:
                raise DataManagerException(
                    'selectedItems must be dict: {"all": [true|false], '
                    '"excluded | included": [...task_ids...]}. '
                    f'Found type: {type(selected)} with value: {selected}'
                )
        filters = data.get('filters', None)
        ordering = data.get('ordering', [])
        # 任务分发设计：无显式 ordering 时使用项目任务配置中的「任务排序方法」
        if not ordering and hasattr(project, 'task_config'):
            config = project.task_config or project.task_config_draft or {}
            task_sort_method = (config or {}).get('task_sort_method', 'id_asc')
            ordering = _task_sort_method_to_ordering(task_sort_method)
        # 质检模式：从 request 读取 quality_check（GET 或 data），兼容 1 / "1" / True
        _qc = int_from_request(request.GET, 'quality_check', 0) or (isinstance(data, dict) and data.get('quality_check'))
        quality_check = _qc in (1, '1', True)
        _gam = int_from_request(request.GET, 'grid_annotate_mode', 0) or (
            isinstance(data, dict) and data.get('grid_annotate_mode')
        )
        grid_annotate_mode = _gam in (1, '1', True)
        prepare_params = PrepareParams(
            project=project.id,
            selectedItems=selected,
            data=data,
            filters=filters,
            ordering=ordering,
            request=request,
            quality_check=quality_check,
            grid_annotate_mode=grid_annotate_mode,
        )
    return prepare_params


def _task_sort_method_to_ordering(task_sort_method):
    """将任务配置中的 task_sort_method 转为 data_manager 的 ordering 列表。
    id_asc=按任务ID升序，random=随机，prediction_score=按预测得分（最低优先）
    """
    if task_sort_method == 'random':
        return ['?']
    if task_sort_method == 'prediction_score':
        return ['prediction_score']
    return ['id']


def is_grid_annotate_mode(request, prepare_params) -> bool:
    """标注员卡片「标注视图」请求标志（prepare_params 或 GET 参数）。"""
    if getattr(prepare_params, 'grid_annotate_mode', False):
        return True
    if request is None:
        return False
    try:
        _gam = int_from_request(request.GET, 'grid_annotate_mode', 0)
    except Exception:
        _gam = 0
    return _gam in (1, '1', True)


def filter_annotator_grid_annotate_tasks(queryset, user):
    """
    标注员「标注视图」：仅展示本人待处理的「标注中」「整改中」子任务。
    - 排除质检中/已完成等已提交后状态；
    - 「标注中」下排除当前用户已有有效标注（含多人 overlap 下本人已提交）；
    - 「整改中」下仅保留含当前用户有效标注的子任务（本人待整改）。
    """
    from django.db.models import Exists, OuterRef, Q
    from tasks.choices import TaskStatusChoices
    from tasks.models import Annotation

    user_id = getattr(user, 'id', None)
    if not user_id:
        return queryset.none()

    # 仅允许标注中/整改中（兼容历史英文状态值）
    annotatable_statuses = [
        TaskStatusChoices.ANNOTATING,
        TaskStatusChoices.CORRECTION,
        'IN_PROGRESS',
        'ANNOTATING',
        'ANNOTATION_IN_PROGRESS',
        'CORRECTION',
    ]
    queryset = queryset.filter(task_status__in=annotatable_statuses)

    my_valid_annotation = Annotation.objects.filter(
        task_id=OuterRef('pk'),
        completed_by_id=user_id,
        was_cancelled=False,
    )

    pending_annotating = Q(task_status__in=[TaskStatusChoices.ANNOTATING, 'IN_PROGRESS', 'ANNOTATING', 'ANNOTATION_IN_PROGRESS']) & ~Exists(my_valid_annotation)
    my_correction = Q(task_status__in=[TaskStatusChoices.CORRECTION, 'CORRECTION']) & Exists(my_valid_annotation)

    return queryset.filter(pending_annotating | my_correction)


def get_prepared_queryset(request, project):
    prepare_params = get_prepare_params(request, project)
    queryset = Task.prepared.only_filtered(prepare_params=prepare_params)
    # 质检模式：默认可分发 质检中/复检中；整任务处于审核/复检窗口时再包含 待审核子任务（审核中/复核中）
    if getattr(prepare_params, 'quality_check', False):
        from projects.quality_check_policy import qc_distribution_task_statuses

        queryset = queryset.filter(task_status__in=qc_distribution_task_statuses(project))
    if is_grid_annotate_mode(request, prepare_params):
        from projects.tasks_center_api import is_annotator_role

        if is_annotator_role(request.user):
            queryset = filter_annotator_grid_annotate_tasks(queryset, request.user)
            from data_manager.grid_batch_lock import filter_exclude_others_grid_locks, prioritize_self_grid_locks

            queryset = filter_exclude_others_grid_locks(queryset, request.user, project)
            queryset = prioritize_self_grid_locks(queryset, request.user, project)
    return queryset


def evaluate_predictions(tasks):
    """
    Call the given ML backend to retrieve predictions with the task queryset as an input.
    If backend is not specified, we'll assume the tasks' project only has one associated
    ML backend, and use that backend.
    """
    if not tasks:
        return

    project = tasks[0].project

    backend = project.ml_backend

    if backend:
        return backend.predict_tasks(tasks=tasks)


def filters_ordering_selected_items_exist(data):
    return data.get('filters') or data.get('ordering') or data.get('selectedItems')


def custom_filter_expressions(*args, **kwargs):
    pass


def preprocess_filter(_filter, *_):
    return _filter


def preprocess_field_name(raw_field_name, project) -> Tuple[str, bool]:
    """Transform a field name (as specified in the datamanager views endpoint) to
    a django ORM field name. Also handle dotted accesses to task.data.

    Edit with care; it's critical that this function not be changed in ways that
    introduce vulnerabilities in the vein of the ORM Leak (see #5012). In particular
    it is not advisable to use `replace` or other calls that replace all instances
    of a string within this function.

    Returns: Django ORM field name: str, Sort is ascending: bool
    """

    field_name = raw_field_name
    ascending = True

    # Descending marker `-` may come at the beginning of the string
    if field_name.startswith('-'):
        ascending = False
        field_name = field_name[1:]

    # For security reasons, these must only be removed when they fall at the beginning of the string (or after `-`).
    optional_prefixes = ['filter:', 'tasks:']
    for prefix in optional_prefixes:
        if field_name.startswith(prefix):
            field_name = field_name[len(prefix) :]

    # Descending marker may also come after other prefixes. Double negative is not allowed.
    if ascending and field_name.startswith('-'):
        ascending = False
        field_name = field_name[1:]

    if field_name.startswith('data.'):
        # process as $undefined$ only if real_name is from labeling config, not from task.data
        real_name = field_name.replace('data.', '')
        common_data_columns = project.summary.common_data_columns
        real_name_suitable = (
            # there is only one object tag in labeling config
            # and requested filter name == value from object tag
            len(project.data_types.keys()) == 1
            and real_name in project.data_types.keys()
            # file was uploaded before labeling config is set, `data.data` is system predefined name
            or len(project.data_types.keys()) == 0
            and real_name == 'data'
        )
        if (
            real_name_suitable
            # common data columns are not None
            and common_data_columns
            # $undefined$ is in common data columns, in all tasks
            and settings.DATA_UNDEFINED_NAME in common_data_columns
        ):
            field_name = f'data__{settings.DATA_UNDEFINED_NAME}'
        else:
            field_name = field_name.replace('data.', 'data__')
    return field_name, ascending


def intersperse(items: Iterable, separator: Any) -> list:
    """
    Create a list with a separator between each item in the passed iterable `items`

    for example, intersperse(['one', 'two', 'three'], 0) == ['one', 0, 'two', 0, 'three']
    """

    output = []
    for item in items:
        output.append(item)
        output.append(separator)
    # if there are no items, there will be no last separator to remove
    if output:
        output.pop()
    return output
