from django.test import TestCase

from pre_annotate.result_utils import normalize_text_span_offsets, resolve_span_source_text

COREF_TEXT = '伊隆·马斯克是特斯拉的首席执行官。他于2003年创立了这家公司。'
COREF_LABEL_CONFIG = """<View>
  <Labels name="label" toName="text">
    <Label value="名词" background="red"/>
    <Label value="代词" background="darkorange"/>
  </Labels>
  <Text name="text" value="$corefText"/>
</View>"""


class TestNormalizeTextSpanOffsets(TestCase):
    def test_fixes_llm_wrong_offsets_for_coref_sample(self):
        raw = [
            {
                'from_name': 'label',
                'to_name': 'text',
                'type': 'labels',
                'score': 0.98,
                'value': {
                    'start': 0,
                    'end': 5,
                    'text': '伊隆·马斯克',
                    'labels': ['名词'],
                },
            },
            {
                'from_name': 'label',
                'to_name': 'text',
                'type': 'labels',
                'score': 0.97,
                'value': {
                    'start': 9,
                    'end': 12,
                    'text': '特斯拉',
                    'labels': ['名词'],
                },
            },
            {
                'from_name': 'label',
                'to_name': 'text',
                'type': 'labels',
                'score': 0.96,
                'value': {
                    'start': 22,
                    'end': 23,
                    'text': '他',
                    'labels': ['代词'],
                },
            },
        ]
        fixed = normalize_text_span_offsets(
            raw,
            label_config=COREF_LABEL_CONFIG,
            task_data={'corefText': COREF_TEXT},
        )
        self.assertEqual(fixed[0]['value']['start'], 0)
        self.assertEqual(fixed[0]['value']['end'], 6)
        self.assertEqual(COREF_TEXT[0:6], '伊隆·马斯克')

        self.assertEqual(fixed[1]['value']['start'], 7)
        self.assertEqual(fixed[1]['value']['end'], 10)
        self.assertEqual(COREF_TEXT[7:10], '特斯拉')

        self.assertEqual(fixed[2]['value']['start'], 17)
        self.assertEqual(fixed[2]['value']['end'], 18)
        self.assertEqual(COREF_TEXT[17:18], '他')

    def test_resolve_span_source_text_from_label_config(self):
        source = resolve_span_source_text(
            to_name='text',
            label_config=COREF_LABEL_CONFIG,
            task_data={'corefText': COREF_TEXT},
        )
        self.assertEqual(source, COREF_TEXT)
