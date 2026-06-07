from unittest.mock import patch

from django.test import TestCase

from pre_annotate.worker import (
    _extract_task_input,
    _extract_text_from_task,
    _format_field_value_for_llm,
    _get_labeled_data_types,
)


class _FakeProject:
    def __init__(self, label_config: str):
        self.label_config = label_config


class _FakeTask:
    def __init__(self, data: dict, label_config: str):
        self.data = data
        self.project = _FakeProject(label_config)


COREF_LABEL_CONFIG = """<View>
  <Labels name="label" toName="text">
    <Label value="名词" background="red"/>
    <Label value="代词" background="darkorange"/>
  </Labels>
  <Text name="text" value="$corefText"/>
</View>"""

RESPONSE_SELECTION_CONFIG = """<View>
  <Paragraphs name="prg" value="$humanMachineDialogue" layout="dialogue" />
  <Choices name="resp" toName="prg">
    <Choice value="一" />
  </Choices>
</View>"""

TEXT_INFO_CONFIG = """<View>
  <Text name="text" value="$text"/>
  <Labels name="label" toName="text"/>
</View>"""


class TestPreAnnotateWorkerInput(TestCase):
    def test_get_labeled_data_types_matches_label_config(self):
        data_types = _get_labeled_data_types(COREF_LABEL_CONFIG)
        self.assertEqual(data_types.get('corefText'), 'Text')

    def test_format_field_value_for_llm_json(self):
        payload = {"dialogue": [{"author": "用户", "text": "你好"}]}
        formatted = _format_field_value_for_llm(payload)
        self.assertIn("dialogue", formatted)
        self.assertIn("你好", formatted)

    def test_extract_text_from_coref_task(self):
        task = _FakeTask(
            {"corefText": "小明说他会来，他明天到。"},
            COREF_LABEL_CONFIG,
        )
        text = _extract_text_from_task(task)
        self.assertIn("小明说他会来", text)
        self.assertIn("[corefText]", text)

    def test_extract_task_input_prefers_text_when_no_image(self):
        task = _FakeTask(
            {"corefText": "测试文本"},
            COREF_LABEL_CONFIG,
        )
        value, kind = _extract_task_input(task)
        self.assertEqual(kind, "text")
        self.assertIn("测试文本", value)

    def test_extract_task_input_image_when_media_present(self):
        label_config = """<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image"/>
</View>"""
        task = _FakeTask(
            {"image": "local-storage://ds/1/sample.jpg"},
            label_config,
        )
        value, kind = _extract_task_input(task)
        self.assertEqual(kind, "image")
        self.assertTrue(value.startswith("local-storage://"))

    def test_structured_json_ignores_data_file_when_template_binds_coref_text(self):
        task = _FakeTask(
            {
                "corefText": "结构化 JSON 解析后的正文",
                "data_file": "local-storage://ds/1/sample.json",
            },
            COREF_LABEL_CONFIG,
        )
        value, kind = _extract_task_input(task)
        self.assertEqual(kind, "text")
        self.assertIn("结构化 JSON 解析后的正文", value)
        self.assertNotIn("sample.json", value)

    def test_text_info_uses_text_field_not_data_file(self):
        task = _FakeTask(
            {
                "text": "markdown 正文",
                "data_file": "local-storage://ds/9/docs/readme.md",
                "text_render_type": "markdown",
            },
            TEXT_INFO_CONFIG,
        )
        value, kind = _extract_task_input(task)
        self.assertEqual(kind, "text")
        self.assertIn("markdown 正文", value)
        self.assertNotIn("readme.md", value)

    def test_paragraphs_dialogue_array(self):
        dialogue = [
            {"author": "用户", "text": "你好"},
            {"author": "机器人", "text": "您好"},
        ]
        task = _FakeTask({"humanMachineDialogue": dialogue}, RESPONSE_SELECTION_CONFIG)
        value, kind = _extract_task_input(task)
        self.assertEqual(kind, "text")
        self.assertIn("humanMachineDialogue", value)
        self.assertIn("你好", value)


class TestPreAnnotatePredictorText(TestCase):
    @patch("pre_annotate.predictor.PreAnnotatePredictor._predict_dashscope_text")
    def test_predict_text_route(self, mock_predict_text):
        from pre_annotate.predictor import PreAnnotatePredictor

        mock_predict_text.return_value = '[{"from_name":"label","to_name":"text","type":"labels","score":0.9,"value":{"start":0,"end":2,"text":"小明","labels":["名词"]}}]'
        predictor = PreAnnotatePredictor(
            system_prompt="test",
            model="dashscope/qwen-vl-max-latest",
            api_key="test-key",
        )
        result = predictor.predict("待标注文本", input_kind="text")
        self.assertEqual(len(result), 1)
        mock_predict_text.assert_called_once()

    @patch("dashscope.Generation.call")
    def test_dashscope_text_model_uses_generation_api(self, mock_generation_call):
        from pre_annotate.predictor import PreAnnotatePredictor

        sample_result = (
            '[{"from_name":"label","to_name":"text","type":"labels","score":0.9,'
            '"value":{"start":0,"end":2,"text":"小明","labels":["名词"]}}]'
        )

        class _FakeOutput:
            finish_reason = "stop"
            text = sample_result
            choices = []

        class _FakeResponse:
            status_code = 200
            output = _FakeOutput()

        mock_generation_call.return_value = _FakeResponse()

        predictor = PreAnnotatePredictor(
            system_prompt="system",
            model="dashscope/qwen-plus-latest",
            api_key="test-key",
        )
        result = predictor.predict("测试文本", input_kind="text")
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["value"]["text"], "小明")
        mock_generation_call.assert_called_once()
        call_kwargs = mock_generation_call.call_args.kwargs
        self.assertEqual(call_kwargs["model"], "qwen-plus-latest")
        self.assertEqual(call_kwargs["messages"][0]["content"], "system")

    @patch("dashscope.MultiModalConversation.call")
    def test_dashscope_vl_text_model_uses_multimodal_api(self, mock_multimodal_call):
        from pre_annotate.predictor import PreAnnotatePredictor

        class _FakeResponse:
            status_code = 200
            output = type("Output", (), {
                "choices": [{"message": {"content": [{"text": "[]"}]}}],
            })()

        mock_multimodal_call.return_value = _FakeResponse()

        predictor = PreAnnotatePredictor(
            system_prompt="system",
            model="dashscope/qwen-vl-max-latest",
            api_key="test-key",
        )
        predictor.predict("测试文本", input_kind="text")
        mock_multimodal_call.assert_called_once()
        call_kwargs = mock_multimodal_call.call_args.kwargs
        self.assertEqual(call_kwargs["model"], "qwen-vl-max-latest")
        self.assertEqual(call_kwargs["messages"][0]["content"], [{"text": "system"}])
