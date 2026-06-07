from django.test import TestCase
from rest_framework.test import APIClient


class TestProjectQualityReportQualityScoreCompliance(TestCase):
    def test_quality_report_returns_quality_score_compliance_and_normative_score(self):
        """回归：质检报告合规性核查需包含“质量分数要求”，且规范性按 4 项*25 分计算。"""
        from organizations.models import Organization
        from users.models import User
        from projects.models import Project
        from tasks.models import Task
        from tasks.choices import TaskStatusChoices

        org = Organization.objects.create(title="org")
        user = User.objects.create(email="u@example.com")
        user.set_password("pass")
        user.active_organization = org
        user.save()

        api_client = APIClient()
        api_client.force_authenticate(user=user)

        project = Project.objects.create(
            title="P1",
            organization=org,
            project_status="质检中",
            task_config={
                "min_quality_score": 90,
                "manual_check_percentage": 0,
                "quality_report": {
                    "compliance": {
                        "scoring_basis": {"checked": True, "actual": "符合", "requirement": "符合GB/T 42755-2023"},
                        "participant_role": {"checked": True, "actual": "符合", "requirement": "普通质检员"},
                    }
                },
            },
        )

        # 总 10 个子任务
        for _ in range(6):
            Task.objects.create(project=project, task_status=TaskStatusChoices.ANNOTATING, quality_result=0, data={})

        # 已质检 4 个（不在质检中/复检中/整改中）；首次质检通过仅 9 计 1 个（8=第一次修改接受不计入）
        Task.objects.create(project=project, task_status=TaskStatusChoices.REVIEWING, quality_result=8, data={})
        Task.objects.create(project=project, task_status=TaskStatusChoices.REVIEWING, quality_result=8, data={})
        Task.objects.create(project=project, task_status=TaskStatusChoices.REVIEWING, quality_result=9, data={})
        Task.objects.create(project=project, task_status=TaskStatusChoices.REVIEWING, quality_result=2, data={})

        resp = api_client.get(f"/api/projects/{project.id}/quality-report")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()

        stats = data.get("task_statistics") or {}
        self.assertEqual(stats.get("total_samples"), 4)
        self.assertEqual(stats.get("accepted_count"), 4)
        self.assertEqual(stats.get("rejected_count"), 0)

        compliance = data.get("compliance") or {}
        self.assertIn("quality_score", compliance)
        self.assertEqual(compliance["quality_score"].get("requirement"), "≥90%")
        self.assertEqual(compliance["quality_score"].get("actual"), "25%")
        self.assertFalse(compliance["quality_score"].get("checked"))

        report_details = data.get("report_details") or {}
        # sampling_rate: manual_check_percentage=0 -> checked True (25)
        # quality_score: 25 < 90 -> False (0)
        # scoring_basis: True (25)
        # participant_role: True (25)
        self.assertEqual(report_details.get("normative_score"), 75)

    def test_quality_score_includes_reject_pending_in_denominator(self):
        """初次质检已驳回（quality_result=1 + 审核中）计入分母，与首次通过(9)一起算通过率。"""
        from organizations.models import Organization
        from users.models import User
        from projects.models import Project
        from tasks.models import Task
        from tasks.choices import TaskStatusChoices

        org = Organization.objects.create(title="org2")
        user = User.objects.create(email="u2@example.com")
        user.set_password("pass")
        user.active_organization = org
        user.save()

        api_client = APIClient()
        api_client.force_authenticate(user=user)

        project = Project.objects.create(
            title="P2",
            organization=org,
            project_status="质检中",
            task_config={"min_quality_score": 90, "manual_check_percentage": 100},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.REVIEWING,
            quality_result=9,
            data={},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.REVIEWING,
            quality_result=1,
            data={},
        )

        resp = api_client.get(f"/api/projects/{project.id}/quality-report")
        self.assertEqual(resp.status_code, 200)
        body = resp.json() or {}
        compliance = body.get("compliance") or {}
        stats = body.get("task_statistics") or {}
        self.assertEqual(stats.get("total_samples"), 2)
        self.assertEqual(stats.get("accepted_count"), 1)
        self.assertEqual(stats.get("rejected_count"), 1)
        # 分母 2（1 个 9 + 1 个初次驳回待定），分子 1 → 50%
        self.assertEqual(compliance.get("quality_score", {}).get("actual"), "50%")

    def test_quality_score_includes_correction_reject_in_denominator(self):
        """整改中且 quality_result=1 计入初次质检分母。"""
        from organizations.models import Organization
        from users.models import User
        from projects.models import Project
        from tasks.models import Task
        from tasks.choices import TaskStatusChoices

        org = Organization.objects.create(title="org3")
        user = User.objects.create(email="u3@example.com")
        user.set_password("pass")
        user.active_organization = org
        user.save()

        api_client = APIClient()
        api_client.force_authenticate(user=user)

        project = Project.objects.create(
            title="P3",
            organization=org,
            project_status="质检中",
            task_config={"min_quality_score": 90, "manual_check_percentage": 100},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.REVIEWING,
            quality_result=9,
            data={},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.CORRECTION,
            quality_result=1,
            data={},
        )

        resp = api_client.get(f"/api/projects/{project.id}/quality-report")
        self.assertEqual(resp.status_code, 200)
        body = resp.json() or {}
        compliance = body.get("compliance") or {}
        stats = body.get("task_statistics") or {}
        self.assertEqual(stats.get("total_samples"), 2)
        self.assertEqual(stats.get("accepted_count"), 1)
        self.assertEqual(stats.get("rejected_count"), 1)
        self.assertEqual(compliance.get("quality_score", {}).get("actual"), "50%")

    def test_task_statistics_after_project_completed_uses_quality_result_not_transient_status(self):
        """审核通过后子任务为「已完成」，抽检/接受/驳回仍按 quality_result 统计，不应全为 0。"""
        from organizations.models import Organization
        from users.models import User
        from projects.models import Project
        from tasks.models import Task
        from tasks.choices import TaskStatusChoices

        org = Organization.objects.create(title="org_done")
        user = User.objects.create(email="u_done@example.com")
        user.set_password("pass")
        user.active_organization = org
        user.save()

        api_client = APIClient()
        api_client.force_authenticate(user=user)

        project = Project.objects.create(
            title="P_done",
            organization=org,
            project_status="已完成",
            task_config={"min_quality_score": 90, "manual_check_percentage": 100},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.COMPLETED,
            quality_result=9,
            data={},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.COMPLETED,
            quality_result=8,
            data={},
        )
        Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.COMPLETED,
            quality_result=9,
            data={},
        )

        resp = api_client.get(f"/api/projects/{project.id}/quality-report")
        self.assertEqual(resp.status_code, 200)
        stats = (resp.json() or {}).get("task_statistics") or {}
        self.assertEqual(stats.get("total_samples"), 3)
        self.assertEqual(stats.get("accepted_count"), 3)
        self.assertEqual(stats.get("rejected_count"), 0)

