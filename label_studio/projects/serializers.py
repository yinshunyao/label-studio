"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import bleach
from constants import SAFE_HTML_ATTRIBUTES, SAFE_HTML_TAGS
from django.db.models import Q
from fsm.serializer_fields import FSMStateField
from label_studio_sdk.label_interface import LabelInterface
from label_studio_sdk.label_interface.control_tags import (
    BrushLabelsTag,
    BrushTag,
    ChoicesTag,
    DateTimeTag,
    EllipseLabelsTag,
    EllipseTag,
    HyperTextLabelsTag,
    KeyPointLabelsTag,
    KeyPointTag,
    LabelsTag,
    NumberTag,
    ParagraphLabelsTag,
    PolygonLabelsTag,
    PolygonTag,
    RatingTag,
    RectangleLabelsTag,
    RectangleTag,
    TaxonomyTag,
    TextAreaTag,
    TimeSeriesLabelsTag,
    VideoRectangleTag,
)
from projects.models import Project, ProjectImport, ProjectOnboarding, ProjectReimport, ProjectSummary
from rest_flex_fields import FlexFieldsModelSerializer
from rest_framework import serializers
from rest_framework.serializers import SerializerMethodField
from tasks.models import Task
from users.serializers import UserSimpleSerializer


class CreatedByFromContext:
    requires_context = True

    def __call__(self, serializer_field):
        return serializer_field.context.get('created_by')


