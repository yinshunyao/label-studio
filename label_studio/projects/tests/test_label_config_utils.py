from django.test import SimpleTestCase

from projects.label_config_utils import (
    label_config_enables_markdown_editor,
    project_config_ready_for_labeling,
)


class _ProjectStub:
    def __init__(self, label_config, parsed=None):
        self.label_config = label_config
        self._parsed = parsed if parsed is not None else {}

    def get_parsed_config(self):
        return self._parsed


PDF_MD_CONFIG = """
<View>
  <Pdf name="source_pdf" value="$pdf" />
  <Text name="markdown_source" value="$markdown_text" markdownEditor="true" />
</View>
"""


class LabelConfigUtilsTests(SimpleTestCase):
    def test_markdown_editor_template_without_control_tags_is_ready(self):
        project = _ProjectStub(PDF_MD_CONFIG, parsed={})
        self.assertTrue(label_config_enables_markdown_editor(PDF_MD_CONFIG))
        self.assertTrue(project_config_ready_for_labeling(project))

    def test_empty_config_not_ready(self):
        project = _ProjectStub("", parsed={})
        self.assertFalse(project_config_ready_for_labeling(project))

    def test_control_tags_still_ready(self):
        config = '<View><Text name="t" value="$text"/><Choices name="c" toName="t"><Choice value="A"/></Choices></View>'
        project = _ProjectStub(config, parsed={"choices.c": {"type": "Choices"}})
        self.assertTrue(project_config_ready_for_labeling(project))
