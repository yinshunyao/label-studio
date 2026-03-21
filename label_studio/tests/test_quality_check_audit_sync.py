"""审核结论与子任务展示同步、补充质检策略（quality_check_policy）。"""
import json
from types import SimpleNamespace

import pytest
from projects.choices import ProjectStatusChoices
from projects.models import Project
from projects.quality_check_policy import (
    project_allows_supplemental_qc,
    qc_distribution_task_statuses,
    quality_inspector_can_operate_task,
)
from tasks.choices import TaskStatusChoices
from tasks.models import Task


@pytest.mark.parametrize(
    'project_status,expected',
    [
        (ProjectStatusChoices.REVIEWING, True),
        (ProjectStatusChoices.RECHECKING, True),
        (ProjectStatusChoices.RECHECK, True),
        (ProjectStatusChoices.QUALITY_CHECKING, False),
        (ProjectStatusChoices.ANNOTATING, False),
    ],
)
def test_project_allows_supplemental_qc(project_status, expected):
    p = SimpleNamespace(project_status=project_status)
    assert project_allows_supplemental_qc(p) is expected


def test_qc_distribution_includes_review_when_project_reviewing():
    p = SimpleNamespace(project_status=ProjectStatusChoices.REVIEWING)
    st = qc_distribution_task_statuses(p)
    assert TaskStatusChoices.REVIEWING in st
    assert TaskStatusChoices.QUALITY_CHECKING in st


def test_quality_inspector_cannot_operate_correction_even_when_project_reviewing():
    proj = SimpleNamespace(project_status=ProjectStatusChoices.REVIEWING)
    task = SimpleNamespace(task_status=TaskStatusChoices.CORRECTION)
    assert quality_inspector_can_operate_task(proj, task) is False


def test_quality_inspector_can_supplemental_on_reviewing_subtask():
    proj = SimpleNamespace(project_status=ProjectStatusChoices.REVIEWING)
    task = SimpleNamespace(task_status=TaskStatusChoices.REVIEWING)
    assert quality_inspector_can_operate_task(proj, task) is True


def test_quality_inspector_cannot_reviewing_subtask_when_project_quality_checking():
    proj = SimpleNamespace(project_status=ProjectStatusChoices.QUALITY_CHECKING)
    task = SimpleNamespace(task_status=TaskStatusChoices.REVIEWING)
    assert quality_inspector_can_operate_task(proj, task) is False


@pytest.mark.django_db
def test_project_review_approve_syncs_pending_subtasks_only(business_client):
    user = business_client.user
    org = business_client.organization
    project = Project.objects.create(
        title='audit-sync',
        created_by=user,
        organization=org,
        label_config='<View><Text name="t" value="$text"/></View>',
        project_status=ProjectStatusChoices.REVIEWING,
    )
    t_review = Task.objects.create(
        project=project,
        data={'text': 'a'},
        task_status=TaskStatusChoices.REVIEWING,
        overlap=1,
    )
    t_corr = Task.objects.create(
        project=project,
        data={'text': 'b'},
        task_status=TaskStatusChoices.CORRECTION,
        overlap=1,
    )
    t_ann = Task.objects.create(
        project=project,
        data={'text': 'c'},
        task_status=TaskStatusChoices.ANNOTATING,
        overlap=1,
    )

    url = f'/api/projects/{project.id}/quality-report/review/'
    resp = business_client.post(
        url,
        data=json.dumps({'action': 'approve', 'reviewer_note': 'ok'}),
        content_type='application/json',
    )
    assert resp.status_code == 200, resp.content

    project.refresh_from_db()
    assert project.project_status == ProjectStatusChoices.COMPLETED

    t_review.refresh_from_db()
    t_corr.refresh_from_db()
    t_ann.refresh_from_db()
    assert t_review.task_status == TaskStatusChoices.COMPLETED
    assert t_corr.task_status == TaskStatusChoices.CORRECTION
    assert t_ann.task_status == TaskStatusChoices.ANNOTATING


@pytest.mark.django_db
def test_project_review_reject_moves_pending_to_recheck(business_client):
    user = business_client.user
    org = business_client.organization
    project = Project.objects.create(
        title='audit-reject',
        created_by=user,
        organization=org,
        label_config='<View><Text name="t" value="$text"/></View>',
        project_status=ProjectStatusChoices.REVIEWING,
    )
    t_review = Task.objects.create(
        project=project,
        data={'text': 'a'},
        task_status=TaskStatusChoices.REVIEWING,
        overlap=1,
        quality_check_records=[{'user_id': 1, 'action': 'approve'}],
    )

    url = f'/api/projects/{project.id}/quality-report/review/'
    resp = business_client.post(
        url,
        data=json.dumps({'action': 'reject', 'reviewer_note': 'back'}),
        content_type='application/json',
    )
    assert resp.status_code == 200, resp.content

    project.refresh_from_db()
    assert project.project_status == ProjectStatusChoices.RECHECK

    t_review.refresh_from_db()
    assert t_review.task_status == TaskStatusChoices.RECHECK
    assert t_review.quality_check_records == []
