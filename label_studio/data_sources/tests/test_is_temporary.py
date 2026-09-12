from types import SimpleNamespace
from uuid import uuid4

from django.test import TestCase

from data_sources.models import DataSource
from data_sources.serializers import DataSourceSerializer
from organizations.models import Organization
from users.models import Role, User


class DataSourceIsTemporaryTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='tmp-ds-org')
        self.role, _ = Role.objects.get_or_create(
            code='admin',
            defaults={'name': '管理员', 'role_type': 'system'},
        )
        self.user = User.objects.create(email='tmp-ds@example.com', role=self.role)
        self.user.active_organization = self.org
        self.user.save()

    def _base_payload(self, **extra):
        payload = {
            'name': extra.get('name', 'client-preview'),
            'code': extra.get('code', f'client_preview_{uuid4().hex[:12]}'),
            'category': 'image',
            'data_structure': 'media',
            'storage_type': 'client',
        }
        payload.update(extra)
        return payload

    def _save_serializer(self, data):
        request = SimpleNamespace(user=self.user)
        serializer = DataSourceSerializer(data=data, context={'request': request})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        return serializer.save()

    def test_model_save_coerces_none_is_temporary(self):
        source = DataSource(
            name='null-flag',
            category='image',
            data_structure='media',
            storage_type='client',
            created_by=self.user,
            is_temporary=None,
        )
        source.save()
        source.refresh_from_db()
        self.assertFalse(source.is_temporary)

    def test_serializer_create_omits_is_temporary(self):
        instance = self._save_serializer(self._base_payload())
        self.assertFalse(instance.is_temporary)

    def test_serializer_create_null_is_temporary(self):
        instance = self._save_serializer(self._base_payload(is_temporary=None))
        self.assertFalse(instance.is_temporary)

    def test_serializer_create_true_is_temporary(self):
        instance = self._save_serializer(self._base_payload(is_temporary=True))
        self.assertTrue(instance.is_temporary)

    def test_api_client_upload_temporary_source(self):
        from rest_framework.test import APIClient

        client = APIClient()
        client.force_authenticate(user=self.user)
        response = client.post(
            '/api/data-sources/sources/',
            self._base_payload(
                name='client-upload-temp',
                code='client_upload_temp_001',
                is_temporary=True,
            ),
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data.get('is_temporary'))
        self.assertTrue(DataSource.objects.get(id=response.data['id']).is_temporary)

    def test_api_create_with_null_is_temporary(self):
        from rest_framework.test import APIClient

        client = APIClient()
        client.force_authenticate(user=self.user)
        response = client.post(
            '/api/data-sources/sources/',
            self._base_payload(name='client-null-flag', is_temporary=None),
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(response.data.get('is_temporary'))
