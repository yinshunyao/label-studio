"""标注任务生产质控统计：口径集中在此，供任务中心浮窗与驳回写入复用。"""
from collections import Counter

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q

from tasks.choices import TaskStatusChoices

TASK_STATUS_ORDER = [
    TaskStatusChoices.ANNOTATING,
    TaskStatusChoices.CONSISTENCY_CALCULATING,
    TaskStatusChoices.CORRECTION,
    TaskStatusChoices.QUALITY_CHECKING,
    TaskStatusChoices.RECHECK,
    TaskStatusChoices.REVIEWING,
    TaskStatusChoices.RECHECKING,
    TaskStatusChoices.COMPLETED,
]

SAMPLE_CATEGORY_ORDER = (
    ('unlabeled', '未标'),
    ('skipped', '跳过'),
    ('special', '特殊样本'),
)

AGREEMENT_PLACEHOLDER = {
    'available': False,
    'message': '单人标注不涉及，多人一致率预留',
}

# 与 ProjectSummary._get_labels 口径对齐：这些控件会产出可按名称计数的离散标签/选项。
_LABEL_CATEGORY_CONTROL_TYPES = {
    'choices',
    'taxonomy',
    'videorectangle',
}


def config_has_label_categories(parsed_label_config):
    """模板是否含离散标签/选项，可供「标注类别」饼图统计。不扫 annotation.result。"""
    if not isinstance(parsed_label_config, dict):
        return False
    for control in parsed_label_config.values():
        if not isinstance(control, dict):
            continue
        ctype = str(control.get('type') or '').lower()
        if ctype.endswith('labels') or ctype in _LABEL_CATEGORY_CONTROL_TYPES:
            return True
        labels = control.get('labels')
        if isinstance(labels, (list, tuple)) and any(str(item).strip() for item in labels):
            return True
    return False


def flatten_created_labels(created_labels):
    """将 ProjectSummary.created_labels 按标签名合并为框数（跨控件同名相加）。"""
    merged = {}
    if not isinstance(created_labels, dict):
        return merged
    for _from_name, labels in created_labels.items():
        if not isinstance(labels, dict):
            continue
        for label, raw in labels.items():
            try:
                count = int(raw)
            except (TypeError, ValueError):
                continue
            if count <= 0:
                continue
            key = str(label)
            merged[key] = merged.get(key, 0) + count
    return merged


def _bucket_items(counts, order_keys=None, hide_zero=True):
    items = []
    seen = set()
    if order_keys:
        for key in order_keys:
            count = int(counts.get(key, 0) or 0)
            seen.add(key)
            if hide_zero and count <= 0:
                continue
            items.append({'key': key, 'label': key, 'count': count})
    for key, count in counts.items():
        if key in seen:
            continue
        count = int(count or 0)
        if hide_zero and count <= 0:
            continue
        items.append({'key': key, 'label': key, 'count': count})
    return items


def _percent(numerator, denominator):
    if not denominator:
        return 0.0
    return round(float(numerator) / float(denominator) * 100, 2)


def _user_display_name(user):
    if user is None:
        return '未知用户'
    name = user.get_full_name() if hasattr(user, 'get_full_name') else ''
    if name:
        return name
    return getattr(user, 'email', None) or getattr(user, 'username', None) or f'用户{user.id}'


def _submitted_annotation_q():
    return Q(was_cancelled=False, is_deleted=False)


def record_tasks_reject_for_stats(project_id, task_ids):
    """每次驳回：每个子任务下所有有效提交人员各 +1。"""
    from tasks.models import Annotation
    from projects.models import Project

    ids = [int(tid) for tid in (task_ids or []) if tid]
    if not project_id or not ids:
        return
    pairs = (
        Annotation.objects.filter(task_id__in=ids)
        .filter(_submitted_annotation_q())
        .exclude(completed_by_id__isnull=True)
        .values_list('task_id', 'completed_by_id')
        .distinct()
    )
    increments = Counter(uid for _task_id, uid in pairs)
    if not increments:
        return
    with transaction.atomic():
        project = Project.objects.select_for_update().get(pk=project_id)
        counts = dict(project.annotator_reject_counts or {})
        for uid, n in increments.items():
            key = str(uid)
            counts[key] = int(counts.get(key, 0) or 0) + int(n)
        project.annotator_reject_counts = counts
        project.save(update_fields=['annotator_reject_counts'])


def reset_project_reject_counts(project):
    project.annotator_reject_counts = {}
    project.save(update_fields=['annotator_reject_counts'])


