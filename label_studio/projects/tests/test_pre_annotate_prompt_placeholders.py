from django.test import TestCase

from pre_annotate.prompt_generator import (
    detect_object_tags,
    generate_system_prompt,
    validate_label_config_for_prompt,
)
from projects.template_prompts import (
    build_pre_annotate_placeholder_context,
    invalidate_template_index_cache,
    render_pre_annotate_prompt_shell,
)


SAMPLE_LABEL_CONFIG = """<View>
  <Image name="image" value="$image"/>
  <Choices name="choice" toName="image">
    <Choice value="A"/>
  </Choices>
</View>"""


class TestPreAnnotatePromptPlaceholders(TestCase):
    def setUp(self):
        invalidate_template_index_cache()

    def test_build_context_from_image_classification_template(self):
        ctx = build_pre_annotate_placeholder_context('image-classification')
        self.assertTrue(ctx['template_name'])
        self.assertIn(ctx['template_name'], ctx['role_definition'])
        self.assertTrue(ctx['template_description'])
        self.assertEqual(ctx['task_goal'], ctx['template_description'])

    def test_render_shell_substitutes_role_and_task_goal(self):
        shell = '{role_definition}\n\n## 任务目标\n{task_goal}\n\n{label_config}'
        ctx = build_pre_annotate_placeholder_context('image-classification')
        rendered = render_pre_annotate_prompt_shell(
            shell,
            {**ctx, 'label_config': '<View/>'},
        )
        self.assertNotIn('{role_definition}', rendered)
        self.assertNotIn('{task_goal}', rendered)
        self.assertIn(ctx['template_name'], rendered)
        self.assertIn('<View/>', rendered)

    def test_generate_system_prompt_includes_template_metadata(self):
        prompt = generate_system_prompt(
            SAMPLE_LABEL_CONFIG,
            system_prompt_template='{role_definition}\n{task_goal}\n{label_descriptions}',
            template_id='image-classification',
        )
        template_name = build_pre_annotate_placeholder_context('image-classification')['template_name']
        self.assertIn(template_name, prompt)
        self.assertNotIn('{role_definition}', prompt)
        self.assertIn('Choices', prompt)

    def test_generate_system_prompt_audio_choices_without_image(self):
        label_config = """<View>
  <Audio name="audio" value="$audio"/>
  <Choices name="choice" toName="audio">
    <Choice value="speech"/>
    <Choice value="noise"/>
  </Choices>
</View>"""
        prompt = generate_system_prompt(label_config)
        self.assertIn('Choices', prompt)
        self.assertNotIn('未找到 Image', prompt)
        self.assertEqual(detect_object_tags(label_config), ['Audio'])

    def test_generate_system_prompt_text_choices_without_image(self):
        label_config = """<View>
  <Text name="text" value="$text"/>
  <Choices name="sentiment" toName="text">
    <Choice value="Positive"/>
    <Choice value="Negative"/>
  </Choices>
</View>"""
        validate_label_config_for_prompt(label_config)
        prompt = generate_system_prompt(label_config)
        self.assertIn('choices', prompt.lower())
        self.assertNotIn('未找到 Image', prompt)

    def test_validate_only_rejects_empty_label_config(self):
        with self.assertRaises(ValueError):
            validate_label_config_for_prompt('   ')
        validate_label_config_for_prompt('<View><Header value="仅标题"/></View>')

    def test_generate_system_prompt_point_cloud_cuboid(self):
        label_config = """<View>
  <PointCloud name="pcd" value="$point_cloud"/>
  <CuboidLabels name="bbox3d" toName="pcd">
    <Label value="构件"/>
    <Label value="障碍物"/>
  </CuboidLabels>
</View>"""
        validate_label_config_for_prompt(label_config)
        prompt = generate_system_prompt(label_config)
        self.assertIn('CuboidLabels', prompt)
        self.assertIn('cuboidlabels', prompt)
        self.assertIn('PointCloud', prompt)
        self.assertEqual(detect_object_tags(label_config), ['PointCloud'])

    def test_try_generate_with_empty_label_config_falls_back_to_template(self):
        from projects.template_prompts import try_generate_pre_annotate_prompt

        prompt = try_generate_pre_annotate_prompt('共指消解和实体链接', '')
        self.assertTrue(prompt)
        self.assertIn('Labels', prompt)
        self.assertNotIn('{label_config}', prompt)

    def test_try_generate_coreference_by_template_key(self):
        from projects.template_prompts import try_generate_pre_annotate_prompt

        prompt = try_generate_pre_annotate_prompt('coreference-resolution-and-entity-linking', '')
        self.assertTrue(prompt)
        self.assertIn('名词', prompt)

    def test_generate_system_prompt_span_labels_includes_offset_rules(self):
        label_config = """<View>
  <Text name="text" value="$text"/>
  <Labels name="label" toName="text">
    <Label value="实体"/>
  </Labels>
</View>"""
        prompt = generate_system_prompt(label_config)
        self.assertIn('start', prompt)
        self.assertIn('end', prompt)
        self.assertIn('不包含', prompt)
        self.assertIn('value.text', prompt)
        self.assertIn('文本 span 字符偏移', prompt)
        self.assertNotIn('伊隆', prompt)
