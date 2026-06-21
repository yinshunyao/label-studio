from types import SimpleNamespace
from unittest.mock import patch

from django.test import RequestFactory, SimpleTestCase

from core.views import main
from users.views import user_login


class LoginRedirectTest(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    @patch('users.views.flag_set', return_value=False)
    def test_login_page_redirects_authenticated_user_to_tasks_center_with_trailing_slash(self, _flag_set):
        request = self.factory.get('/user/login/')
        request.user = SimpleNamespace(is_authenticated=True)

        response = user_login(request)

        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/tasks-center/')

    def test_main_redirects_authenticated_user_to_tasks_center_with_trailing_slash(self):
        request = self.factory.get('/')
        request.user = SimpleNamespace(is_authenticated=True, active_organization=object())
        request.session = {}

        response = main(request)

        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/tasks-center/')