class ProjectSerializer(FlexFieldsModelSerializer):
    """Serializer get numbers from project queryset annotation,
    make sure, that you use correct one(Project.objects.with_counts())
    """

    task_number = serializers.IntegerField(default=None, read_only=True, help_text='Total task number in project')
    total_annotations_number = serializers.IntegerField(
        default=None,
        read_only=True,
        help_text='Total annotations number in project including '
        'skipped_annotations_number and ground_truth_number.',
    )
    total_predictions_number = serializers.IntegerField(
        default=None,
        read_only=True,
        help_text='Total predictions number in project including '
        'skipped_annotations_number, ground_truth_number, and '
        'useful_annotation_number.',
    )
    useful_annotation_number = serializers.IntegerField(
        default=None,
        read_only=True,
        help_text='Useful annotation number in project not including '
        'skipped_annotations_number and ground_truth_number. '
        'Total annotations = annotation_number + '
        'skipped_annotations_number + ground_truth_number',
    )
    ground_truth_number = serializers.IntegerField(
        default=None, read_only=True, help_text='Honeypot annotation number in project'
    )
    skipped_annotations_number = serializers.IntegerField(
        default=None, read_only=True, help_text='Skipped by collaborators annotation number in project'
    )
    num_tasks_with_annotations = serializers.IntegerField(
        default=None, read_only=True, help_text='Tasks with annotations count'
    )

    created_by = UserSimpleSerializer(default=CreatedByFromContext(), help_text='Project owner')

    parsed_label_config = serializers.JSONField(
        default=None, read_only=True, help_text='JSON-formatted labeling configuration'
    )
    start_training_on_annotation_update = SerializerMethodField(
        default=None, read_only=False, help_text='Start model training after any annotations are submitted or updated'
    )
    config_has_control_tags = SerializerMethodField(
        default=None, read_only=True, help_text='Flag to detect is project ready for labeling'
    )
    config_suitable_for_bulk_annotation = serializers.SerializerMethodField(
        default=None, read_only=True, help_text='Flag to detect is project ready for bulk annotation'
    )
    finished_task_number = serializers.IntegerField(default=None, read_only=True, help_text='Finished tasks')

    queue_total = serializers.SerializerMethodField()
    queue_done = serializers.SerializerMethodField()
    state = FSMStateField(read_only=True)  # FSM state - automatically uses annotation if present

    @property
    def user_id(self):
        try:
            return self.context['request'].user.id
        except KeyError:
            return next(iter(self.context['user_cache']))

    @staticmethod
    def get_config_has_control_tags(project) -> bool:
        from projects.label_config_utils import project_config_ready_for_labeling

        return project_config_ready_for_labeling(project)

    @staticmethod
    def get_config_suitable_for_bulk_annotation(project) -> bool:
        if project.label_config is None:
            return False
        li = LabelInterface(project.label_config)

        # List of tags that should not be present
        disallowed_tags = [
            LabelsTag,
            BrushTag,
            BrushLabelsTag,
            EllipseTag,
            EllipseLabelsTag,
            KeyPointTag,
            KeyPointLabelsTag,
            PolygonTag,
            PolygonLabelsTag,
            RectangleTag,
            RectangleLabelsTag,
            HyperTextLabelsTag,
            ParagraphLabelsTag,
            TimeSeriesLabelsTag,
            VideoRectangleTag,
        ]

        # Return False if any disallowed tag is present
        for tag_class in disallowed_tags:
            if li.find_tags_by_class(tag_class):
                return False

        # Check perRegion/perItem for expanded list of tags, plus value="no" for Choices/Taxonomy
        allowed_tags_for_checks = [ChoicesTag, TaxonomyTag, DateTimeTag, NumberTag, RatingTag, TextAreaTag]
        for tag_class in allowed_tags_for_checks:
            tags = li.find_tags_by_class(tag_class)
            for tag in tags:
                per_region = tag.attr.get('perRegion', 'false').lower() == 'true'
                per_item = tag.attr.get('perItem', 'false').lower() == 'true'
                if per_region or per_item:
                    return False
                # For ChoicesTag and TaxonomyTag, the value attribute must not be set at all
                if tag_class in [ChoicesTag, TaxonomyTag]:
                    if 'value' in tag.attr:
                        return False

        # For TaxonomyTag, check labeling and apiUrl
        taxonomy_tags = li.find_tags_by_class(TaxonomyTag)
        for tag in taxonomy_tags:
            labeling = tag.attr.get('labeling', 'false').lower() == 'true'
            if labeling:
                return False
            api_url = tag.attr.get('apiUrl', None)
            if api_url is not None:
                return False

        # If all checks pass, return True
        return True

    @staticmethod
    def get_parsed_label_config(project):
        return project.get_parsed_config()

    def get_start_training_on_annotation_update(self, instance) -> bool:
        # FIXME: remake this logic with start_training_on_annotation_update
        return True if instance.min_annotations_to_start_training else False

    def to_internal_value(self, data):
        # FIXME: remake this logic with start_training_on_annotation_update
        initial_data = data
        data = super().to_internal_value(data)

        if 'start_training_on_annotation_update' in initial_data:
            data['min_annotations_to_start_training'] = int(initial_data['start_training_on_annotation_update'])

        if 'expert_instruction' in initial_data:
            data['expert_instruction'] = bleach.clean(
                initial_data['expert_instruction'], tags=SAFE_HTML_TAGS, attributes=SAFE_HTML_ATTRIBUTES
            )

        return data

    def validate_color(self, value):
        # color : "#FF4C25"
        if value.startswith('#') and len(value) == 7:
            try:
                int(value[1:], 16)
                return value
            except ValueError:
                pass
        raise serializers.ValidationError('Color must be in "#RRGGBB" format')

    class Meta:
        model = Project
        extra_kwargs = {
            'memberships': {'required': False},
            'title': {'required': False},
            'created_by': {'required': False},
        }
        fields = [
            'id',
            'title',
            'description',
            'label_config',
            'expert_instruction',
            'show_instruction',
            'show_skip_button',
            'enable_empty_annotation',
            'show_annotation_history',
            'organization',
            'color',
            'maximum_annotations',
            'is_published',
            'model_version',
            'is_draft',
            'created_by',
            'created_at',
            'min_annotations_to_start_training',
            'start_training_on_annotation_update',
            'show_collab_predictions',
            'num_tasks_with_annotations',
            'task_number',
            'useful_annotation_number',
            'ground_truth_number',
            'skipped_annotations_number',
            'total_annotations_number',
            'total_predictions_number',
            'sampling',
            'show_ground_truth_first',
            'show_overlap_first',
            'overlap_cohort_percentage',
            'task_data_login',
            'task_data_password',
            'control_weights',
            'parsed_label_config',
            'evaluate_predictions_automatically',
            'config_has_control_tags',
            'skip_queue',
            'reveal_preannotations_interactively',
            'pinned_at',
            'finished_task_number',
            'queue_total',
            'queue_done',
            'config_suitable_for_bulk_annotation',
            'state',
        ]

    def validate_label_config(self, value):
        if self.instance is None:
            # No project created yet
            Project.validate_label_config(value)
        else:
            # Existing project is updated
            self.instance.validate_config(value)
        return value

    def validate_model_version(self, value):
        """Custom model_version validation"""
        p = self.instance

        # Only run the validation if model_version is about to change
        # and it contains a string
        if p is not None and p.model_version != value and value != '':
            # that model_version should either match live ml backend
            # or match version in predictions

            if p.ml_backends.filter(title=value).union(p.predictions.filter(project=p, model_version=value)).exists():
                return value
            else:
                raise serializers.ValidationError(
                    "Model version doesn't exist either as live model or as static predictions."
                )

        return value

    def update(self, instance, validated_data):
        if validated_data.get('show_collab_predictions') is False:
            instance.model_version = ''

        return super().update(instance, validated_data)

    def get_queue_total(self, project) -> int:
        remain = project.tasks.filter(
            Q(is_labeled=False) & ~Q(annotations__completed_by_id=self.user_id)
            | Q(annotations__completed_by_id=self.user_id)
        ).distinct()
        return remain.count()

    def get_queue_done(self, project) -> int:
        tasks_filter = {
            'project': project,
            'annotations__completed_by_id': self.user_id,
        }

        if project.skip_queue == project.SkipQueue.REQUEUE_FOR_ME:
            tasks_filter['annotations__was_cancelled'] = False

        already_done_tasks = Task.objects.filter(**tasks_filter)
        result = already_done_tasks.distinct().count()

        return result


