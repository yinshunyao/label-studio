import json

from django.test import Client, TestCase
from rest_framework import status

from organizations.models import Organization
from users.models import User


class SpaAuthTests(TestCase):
    def _make_user(self, username='demo', password='pytest'):
        user = User.objects.create(email=f'{username}@pytest.net', username=username)
        user.set_password(password)
        user.save()
        Organization.create_organization(created_by=user, title=username)
        return user, password

    def test_bootstrap_is_public(self):
        resp = self.client.get('/api/bootstrap')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        body = resp.json()
        self.assertIn('feature_flags', body)
        self.assertEqual(body['hostname'], '')
        self.assertNotIn('product_name', body)
        self.assertNotIn('product_brand', body)
        self.assertNotIn('password', body)

    def test_tasks_center_shell_allows_anonymous(self):
        resp = self.client.get('/tasks-center/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        content = resp.content.decode('utf-8')
        self.assertIn('react-app', content)
        self.assertIn('APP_SETTINGS', content)
        self.assertIn('id="context-menu-left"', content)
        self.assertIn('id="context-menu-right"', content)
        self.assertIn('id="dynamic-content"', content)

    def test_login_get_serves_spa_shell(self):
        resp = self.client.get('/user/login/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        content = resp.content.decode('utf-8')
        self.assertIn('react-app', content)
        self.assertNotIn('action="/user/login/', content)

    def test_json_login_then_whoami(self):
        user, password = self._make_user()
        client = Client()
        resp = client.post(
            '/api/auth/login',
            data=json.dumps({'username': user.username, 'password': password, 'persist_session': True}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        who = client.get('/api/current-user/whoami')
        self.assertEqual(who.status_code, status.HTTP_200_OK)
        self.assertEqual(who.json()['username'], user.username)

    def test_json_login_wrong_password(self):
        user, _password = self._make_user()
        resp = self.client.post(
            '/api/auth/login',
            data=json.dumps({'username': user.username, 'password': 'bad-password', 'persist_session': True}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('用户名或密码错误', resp.json()['detail'])

    def test_json_login_empty_username(self):
        resp = self.client.post(
            '/api/auth/login',
            data=json.dumps({'username': '', 'password': 'x'}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(resp.json()['detail'])

    def test_json_logout_clears_session(self):
        user, password = self._make_user('logout-user')
        client = Client()
        client.post(
            '/api/auth/login',
            data=json.dumps({'username': user.username, 'password': password}),
            content_type='application/json',
        )
        self.assertEqual(client.get('/api/current-user/whoami').status_code, status.HTTP_200_OK)
        out = client.post('/api/auth/logout', data=json.dumps({}), content_type='application/json')
        self.assertEqual(out.status_code, status.HTTP_200_OK)
        self.assertIn(
            client.get('/api/current-user/whoami').status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )
