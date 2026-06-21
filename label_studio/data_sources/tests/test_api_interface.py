import base64
import json
import os
import tempfile

from django.test import SimpleTestCase

from data_sources.api_interface import (
    ANNOTATION_TEMPLATES,
    build_example_payload,
    decode_image_base64,
    expand_ingest_batch_for_project,
    is_ingest_batch_relative_path,
    is_ingest_image_index_path,
    normalize_ingest_body,
    persist_inline_task_images,
)
from data_sources.models import DataSource


class ApiInterfaceIngestTests(SimpleTestCase):
    def test_native_json_normalizes_tasks(self):
        body = {'tasks': [{'data': {'image': 'http://example.com/a.jpg'}}]}
        tasks, meta = normalize_ingest_body(body, 'native_json', has_preannotation=False)
        self.assertEqual(len(tasks), 1)
        self.assertEqual(tasks[0]['data']['image'], 'http://example.com/a.jpg')
        self.assertTrue(meta['normalized'])
        self.assertFalse(meta['has_preannotation'])

    def test_data_only_example(self):
        example = build_example_payload('native_json', has_preannotation=False)
        self.assertEqual(len(example['tasks']), 1)
        self.assertNotIn('predictions', example['tasks'][0])

    def test_object_detection_example(self):
        example = build_example_payload(
            'native_json',
            has_preannotation=True,
            annotation_template='object_detection',
        )
        result = example['tasks'][0]['predictions'][0]['result'][0]
        self.assertEqual(result['type'], 'rectanglelabels')

    def test_image_classification_example(self):
        example = build_example_payload(
            'native_json',
            has_preannotation=True,
            annotation_template='image_classification',
        )
        task_data = example['tasks'][0]['data']
        self.assertIn('image_base64', task_data)
        result = example['tasks'][0]['predictions'][0]['result'][0]
        self.assertEqual(result['type'], 'choices')

    def test_decode_image_base64_raw(self):
        raw = base64.b64encode(b'\xff\xd8\xff\xd9').decode('ascii')
        data, ext = decode_image_base64(raw)
        self.assertEqual(ext, 'jpg')
        self.assertEqual(data, b'\xff\xd8\xff\xd9')

    def test_decode_image_base64_data_url(self):
        payload = base64.b64encode(b'png-bytes').decode('ascii')
        raw = f'data:image/png;base64,{payload}'
        data, ext = decode_image_base64(raw)
        self.assertEqual(ext, 'png')
        self.assertEqual(data, b'png-bytes')

    def test_persist_inline_task_images(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.settings(DATA_ROOT_DIR=tmp):
                tasks = [
                    {
                        'data': {
                            'image_base64': base64.b64encode(b'\xff\xd8\xff\xd9').decode('ascii'),
                            'image_filename': 'a.jpg',
                        }
                    }
                ]
                paths = persist_inline_task_images(9, tasks, 'ingest/images/test_batch')
                self.assertEqual(len(paths), 1)
                self.assertTrue(paths[0].endswith('a.jpg'))
                self.assertIn('local-storage://', tasks[0]['data']['image'])
                abs_file = os.path.join(tmp, 'data-sources', '9', paths[0])
                self.assertTrue(os.path.isfile(abs_file))

    def test_rejects_preannotation_when_disabled(self):
        body = {
            'tasks': [
                {
                    'data': {'image': 'http://example.com/a.jpg'},
                    'predictions': [{'result': []}],
                }
            ]
        }
        with self.assertRaises(ValueError):
            normalize_ingest_body(body, 'native_json', has_preannotation=False)

    def test_template_type_mismatch(self):
        body = {
            'tasks': [
                {
                    'data': {'image': 'http://example.com/a.jpg'},
                    'predictions': [
                        {
                            'result': [
                                {
                                    'type': 'choices',
                                    'value': {'choices': ['Cat']},
                                }
                            ]
                        }
                    ],
                }
            ]
        }
        with self.assertRaises(ValueError):
            normalize_ingest_body(
                body,
                'native_json',
                has_preannotation=True,
                annotation_template='object_detection',
            )

    def test_annotation_templates_defined(self):
        self.assertIn('semantic_segmentation', ANNOTATION_TEMPLATES)

    def test_ingest_batch_path_helpers(self):
        self.assertTrue(is_ingest_batch_relative_path('ingest/batch_abc.json'))
        self.assertTrue(
            is_ingest_batch_relative_path('data-sources/46/ingest/batch_abc.json')
        )
        self.assertFalse(is_ingest_batch_relative_path('ingest/images/x.jpg'))
        self.assertTrue(is_ingest_image_index_path('ingest/images/x.jpg'))

    def test_expand_ingest_batch_for_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.settings(DATA_ROOT_DIR=tmp):
                ds = DataSource(id=46, storage_type='api_interface', name='t')
                batch_rel = 'ingest/batch_test.json'
                scoped = f'data-sources/46/{batch_rel}'
                abs_path = os.path.join(tmp, scoped)
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                payload = {
                    'tasks': [
                        {
                            'data': {'image': 'ingest/images/b1/a.jpg'},
                            'predictions': [
                                {
                                    'result': [
                                        {
                                            'type': 'choices',
                                            'value': {'choices': ['Cat']},
                                        }
                                    ],
                                    'score': 0.9,
                                }
                            ],
                        }
                    ]
                }
                with open(abs_path, 'w', encoding='utf-8') as handle:
                    json.dump(payload, handle)

                drafts = expand_ingest_batch_for_project(
                    ds,
                    {'relative_path': batch_rel, 'ingest_batch': True},
                )
                self.assertEqual(len(drafts), 1)
                self.assertIn('local-storage://data-sources/46/', drafts[0]['data']['image'])
                self.assertEqual(len(drafts[0]['predictions']), 1)