class ProjectCountsSerializer(ProjectSerializer):
    class Meta:
        model = Project
        fields = [
            'id',
            'task_number',
            'finished_task_number',
            'total_predictions_number',
            'total_annotations_number',
            'num_tasks_with_annotations',
            'useful_annotation_number',
            'ground_truth_number',
            'skipped_annotations_number',
        ]


class ProjectOnboardingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectOnboarding
        fields = '__all__'


class ProjectLabelConfigSerializer(serializers.Serializer):
    label_config = serializers.CharField(help_text=Project.label_config.field.help_text)

    def validate_label_config(self, config):
        Project.validate_label_config(config)
        return config


class ProjectSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectSummary
        fields = '__all__'


class ProjectImportSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectImport
        fields = [
            'id',
            'project',
            'preannotated_from_fields',
            'commit_to_project',
            'return_task_ids',
            'status',
            'url',
            'error',
            'created_at',
            'updated_at',
            'finished_at',
            'task_count',
            'annotation_count',
            'prediction_count',
            'duration',
            'file_upload_ids',
            'could_be_tasks_list',
            'found_formats',
            'data_columns',
            'tasks',
            'task_ids',
        ]


class ProjectReimportSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectReimport
        fields = [
            'id',
            'project',
            'status',
            'error',
            'task_count',
            'annotation_count',
            'prediction_count',
            'duration',
            'file_upload_ids',
            'files_as_tasks_list',
            'found_formats',
            'data_columns',
        ]


class ProjectModelVersionExtendedSerializer(serializers.Serializer):
    model_version = serializers.CharField()
    count = serializers.IntegerField()
    latest = serializers.DateTimeField()


class ProjectModelVersionParamsSerializer(serializers.Serializer):
    extended = serializers.BooleanField(required=False, default=False)
    include_live_models = serializers.BooleanField(required=False, default=False)
    limit = serializers.IntegerField(required=False, default=None)


