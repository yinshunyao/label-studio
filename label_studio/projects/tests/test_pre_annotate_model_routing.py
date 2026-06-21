from django.test import TestCase

from pre_annotate.model_routing import (
    DashScopeCallKind,
    extract_dashscope_response_text,
    extract_litellm_message_content,
    is_dashscope_vl_model,
    parse_llm_result_json,
    select_dashscope_call_kind,
)


class TestDashScopeModelRouting(TestCase):
    def test_vl_model_detection(self):
        self.assertTrue(is_dashscope_vl_model("qwen-vl-max-latest"))
        self.assertTrue(is_dashscope_vl_model("qwen3-vl-plus"))
        self.assertFalse(is_dashscope_vl_model("qwen-plus-latest"))
        self.assertFalse(is_dashscope_vl_model("qwen-max"))

    def test_select_call_kind_text(self):
        self.assertEqual(
            select_dashscope_call_kind("qwen-plus-latest", "text"),
            DashScopeCallKind.GENERATION,
        )
        self.assertEqual(
            select_dashscope_call_kind("qwen-vl-max-latest", "text"),
            DashScopeCallKind.MULTIMODAL,
        )

    def test_select_call_kind_image_requires_vl(self):
        self.assertEqual(
            select_dashscope_call_kind("qwen-vl-max-latest", "image"),
            DashScopeCallKind.MULTIMODAL,
        )
        with self.assertRaises(ValueError):
            select_dashscope_call_kind("qwen-plus-latest", "image")

    def test_extract_generation_output_text(self):
        response = type("Resp", (), {"output": {"text": '[{"from_name":"a"}]'}})()
        self.assertEqual(extract_dashscope_response_text(response), '[{"from_name":"a"}]')

    def test_extract_multimodal_content_list(self):
        response = type("Resp", (), {
            "output": {
                "choices": [{"message": {"content": [{"text": "hello"}]}}],
            },
        })()
        self.assertEqual(extract_dashscope_response_text(response), "hello")

    def test_extract_litellm_content_blocks(self):
        content = [{"type": "text", "text": "part1"}, {"type": "text", "text": "part2"}]
        self.assertEqual(extract_litellm_message_content(content), "part1part2")

    def test_parse_llm_result_json_wrappers(self):
        raw = '{"results": [{"from_name": "label", "to_name": "text", "type": "labels", "value": {}}]}'
        items = parse_llm_result_json(raw)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["from_name"], "label")

    def test_parse_llm_result_json_single_object(self):
        raw = '{"from_name": "label", "to_name": "text", "type": "labels", "value": {}}'
        items = parse_llm_result_json(raw)
        self.assertEqual(len(items), 1)
