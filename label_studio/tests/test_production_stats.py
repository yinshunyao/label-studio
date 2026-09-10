"""生产质控统计口径：flatten、样本互斥、完成量去重、驳回按次累加。"""
import pytest
from django.contrib.auth import get_user_model
from projects.choices import ProjectStatusChoices
from projects.models import Project
from projects.production_stats import (
    build_project_production_stats,
    config_has_label_categories,
    flatten_created_labels,
    record_tasks_reject_for_stats,
)
from rest_framework import status
from tasks.choices import TaskStatusChoices
from tasks.models import Annotation, Task

User = get_user_model()


def test_flatten_created_labels_merges_same_name_across_controls():
    merged = flatten_created_labels(
        {
            'label': {'人': 3, '车': 1},
            'choice': {'人': 2},
            'ignore': 'bad',
        }
    )
    assert merged == {'人': 5, '车': 1}


def test_flatten_created_labels_skips_non_positive():
    assert flatten_created_labels({'label': {'人': 0, '车': -1, '树': 'x'}}) == {}


@pytest.fixture
def stats_project(business_client):
    user = business_client.user
    project = Project.objects.create(
        title='qc-stats',
        created_by=user,
        organization=business_client.organization,
        label_config='<View><Text name="t" value="$text"/><Choices name="c" toName="t"><Choice value="人"/></Choices></View>',
        project_status=ProjectStatusChoices.ANNOTATING,
    )
    return project, user


def _make_task(project, status=TaskStatusChoices.ANNOTATING):
    return Task.objects.create(project=project, data={'text': 'x'}, task_status=status, overlap=1)


def _make_ann(task, user, *, skipped=False, special_tag=None, result=None):
    return Annotation.objects.create(
        task=task,
        project=task.project,
        completed_by=user,
        was_cancelled=skipped,
        special_tag=special_tag,
        result=result or [],
    )


@pytest.mark.django_db
def test_status_counts_are_exclusive_and_sum_to_total(stats_project):
    project, _user = stats_project
    _make_task(project, TaskStatusChoices.ANNOTATING)
    _make_task(project, TaskStatusChoices.ANNOTATING)
    _make_task(project, TaskStatusChoices.QUALITY_CHECKING)
    _make_task(project, TaskStatusChoices.COMPLETED)
    stats = build_project_production_stats(project)
    counts = {item['key']: item['count'] for item in stats['task_status']}
    assert counts == {'标注中': 2, '质检中': 1, '已完成': 1}
    assert sum(counts.values()) == stats['total_tasks'] == 4
    assert '整改中' not in counts


@pytest.mark.django_db
def test_sample_categories_special_only_submitted_and_exclusive_with_skip(stats_project):
    project, user = stats_project
    special_task = _make_task(project)
    skipped_task = _make_task(project)
    _make_task(project)
    _make_ann(special_task, user, special_tag='数据问题')
    _make_ann(skipped_task, user, skipped=True, special_tag='关键样本')
    stats = build_project_production_stats(project)
    samples = {item['key']: item['count'] for item in stats['sample_categories']}
    assert samples['special'] == 1
    assert samples['skipped'] == 1
    assert samples['unlabeled'] == 1
    workload = {row['user_id']: row['completed'] for row in stats['workload']}
    assert workload[user.id] == 1


@pytest.mark.django_db
def test_workload_dedupes_resubmit_and_ignores_skip(stats_project):
    project, user = stats_project
    done = _make_task(project)
    skipped = _make_task(project)
    _make_ann(done, user)
    _make_ann(done, user)
    _make_ann(skipped, user, skipped=True)
    stats = build_project_production_stats(project)
    assert stats['workload'][0]['user_id'] == user.id
    assert stats['workload'][0]['completed'] == 1


@pytest.mark.django_db
def test_reject_increments_each_submitted_annotator(stats_project):
    project, user_a = stats_project
    user_b = User.objects.create(email='b-stats@example.com')
    task = _make_task(project)
    _make_ann(task, user_a)
    _make_ann(task, user_b)
    record_tasks_reject_for_stats(project.id, [task.id])
    record_tasks_reject_for_stats(project.id, [task.id])
    project.refresh_from_db()
    stats = build_project_production_stats(project)
    by_id = {row['user_id']: row for row in stats['performance']}
    assert by_id[user_a.id]['rejected'] == 2
    assert by_id[user_b.id]['rejected'] == 2
    assert by_id[user_a.id]['reject_rate'] == 200.0


@pytest.mark.django_db
def test_stats_api_returns_payload_for_owner(stats_project, business_client):
    project, _user = stats_project
    resp = business_client.get(f'/api/tasks-center/{project.id}/stats/')
    assert resp.status_code == status.HTTP_200_OK
    body = resp.json()
    assert 'task_status' in body
    assert body['agreement']['available'] is False
    assert body['detail_url'] == f'/tasks-center/{project.id}/stats'
    assert body['project_title'] == project.title
    assert body['project_id'] == project.id


@pytest.mark.django_db
def test_stats_page_shell_accepts_pk(stats_project, business_client):
    project, _user = stats_project
    resp = business_client.get(f'/tasks-center/{project.id}/stats')
    assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
def test_label_categories_from_summary(stats_project):
    project, _user = stats_project
    summary = project.summary
    summary.created_labels = {'box': {'人': 4}, 'cls': {'人': 1, '车': 2}}
    summary.save(update_fields=['created_labels'])
    stats = build_project_production_stats(project)
    labels = {item['key']: item['count'] for item in stats['label_categories']}
    assert labels == {'人': 5, '车': 2}


def test_config_has_label_categories_for_choices_and_textarea():
    choices = {'c': {'type': 'Choices', 'to_name': ['t'], 'labels': ['人']}}
    textarea = {'d': {'type': 'TextArea', 'to_name': ['t'], 'labels': []}}
    dynamic_choices = {'c': {'type': 'Choices', 'to_name': ['img'], 'labels': []}}
    rect_labels = {'lab': {'type': 'RectangleLabels', 'labels': ['人']}}
    assert config_has_label_categories(choices) is True
    assert config_has_label_categories(textarea) is False
    assert config_has_label_categories(dynamic_choices) is True
    assert config_has_label_categories(rect_labels) is True
    assert config_has_label_categories({}) is False


@pytest.mark.django_db
def test_label_categories_not_applicable_for_textarea_project(business_client):
    user = business_client.user
    project = Project.objects.create(
        title='bim-desc',
        created_by=user,
        organization=business_client.organization,
        label_config='<View><Text name="t" value="$text"/><TextArea name="desc" toName="t"/></View>',
        project_status=ProjectStatusChoices.ANNOTATING,
    )
    stats = build_project_production_stats(project)
    assert stats['label_categories_applicable'] is False
    assert stats['label_categories'] == []
    resp = business_client.get(f'/api/tasks-center/{project.id}/stats/')
    assert resp.status_code == status.HTTP_200_OK
    assert resp.json()['label_categories_applicable'] is False


@pytest.mark.django_db
def test_label_categories_applicable_when_choices_empty(stats_project):
    project, _user = stats_project
    stats = build_project_production_stats(project)
    assert stats['label_categories_applicable'] is True
    assert stats['label_categories'] == []