class GetFieldsSerializer(serializers.Serializer):
    include = serializers.CharField(
        required=False,
        help_text=(
            'Comma-separated list of count fields to include in the response to optimize performance. '
            'Available fields: task_number, finished_task_number, total_predictions_number, '
            'total_annotations_number, num_tasks_with_annotations, useful_annotation_number, '
            'ground_truth_number, skipped_annotations_number. If not specified, all count fields are included.'
        ),
    )
    filter = serializers.CharField(
        required=False,
        default='all',
        help_text=(
            "Filter projects by pinned status. Use 'pinned_only' to return only pinned projects, "
            "'exclude_pinned' to return only non-pinned projects, or 'all' to return all projects."
        ),
    )
    search = serializers.CharField(
        required=False, default=None, help_text='Search term for project title and description'
    )

    def validate_include(self, value):
        if value is not None:
            value = value.split(',')
        return value

    def validate_filter(self, value):
        if value in ['all', 'pinned_only', 'exclude_pinned']:
            return value


class NullableIntegerField(serializers.IntegerField):
    """可空的整数字段，将空字符串转换为None"""
    def to_internal_value(self, data):
        if data == '' or data is None:
            return None
        return super().to_internal_value(data)


class TaskConfigSerializer(serializers.Serializer):
    """任务配置序列化器"""
    
    # 步骤1: 基本信息
    task_name = serializers.CharField(required=True, max_length=500, help_text='任务名称')
    task_number_code = serializers.CharField(required=False, max_length=100, allow_blank=True, help_text='任务编号')
    task_description = serializers.CharField(required=False, allow_blank=True, help_text='任务描述')
    planned_start_time = serializers.DateTimeField(required=False, allow_null=True, help_text='计划启动时间')
    planned_end_time = serializers.DateTimeField(required=False, allow_null=True, help_text='计划完成时间')
    task_managers = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        allow_empty=True,
        help_text='任务负责人ID列表（标注员）'
    )
    
    # 步骤2: 数据集选择
    dataset_id = NullableIntegerField(required=False, allow_null=True, help_text='数据集ID')
    # 兼容旧字段
    data_source_id = NullableIntegerField(required=False, allow_null=True, help_text='数据源ID（已废弃，请使用dataset_id）', write_only=True)
    task_members = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True,
        help_text='任务成员列表，格式：[{"user_id": 1, "username": "user1", "first_name": "名", "last_name": "姓", "role": "标注员"}]'
    )
    task_sort_method = serializers.ChoiceField(
        choices=['id_asc', 'random', 'prediction_score'],
        required=False,
        default='id_asc',
        help_text='任务排序方法：id_asc=按任务ID升序，random=随机，prediction_score=按预测得分（最低优先）'
    )
    file_conversion_tool = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        help_text='文本文件数据源任务级 PDF 转换工具，空表示不转换',
    )
    file_conversion_output_formats = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        allow_empty=True,
        help_text='文件转换输出格式列表，如 markdown、json',
    )
    # 步骤2 第3部分: 标注重叠配置
    annotator_count_per_task = serializers.IntegerField(
        required=False,
        default=1,
        min_value=1,
        max_value=3,
        help_text='单个任务分配标注员数量（1-3）'
    )
    calculate_consistency = serializers.BooleanField(
        required=False,
        default=False,
        help_text='是否计算标注一致性'
    )
    consistency_threshold = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=0,
        max_value=100,
        help_text='一致性阈值（0-100）'
    )

    # 步骤3: 模板选择
    template_category = serializers.CharField(required=False, allow_blank=True, allow_null=True, help_text='模板分类')
    template_id = serializers.CharField(required=False, allow_blank=True, allow_null=True, help_text='模板ID')
    template_name = serializers.CharField(required=False, allow_blank=True, allow_null=True, help_text='模板名称')
    
    # 步骤4: 标注配置
    preannotation_enabled = serializers.BooleanField(required=False, default=False, help_text='是否开启预标注')
    preannotation_model = serializers.CharField(
        required=False, allow_blank=True, allow_null=True,
        help_text='预标注模型名称（如 qwen-vl-max、qwen-plus 等阿里千问模型）'
    )
    preannotation_llm_enabled = serializers.BooleanField(
        required=False,
        default=True,
        help_text='是否启用大模型预标注'
    )
    preannotation_small_model_enabled = serializers.BooleanField(
        required=False,
        default=False,
        help_text='是否启用小模型预标注'
    )
    preannotation_small_model_service_id = NullableIntegerField(
        required=False,
        allow_null=True,
        help_text='小模型服务ID'
    )
    preannotation_small_model_api_url = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        help_text='小模型API地址'
    )
    preannotation_small_model_timeout_sec = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=1800,
        help_text='小模型推理超时（秒），默认60'
    )
    confidence_threshold_enabled = serializers.BooleanField(
        required=False,
        default=False,
        help_text='是否启用置信度阈值过滤',
    )
    confidence_threshold = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=0,
        max_value=100,
        help_text='置信度阈值（0-100）'
    )
    label_system_id = NullableIntegerField(required=False, allow_null=True, help_text='标签体系ID')
    labels = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True,
        help_text='标签列表，格式：[{"value": "标签名", "background": "#颜色代码", ...}]'
    )
    label_config = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        help_text='标注配置 XML；若未传则从 template_id + labels 生成'
    )

    # Step3: 已有标注导入（启动时导入外部标注结果）
    import_enabled = serializers.BooleanField(required=False, default=False, help_text='是否开启已有标注导入')
    import_source = serializers.ChoiceField(
        choices=['auto_scan', 'zip_upload'],
        required=False,
        allow_null=True,
        help_text='标注文件来源：auto_scan=同目录自动扫描，zip_upload=上传压缩包',
    )
    import_format = serializers.ChoiceField(
        choices=['native_json', 'coco', 'yolo', 'voc'],
        required=False,
        allow_null=True,
        help_text='导入格式：native_json/COCO/YOLO/VOC',
    )
    import_file_upload_id = NullableIntegerField(
        required=False,
        allow_null=True,
        help_text='导入标注文件 FileUpload.id（通过上传接口获取）',
    )
    import_zip_path = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        help_text='导入标注 zip 在服务器 data 目录的路径（zip_upload 模式）',
    )
    import_file_name = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        help_text='已上传的标注压缩包原始文件名（仅用于界面回显）',
    )

    # 步骤4: 质量配置 - 质检规则
    quality_check_items = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True,
        help_text='质检项配置列表'
    )
    # 1. 基础质量规则
    min_quality_score = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=0,
        max_value=100,
        help_text='最低质量分数（0-100），用于判断质量分数是否达标；质量分数=首次通过(9)/分母，分母见 tasks.quality_stats（含结论 2/3/8/9 非质检中，或初次驳回 quality_result=1 且整改中/复检中等）。低于此分数的任务将被标记为不合格，默认 95'
    )
    manual_check_percentage = serializers.IntegerField(
        required=False,
        allow_null=True,
        default=100,
        min_value=0,
        max_value=100,
        help_text='抽样检查比例（0-100），不可为 null，默认 100 表示 100%'
    )
    quality_checkers = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        allow_empty=True,
        help_text='抽检人员ID列表'
    )
    # 专家质检：每个专家及其关注的标签 [{ expert_id: int, expert_name?: str, tag_list: [str] }]
    expert_quality_config = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True,
        help_text='专家质检配置：专家ID、专家名称（展示用）、该专家关注的标签列表'
    )
    # 整个任务的质检标签列表（所有专家标签去重），由后端根据 expert_quality_config 计算存储
    quality_tag_list = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        allow_empty=True,
        help_text='任务级质检标签列表（去重）'
    )
    # 2. 标注员基准评估
    enable_benchmark_assessment = serializers.BooleanField(
        required=False,
        default=False,
        help_text='是否启用基准评估'
    )
    benchmark_threshold = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=0,
        max_value=100,
        help_text='基准达标阈值（0-100）'
    )
    benchmark_fail_action = serializers.ChoiceField(
        choices=['suspend', 'reduce_task'],
        required=False,
        allow_blank=True,
        allow_null=True,
        help_text='不达标处理：suspend=暂停标注权限，reduce_task=减少任务分配量'
    )
    # 3. 质检拒绝/整改策略（合并原低质量任务处理）
    low_quality_action = serializers.ChoiceField(
        choices=['reassign', 'return', 'manual_review'],
        required=False,
        allow_blank=True,
        allow_null=True,
        default='return',
        help_text='低质量任务处理：reassign=自动分配额外标注员重新标注，return=打回原标注员整改（默认），manual_review=标记为整改中（暂时隐藏）'
    )
    return_correction_count = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=10,
        help_text='打回整改次数（当 low_quality_action=return 时使用）'
    )
    # X. 质量权重配置（暂时隐藏）
    quality_weights = serializers.DictField(
        required=False,
        help_text='质量权重配置：{标签值: 权重(0-100)}，暂时隐藏'
    )
    # 3. 标注员任务量限制
    limit_annotator_workload = serializers.BooleanField(
        required=False,
        default=False,
        help_text='是否限制单个标注员的任务量'
    )
    max_daily_tasks = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        help_text='每日最多任务数'
    )
    auto_suspend_on_limit = serializers.BooleanField(
        required=False,
        default=False,
        help_text='达限后自动暂停分配新任务'
    )
    
    # 步骤4: 质量配置 - 1. 基础质量规则（含质检模式/人数）
    review_mode = serializers.ChoiceField(
        choices=['sequential', 'parallel'],
        required=False,
        allow_blank=True,
        default='parallel',
        help_text='质检模式：parallel=并行质检（默认），sequential=顺序质检'
    )
    min_reviewers = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        help_text='最少质检人数'
    )
    require_manager_approval = serializers.BooleanField(
        required=False,
        default=True,
        help_text='需要项目负责人最终批准（暂时隐藏）'
    )
    auto_assign_reviewers = serializers.BooleanField(
        required=False,
        default=True,
        help_text='自动分配质检员（暂时隐藏）'
    )
    # X. 质检完成条件（暂时隐藏）
    review_completion_condition = serializers.ChoiceField(
        choices=['at_least_one', 'all_pass', 'sampling'],
        required=False,
        allow_blank=True,
        help_text='质检完成条件：at_least_one=满足最少质检人数且至少1个标注通过即完成，all_pass=所有标注均通过质检才完成，sampling=按比例抽检'
    )
    sampling_review_percentage = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=100,
        help_text='抽检质检比例（1-100）'
    )
    # “质检不通过后处理”选项暂时隐藏（当前固定默认策略）
    reject_action = serializers.ChoiceField(
        choices=['return_to_annotator', 'remove_from_queue'],
        required=False,
        allow_blank=True,
        default='return_to_annotator',
        help_text='质检不通过后处理（暂时隐藏，固定默认 return_to_annotator）'
    )
    correction_limit = serializers.ChoiceField(
        choices=['1', '2', 'unlimited'],
        required=False,
        allow_blank=True,
        help_text='整改次数限制（暂时隐藏，固定默认 2）'
    )
    require_reject_reason = serializers.BooleanField(
        required=False,
        default=True,
        help_text='拒绝时必须填写整改原因'
    )
    # 5. 质检任务排序
    review_sort_mode = serializers.ChoiceField(
        choices=['id_asc', 'random'],
        required=False,
        allow_blank=True,
        help_text='质检任务排序：id_asc=按任务ID升序，random=随机排序'
    )
    # 6. 质检辅助参考
    show_consistency_diff = serializers.BooleanField(
        required=False,
        default=False,
        help_text='显示多标注员的一致性差异（当任务有多标注员时有效）'
    )
    show_standard_ref = serializers.BooleanField(
        required=False,
        default=True,
        help_text='显示数据标准参考示例'
    )
    
    def validate(self, data):
        """验证数据"""
        # 如果不是草稿模式，进行完整验证
        is_draft = self.context.get('save_as_draft', False)
        
        if not is_draft:
            # 非草稿模式下的必填字段验证
            required_fields = {
                'dataset_id': '数据集',
                'template_id': '模板',
            }
            
            # 兼容旧字段data_source_id
            if 'dataset_id' not in data or data.get('dataset_id') is None:
                if 'data_source_id' in data and data.get('data_source_id') is not None:
                    data['dataset_id'] = data['data_source_id']
            
            for field, field_name in required_fields.items():
                if field == 'annotators':
                    if not data.get(field) or len(data.get(field, [])) == 0:
                        raise serializers.ValidationError({field: f'请选择{field_name}'})
                elif field in ['dataset_id']:
                    if data.get(field) is None:
                        raise serializers.ValidationError({field: f'请填写{field_name}'})
                else:
                    if not data.get(field):
                        raise serializers.ValidationError({field: f'请选择{field_name}'})
        
        # 如果开启预标注，至少启用一种模型来源
        if data.get('preannotation_enabled'):
            llm_enabled = data.get('preannotation_llm_enabled', True)
            small_enabled = data.get('preannotation_small_model_enabled', False)

            if not llm_enabled and not small_enabled:
                raise serializers.ValidationError({'preannotation_enabled': '开启预标注时至少启用大模型或小模型'})

            if llm_enabled and not data.get('preannotation_model'):
                raise serializers.ValidationError({'preannotation_model': '启用大模型时必须选择预标注模型'})

            if small_enabled:
                has_api = bool((data.get('preannotation_small_model_api_url') or '').strip())
                has_service = data.get('preannotation_small_model_service_id') not in (None, '')
                if not has_api and not has_service:
                    raise serializers.ValidationError(
                        {'preannotation_small_model_service_id': '启用小模型时必须选择模型服务或填写 API 地址'}
                    )

            if data.get('confidence_threshold') is None:
                from projects.preannotation_confidence import task_config_requires_confidence_threshold

                if task_config_requires_confidence_threshold(data):
                    raise serializers.ValidationError({'confidence_threshold': '开启预标注时必须配置置信度阈值（0-100）'})
        
        # 如果选择按比例抽检质检，必须提供抽检比例
        if data.get('review_completion_condition') == 'sampling':
            if data.get('sampling_review_percentage') is None:
                raise serializers.ValidationError({'sampling_review_percentage': '按比例抽检质检时必须设置抽检比例'})

        tool = str(data.get('file_conversion_tool') or '').strip()
        if tool:
            from data_sources.pdf_conversion import SUPPORTED_CONVERSION_TOOLS, SUPPORTED_OUTPUT_FORMATS

            if tool not in SUPPORTED_CONVERSION_TOOLS:
                raise serializers.ValidationError({'file_conversion_tool': f'不支持的转换工具: {tool}'})
            raw_formats = data.get('file_conversion_output_formats')
            if isinstance(raw_formats, str):
                formats = [f.strip() for f in raw_formats.split(',') if f.strip()]
            elif isinstance(raw_formats, (list, tuple)):
                formats = [str(f).strip() for f in raw_formats if str(f).strip()]
            else:
                formats = []
            if not formats:
                raise serializers.ValidationError(
                    {'file_conversion_output_formats': '启用文件转换时请至少选择一种输出格式'}
                )
            invalid = [f for f in formats if f not in SUPPORTED_OUTPUT_FORMATS]
            if invalid:
                raise serializers.ValidationError(
                    {'file_conversion_output_formats': f'不支持的输出格式: {", ".join(invalid)}'}
                )
            data['file_conversion_output_formats'] = formats
        
        return data
