from django.test import SimpleTestCase

from pre_annotate.dashscope_models import (
    FALLBACK_MODELS,
    _is_qwen_preannotation_model,
    list_preannotation_llm_models,
)


class TestDashScopeModelFilter(SimpleTestCase):
    def test_include_text_and_vl(self):
        self.assertTrue(_is_qwen_preannotation_model('qwen-plus'))
        self.assertTrue(_is_qwen_preannotation_model('qwen-vl-max'))
        self.assertTrue(_is_qwen_preannotation_model('qwen3.6-plus'))

    def test_exclude_realtime_and_third_party(self):
        self.assertFalse(_is_qwen_preannotation_model('qwen3-tts-flash'))
        self.assertFalse(_is_qwen_preannotation_model('qwen3-asr-flash-realtime'))
        self.assertFalse(_is_qwen_preannotation_model('deepseek-v4-flash'))
        self.assertFalse(_is_qwen_preannotation_model('ZHIPU/GLM-5'))

    def test_fallback_without_api_key(self):
        payload = list_preannotation_llm_models(api_key='', force_refresh=True)
        self.assertEqual(payload['source'], 'fallback')
        self.assertEqual(payload['models'], FALLBACK_MODELS)
        self.assertIn('未配置', payload['error'] or '')
