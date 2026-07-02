from django.test import SimpleTestCase

from projects.label_config_utils import is_label_only_config_change, strip_label_choice_elements
from users.role_utils import (
    can_edit_label_config_code,
    can_use_label_config_smart_generate,
    is_super_admin,
    is_template_manager,
)


class _RoleStub:
    def __init__(self, code):
        self.code = code


class _UserStub:
    def __init__(self, code):
        self.role = _RoleStub(code) if code else None


SAMPLE_CONFIG = """
<View>
  <RectangleLabels name="label" toName="image">
    <Label value="Cat" background="#FFA39E"/>
  </RectangleLabels>
  <Image name="image" value="$image"/>
</View>
""".strip()

SAMPLE_LABELS_ONLY_CHANGE = """
<View>
  <RectangleLabels name="label" toName="image">
    <Label value="Dog" background="#D4380D"/>
    <Label value="Bird" background="#1890FF"/>
  </RectangleLabels>
  <Image name="image" value="$image"/>
</View>
""".strip()

SAMPLE_STRUCTURE_CHANGE = """
<View>
  <Text name="text" value="$text"/>
  <Choices name="choice" toName="text">
    <Choice value="Positive"/>
  </Choices>
</View>
""".strip()


class RoleUtilsTests(SimpleTestCase):
    def test_super_admin_can_edit_label_config_code(self):
        user = _UserStub('super_admin')
        self.assertTrue(is_super_admin(user))
        self.assertTrue(can_edit_label_config_code(user))
        self.assertTrue(is_template_manager(user))

    def test_general_admin_not_template_manager_but_can_smart_generate(self):
        user = _UserStub('general_admin')
        self.assertFalse(can_edit_label_config_code(user))
        self.assertTrue(can_use_label_config_smart_generate(user))
        self.assertFalse(is_template_manager(user))

    def test_admin_can_use_smart_generate_without_raw_code_edit(self):
        user = _UserStub('admin')
        self.assertFalse(can_edit_label_config_code(user))
        self.assertTrue(can_use_label_config_smart_generate(user))

    def test_annotator_is_not_template_manager(self):
        user = _UserStub('annotator')
        self.assertFalse(is_template_manager(user))


class LabelConfigCodePermissionTests(SimpleTestCase):
    def test_strip_label_choice_elements_removes_labels(self):
        stripped = strip_label_choice_elements(SAMPLE_CONFIG)
        self.assertNotIn('Cat', stripped)
        self.assertIn('RectangleLabels', stripped)
        self.assertIn('Image', stripped)

    def test_label_only_change_detected(self):
        self.assertTrue(is_label_only_config_change(SAMPLE_CONFIG, SAMPLE_LABELS_ONLY_CHANGE))

    def test_structure_change_detected(self):
        self.assertFalse(is_label_only_config_change(SAMPLE_CONFIG, SAMPLE_STRUCTURE_CHANGE))

    def test_general_admin_allowed_structural_save(self):
        from projects.label_config_utils import assert_label_config_code_edit_allowed

        user = _UserStub('general_admin')
        assert_label_config_code_edit_allowed(user, SAMPLE_CONFIG, SAMPLE_STRUCTURE_CHANGE)

    def test_annotator_blocked_on_structural_save(self):
        from projects.label_config_utils import assert_label_config_code_edit_allowed

        user = _UserStub('annotator')
        with self.assertRaises(PermissionError):
            assert_label_config_code_edit_allowed(user, SAMPLE_CONFIG, SAMPLE_STRUCTURE_CHANGE)