def _status_counts(project_id):
    from tasks.models import Task

    rows = (
        Task.objects.filter(project_id=project_id)
        .values('task_status')
        .annotate(total=Count('id'))
    )
    return {row['task_status'] or '': int(row['total']) for row in rows}


def _sample_category_counts(project_id):
    from tasks.models import Annotation, Task

    submitted = Annotation.objects.filter(task_id=OuterRef('pk')).filter(_submitted_annotation_q())
    special = submitted.exclude(Q(special_tag__isnull=True) | Q(special_tag=''))
    skipped = Annotation.objects.filter(task_id=OuterRef('pk'), was_cancelled=True, is_deleted=False)
    tasks = Task.objects.filter(project_id=project_id)
    special_count = tasks.filter(Exists(special)).count()
    skipped_count = tasks.filter(Exists(skipped)).exclude(Exists(special)).count()
    unlabeled_count = tasks.exclude(Exists(submitted)).exclude(Exists(skipped)).count()
    return {
        'unlabeled': unlabeled_count,
        'skipped': skipped_count,
        'special': special_count,
    }


def _workload_by_user(project_id):
    from tasks.models import Annotation

    rows = (
        Annotation.objects.filter(project_id=project_id)
        .filter(_submitted_annotation_q())
        .exclude(completed_by_id__isnull=True)
        .values('completed_by_id')
        .annotate(completed=Count('task_id', distinct=True))
    )
    return {row['completed_by_id']: int(row['completed']) for row in rows}


def _users_map(user_ids):
    from users.models import User

    ids = [uid for uid in user_ids if uid]
    if not ids:
        return {}
    return {user.id: user for user in User.objects.filter(id__in=ids)}


def build_project_production_stats(project):
    """组装任务级生产质控统计（浮窗数字，不含条目名单）。"""
    project_id = project.id
    from tasks.models import Task

    total_tasks = Task.objects.filter(project_id=project_id).count()
    status_items = _bucket_items(_status_counts(project_id), order_keys=TASK_STATUS_ORDER, hide_zero=True)

    created_labels = {}
    summary = getattr(project, 'summary', None)
    if summary is not None:
        created_labels = summary.created_labels or {}
    label_counts = flatten_created_labels(created_labels)
    label_items = [
        {'key': key, 'label': key, 'count': count}
        for key, count in sorted(label_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    parsed_config = project.get_parsed_config() if hasattr(project, 'get_parsed_config') else (project.parsed_label_config or {})
    label_categories_applicable = config_has_label_categories(parsed_config)

    sample_counts = _sample_category_counts(project_id)
    sample_items = [
        {'key': key, 'label': label, 'count': int(sample_counts.get(key, 0) or 0)}
        for key, label in SAMPLE_CATEGORY_ORDER
        if int(sample_counts.get(key, 0) or 0) > 0
    ]

    completed_by_user = _workload_by_user(project_id)
    reject_counts = {
        int(uid): int(n)
        for uid, n in (project.annotator_reject_counts or {}).items()
        if str(uid).isdigit()
    }
    user_ids = set(completed_by_user) | set(reject_counts)
    users = _users_map(user_ids)

    workload = []
    for uid, completed in completed_by_user.items():
        workload.append(
            {
                'user_id': uid,
                'name': _user_display_name(users.get(uid)),
                'completed': completed,
            }
        )
    workload.sort(key=lambda row: (-row['completed'], row['name']))

    performance = []
    for uid in user_ids:
        completed = int(completed_by_user.get(uid, 0) or 0)
        rejected = int(reject_counts.get(uid, 0) or 0)
        if completed <= 0 and rejected <= 0:
            continue
        performance.append(
            {
                'user_id': uid,
                'name': _user_display_name(users.get(uid)),
                'completed': completed,
                'rejected': rejected,
                'reject_rate': _percent(rejected, completed),
            }
        )
    performance.sort(key=lambda row: (-row['reject_rate'], -row['rejected'], row['name']))

    return {
        'task_status': status_items,
        'label_categories': label_items,
        'label_categories_applicable': label_categories_applicable,
        'sample_categories': sample_items,
        'workload': workload,
        'performance': performance,
        'agreement': dict(AGREEMENT_PLACEHOLDER),
        'project_id': project_id,
        'project_title': project.title or '',
        'total_tasks': total_tasks,
        'detail_url': f'/tasks-center/{project_id}/stats',
    }
