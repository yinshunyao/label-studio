from unittest.mock import MagicMock, patch

from django.test import TestCase


class TestPreAnnotateServiceNotify(TestCase):
    @patch("pre_annotate.service._ensure_thread_for_project")
    @patch("pre_annotate.startup.is_subprocess_service_running", return_value=True)
    def test_notify_skips_local_thread_when_subprocess_running(self, _mock_subprocess, mock_ensure):
        from pre_annotate.service import notify_new_project

        notify_new_project(55)
        mock_ensure.assert_not_called()

    @patch("pre_annotate.service._ensure_thread_for_project")
    @patch("pre_annotate.startup.is_subprocess_service_running", return_value=False)
    def test_notify_starts_local_thread_in_thread_mode(self, _mock_subprocess, mock_ensure):
        from pre_annotate.service import notify_new_project

        notify_new_project(55)
        mock_ensure.assert_called_once_with(55)

    def test_poll_does_not_duplicate_alive_thread(self):
        from pre_annotate import service as svc

        alive_thread = MagicMock()
        alive_thread.is_alive.return_value = True
        with svc._thread_lock:
            svc._running_threads[99] = alive_thread

        try:
            with patch.object(svc.threading, "Thread") as mock_thread_cls:
                svc._ensure_thread_for_project(99)
                mock_thread_cls.assert_not_called()
        finally:
            with svc._thread_lock:
                svc._running_threads.pop(99, None)
