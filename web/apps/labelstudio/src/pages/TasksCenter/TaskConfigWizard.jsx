import React, { useState, useEffect, useRef, useMemo } from "react";
import { Button, Select, useToast, ToastType } from "@humansignal/ui";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { canEditLabelConfigCode, canUseLabelConfigSmartGenerate } from "../../utils/rolePermissions";
import { cn } from "../../utils/bem";
import "../../components/Form/Elements/Input/Input.scss";
import "./TaskConfigWizard.scss";
import { TemplateSelectModal } from "../../components/TemplateSelectModal/TemplateSelectModal";
import { ConfigPage } from "../../pages/CreateProject/Config/Config";
import ReactMarkdown from "react-markdown";
import { TaskInlineModelServiceWizard } from "./TaskInlineModelServiceWizard";
import { ModelServiceLogModal } from "../ModelServices/ModelServiceLogModal";
import {
  formatServiceOptionLabel,
  MODEL_STARTUP_PHASE_LABELS,
  SERVICE_STATUS_LABELS,
  taskConfigAppliesConfidenceThreshold,
} from "../ModelServices/modelServiceFormShared";

const STEPS = [
  { id: 1, title: "基本信息", description: "完成任务基础信息录入，明确任务定位（*为必填项）" },
  { id: 2, title: "数据源和成员管理", description: "选择任务所需的数据源并管理任务成员(*为必填项)" },
  { id: 3, title: "标注配置", description: "选择模板并配置标注操作规则与AI预标注辅助功能，提升标注效率（*为必填项）" },
  { id: 4, title: "质量配置", description: "配置质检规则与审核流程，确保标注成果质量合规（*为必填项）" },
];

const FILE_CONVERSION_TOOL_OPTIONS = [
  { value: "", label: "不转换" },
  { value: "opendataloader_pdf", label: "opendataloader_pdf" },
];

const FILE_CONVERSION_OUTPUT_FORMAT_OPTIONS = [
  { value: "markdown", label: "markdown" },
  { value: "json", label: "json" },
];

// 千问大模型兜底列表（DashScope 在线拉取失败时使用）
const FALLBACK_QWEN_MODEL_OPTIONS = [
  { value: "qwen-vl-max", label: "qwen-vl-max", group: "视觉理解模型" },
  { value: "qwen-vl-plus", label: "qwen-vl-plus", group: "视觉理解模型" },
  { value: "qwen3-vl-plus", label: "qwen3-vl-plus", group: "视觉理解模型" },
  { value: "qwen-max", label: "qwen-max", group: "文本生成模型" },
  { value: "qwen-plus", label: "qwen-plus", group: "文本生成模型" },
  { value: "qwen-turbo", label: "qwen-turbo", group: "文本生成模型" },
  { value: "qwen-long", label: "qwen-long", group: "文本生成模型" },
  { value: "qwen-flash", label: "qwen-flash", group: "文本生成模型" },
];
const SMALL_MODEL_MANUAL_VALUE = "__manual_input__";
const SMALL_MODEL_CREATE_NEW_VALUE = "__create_new_service__";
const LOCAL_SMART_PROMPT_TEMPLATE_FALLBACK = `你将基于以下信息生成 XML 标注界面配置代码。

【模板类型】
{template_category}

【模板名称】
{template_name}

【模板用途描述】
{template_description}

【当前标注配置代码】
{label_config}

【当前标签列表】
{labels}

【媒体类型】
{media_type}

【接口数据结构】
{interface_schema}

【数据样例】
{sample_items}

严格要求：
1) 只输出 XML 代码，不输出解释、markdown、注释。
2) 输出必须以 <View> 开始并可被 XML 解析。
3) 保持标签语义与当前标签列表一致，不新增无关标签。
4) 生成代码必须符合本系统标注界面 XML 配置规范。
5）一定关注"接口数据结构"中的变量名称，需要适配，不然会获取不到数据
6) 在生成 <Paragraphs> 组件时，必须根据提供的【数据样例】中的实际字段名来设置 nameKey 和 textKey 属性。分析 value 对应的数据结构，确定对话中发言者和文本内容对应的正确键名，禁止使用样例中不存在的字段名。
7) 仅当【当前标注配置代码】已包含 <Paragraphs> 或【模板用途描述/数据样例】明确是对话段落标注时，才允许生成 <Paragraphs>；否则禁止新增 <Paragraphs>，应沿用或选择更匹配的对象标签。
8）html的Table支持行数据自动从Header关键字获取`;

const renderSmartPromptTemplate = (template, values) => {
  const content = String(template || "");
  return content.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    if (!Object.prototype.hasOwnProperty.call(values || {}, key)) return match;
    return values[key];
  });
};

const isPreAnnotateSystemUser = (user) => {
  if (!user) return false;
  const roleName = user.role_name || user.role?.name || "";
  const roleCode = user.role_code || user.role?.code || "";
  const firstName = user.first_name || "";
  const username = user.username || "";
  const email = (user.email || "").toLowerCase();

  return (
    roleName === "预标注员" ||
    roleCode === "pre_annotator" ||
    firstName === "预标注员" ||
    username === "预标注员" ||
    (email.startsWith("pre_annotate") && email.endsWith("@system.local"))
  );
};

const filterTaskMemberCandidateUsers = (users) => {
  if (!Array.isArray(users)) return [];
  return users.filter((user) => !isPreAnnotateSystemUser(user));
};

export const TaskConfigWizard = ({ open, onClose, taskId = null, onSuccess, readOnly: externalReadOnly = false }) => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const [wizardTaskId, setWizardTaskId] = useState(taskId);
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [annotators, setAnnotators] = useState([]);
  const [qualityCheckers, setQualityCheckers] = useState([]);
  const [datasets, setDatasets] = useState([]);
  const [dataSources, setDataSources] = useState([]); // 数据源列表（步骤2 弹窗用）
  const [selectedDataSource, setSelectedDataSource] = useState(null); // 选中的数据源（步骤2 展示 + 步骤3 分类）
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState("Computer Vision");
  const [internalReadOnly, setInternalReadOnly] = useState(false);

  // 合并外部传入的 readOnly 和内部判断的 readOnly
  const readOnly = externalReadOnly || internalReadOnly;

  // 表单数据
  const [formData, setFormData] = useState({
    // 步骤1: 基本信息
    task_name: "",
    task_number_code: "",
    task_description: "",
    planned_start_time: null,
    planned_end_time: null,
    task_managers: [],

    // 步骤2: 数据源和成员管理（本步骤改为直接选择数据源）
    data_source_id: null,
    dataset_id: null, // 兼容后端，与 data_source_id 同值
    file_conversion_tool: "",
    file_conversion_output_formats: ["markdown"],
    task_members: [], // [{user_id, role, username, first_name, last_name}]

    // 步骤3: 标注配置（包含模板选择和标注配置）
    template_category: "Computer Vision",
    template_id: "",
    template_name: "",
    label_config: "", // 模板配置XML
    preannotation_enabled: false,
    preannotation_model: null, // 预标注模型名称（如 qwen-vl-max）
    preannotation_llm_enabled: true,
    preannotation_small_model_enabled: false,
    preannotation_small_model_service_id: null,
    preannotation_small_model_api_url: "",
    preannotation_small_model_service_shared: false,
    confidence_threshold_enabled: false,
    confidence_threshold: null,
    label_system_id: null,
    labels: [], // 标签列表 [{value, background, ...}]

    // Step3: 已有标注导入
    import_enabled: false,
    import_source: "auto_scan", // auto_scan | zip_upload
    import_format: null, // native_json | coco | yolo | voc
    import_file_upload_id: null,
    import_zip_path: "",
    import_file_name: "",

    // 步骤4 第2部分: 标注重叠与一致性配置（从步骤2迁移到步骤4）
    annotator_count_per_task: 1,
    calculate_consistency: false,
    consistency_threshold: 70,
    // 步骤2 第4部分: 任务排序方法
    task_sort_method: "id_asc", // 'id_asc' | 'random' | 'prediction_score'
    // 步骤4: 质量配置
    // 1. 基础质量规则（含质检模式/人数）
    min_quality_score: 95,
    manual_check_percentage: 100,
    expert_quality_config: [], // [{ expert_id, expert_name?, tag_list: [label value] }]
    review_mode: "parallel", // 'sequential' | 'parallel' (质检模式，默认并行质检)
    min_reviewers: 1,
    require_manager_approval: true,
    auto_assign_reviewers: true,
    // X. 标注员基准评估（暂时隐藏）
    enable_benchmark_assessment: false,
    benchmark_threshold: null,
    benchmark_fail_action: null, // 'suspend' or 'reduce_task'
    // X. 质量权重配置（暂时隐藏）
    quality_weights: {}, // { label_value: weight }
    // 3. 质检拒绝/整改策略（合并原低质量任务处理 + 质检拒绝/整改策略）
    low_quality_action: "return", // 'reassign' or 'return'（默认打回原标注员整改）
    return_correction_count: 2,
    // 4. 标注员任务量限制
    limit_annotator_workload: false,
    max_daily_tasks: 1000,
    auto_suspend_on_limit: true,  // 隐藏该选项，默认生效
    // X. 质检完成条件（暂时隐藏）
    review_completion_condition: "at_least_one", // 'at_least_one' | 'all_pass' | 'sampling'
    sampling_review_percentage: 20,
    // 合并配置后固定值（不再展示“质检不通过后处理”）
    reject_action: "return_to_annotator", // 'return_to_annotator' | 'remove_from_queue'（默认打回）
    correction_limit: "2", // '1' | '2' | 'unlimited'
    require_reject_reason: true,
    // 5. 质检任务排序
    review_sort_mode: "random", // 'id_asc' | 'random'
    // 6. 质检辅助参考
    show_consistency_diff: false,
    show_standard_ref: true,
  });

  const IMPORT_FORMAT_OPTIONS = useMemo(
    () => [
      { value: "native_json", label: "JSON/JSONL（原生格式）" },
      { value: "coco", label: "COCO" },
      { value: "yolo", label: "YOLO txt" },
      { value: "voc", label: "Pascal VOC" },
    ],
    [],
  );

  const uploadAnnotationImportFile = async (file) => {
    if (!file) return;
    if (!wizardTaskId) {
      toast?.show({ message: "请先保存草稿后再上传标注文件", type: ToastType.warning });
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    const res = await api.callApi("tasks-center-annotation-import-upload", {
      params: { pk: wizardTaskId },
      body: fd,
    });
    const payload = res?.response ?? res ?? {};
    setFormData((prev) => ({
      ...prev,
      import_zip_path: payload.import_zip_path ?? prev.import_zip_path,
      import_file_upload_id: payload.file_upload_id ?? prev.import_file_upload_id,
      import_file_name: payload.file_name ?? file.name ?? prev.import_file_name,
    }));
    toast?.show({ message: "标注文件上传成功", type: ToastType.success });
  };

  useEffect(() => {
    setWizardTaskId(taskId);
  }, [taskId]);

  // 加载数据（仅编辑已有任务时拉取配置；向导内静默建草稿不触发 reload，避免覆盖未保存表单）
  useEffect(() => {
    if (open) {
      loadAnnotators();
      loadQualityCheckers();
      loadDatasets();
      loadTemplates();
      if (taskId) {
        loadTaskConfig();
      }
    }
  }, [open, taskId]);

  // 当步骤2 已选数据源时，加载选中的数据源详情（用于展示与步骤3 分类）
  useEffect(() => {
    if (!open || !api) return;
    const id = formData.data_source_id || formData.dataset_id;
    if (!id) {
      setSelectedDataSource(null);
      return;
    }
    let cancelled = false;
    api
      .callApi("dataSource", { params: { id }, suppressError: true })
      .then((res) => {
        if (cancelled) return;
        const data = res?.response ?? res ?? null;
        setSelectedDataSource(data && data.id ? data : null);
      })
      .catch(() => {
        if (!cancelled) setSelectedDataSource(null);
      });
    return () => { cancelled = true; };
  }, [open, api, formData.data_source_id, formData.dataset_id]);

  const loadAnnotators = async () => {
    try {
      const response = await api.callApi("tasks-center-annotators", {
        suppressError: false,
      });
      // callApi返回的是包装后的响应，数据可能在response.response或直接是response
      const data = response?.response || response || [];
      setAnnotators(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load annotators:", error);
      setAnnotators([]);
    }
  };

  const loadQualityCheckers = async () => {
    try {
      // 检查API方法是否存在
      if (api.isValidMethod && !api.isValidMethod("tasks-center-quality-checkers")) {
        console.warn("API method 'tasks-center-quality-checkers' not found, trying direct fetch");
        // 如果API方法不存在，尝试直接fetch
        const response = await fetch(`${window.APP_SETTINGS?.hostname || ""}/api/tasks-center/quality-checkers/`, {
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        if (response.ok) {
          const data = await response.json();
          setQualityCheckers(Array.isArray(data) ? data : []);
        } else {
          setQualityCheckers([]);
        }
        return;
      }

      const response = await api.callApi("tasks-center-quality-checkers", {
        suppressError: true,
      });
      // callApi返回的是包装后的响应，数据可能在response.response或直接是response
      const data = response?.response || response || [];
      setQualityCheckers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load quality checkers:", error);
      setQualityCheckers([]);
    }
  };

  const loadDatasets = async () => {
    try {
      const data = await api.callApi("datasetsList");
      // DRF返回的分页格式: {count, next, previous, results: [...]}
      // 如果不是分页格式，可能是数组或对象
      if (data && typeof data === "object") {
        if (Array.isArray(data)) {
          setDatasets(data);
        } else if (data.results && Array.isArray(data.results)) {
          setDatasets(data.results);
        } else {
          setDatasets([]);
        }
      } else {
        setDatasets([]);
      }
    } catch (error) {
      console.error("Failed to load datasets:", error);
      setDatasets([]);
    }
  };

  const loadTemplates = async () => {
    try {
      const data = await api.callApi("templates");
      // templates API返回格式: {templates: [...], groups: [...]}
      setTemplates(data?.templates || data?.results || []);
    } catch (error) {
      console.error("Failed to load templates:", error);
      setTemplates([]);
    }
  };

  const loadTaskConfig = async (configTaskPk = taskId) => {
    const pk = configTaskPk ?? wizardTaskId;
    if (!pk) return;
    try {
      setLoading(true);
      const response = await api.callApi("tasks-center-config-retrieve", {
        params: { pk },
      });
      // callApi返回的可能是包装后的响应，数据可能在response.response或直接是response
      const data = response?.response || response || {};
      // 确保所有字段都被正确加载，包括基本信息
      const loadedData = {
        task_name: data.task_name || "",
        task_number_code: data.task_number_code || "",
        task_description: data.task_description || "",
        planned_start_time: data.planned_start_time || null,
        planned_end_time: data.planned_end_time || null,
        task_managers: data.task_managers || [],
        data_source_id: data.data_source_id || data.dataset_id || null,
        dataset_id: data.dataset_id || data.data_source_id || null, // 兼容后端，与 data_source_id 同值
        file_conversion_tool: data.file_conversion_tool || "",
        file_conversion_output_formats: Array.isArray(data.file_conversion_output_formats)
          ? data.file_conversion_output_formats
          : ["markdown"],
        task_members: data.task_members || [],
        template_category: data.template_category || "Computer Vision",
        template_id: data.template_id || "",
        template_name: data.template_name || "",
        label_config: data.label_config || "", // 加载已保存的标注配置
        preannotation_enabled: data.preannotation_enabled || false,
        preannotation_model: data.preannotation_model || data.preannotation_model_id || null, // 兼容旧字段 preannotation_model_id
        preannotation_llm_enabled: data.preannotation_llm_enabled ?? true,
        preannotation_small_model_enabled: data.preannotation_small_model_enabled ?? false,
        preannotation_small_model_service_id: data.preannotation_small_model_service_id ?? null,
        preannotation_small_model_api_url: data.preannotation_small_model_api_url || "",
        preannotation_small_model_service_shared: data.preannotation_small_model_service_shared ?? false,
        confidence_threshold_enabled: (
          Object.prototype.hasOwnProperty.call(data, "confidence_threshold_enabled")
            ? !!data.confidence_threshold_enabled
            : (data.confidence_threshold != null && data.confidence_threshold !== "")
        ),
        confidence_threshold: data.confidence_threshold ?? null,
        label_system_id: data.label_system_id || null,
        labels: data.labels || [],
        // Step3: 已有标注导入
        import_enabled: data.import_enabled ?? false,
        import_source: data.import_source ?? "auto_scan",
        import_format: data.import_format ?? null,
        import_file_upload_id: data.import_file_upload_id ?? null,
        import_zip_path: data.import_zip_path ?? "",
        import_file_name:
          (data.import_file_name && String(data.import_file_name).trim()) ||
          (data.import_zip_path
            ? String(data.import_zip_path).split(/[/\\]/).filter(Boolean).pop() || ""
            : ""),
        // 步骤4: 质检配置（抽样检查比例存于 manual_check_percentage）
        min_quality_score: data.min_quality_score ?? 95,
        manual_check_percentage: data.manual_check_percentage ?? data.sampling_check_percentage ?? 100,
        expert_quality_config: data.expert_quality_config || [],
        annotator_count_per_task: data.annotator_count_per_task ?? 1,
        calculate_consistency: false,
        consistency_threshold: data.consistency_threshold ?? 70,
        task_sort_method: (data.task_sort_method && data.task_sort_method !== "prediction_score") ? data.task_sort_method : "id_asc",
        enable_benchmark_assessment: data.enable_benchmark_assessment ?? false,
        benchmark_threshold: data.benchmark_threshold ?? null,
        benchmark_fail_action: data.benchmark_fail_action ?? null,
        quality_weights: data.quality_weights || {},
        low_quality_action: data.low_quality_action || "return",
        return_correction_count: data.return_correction_count ?? 2,
        limit_annotator_workload: data.limit_annotator_workload ?? false,
        max_daily_tasks: data.max_daily_tasks ?? 1000,
        auto_suspend_on_limit: data.auto_suspend_on_limit ?? true,
        // 步骤4（续）: 质量配置 - 质检基础规则
        review_mode: data.review_mode || "parallel",
        min_reviewers: data.min_reviewers ?? 1,
        require_manager_approval: data.require_manager_approval ?? true,
        auto_assign_reviewers: data.auto_assign_reviewers ?? true,
        review_completion_condition: data.review_completion_condition || "at_least_one",
        sampling_review_percentage: data.sampling_review_percentage ?? 20,
        reject_action: "return_to_annotator",
        correction_limit: "2",
        require_reject_reason: data.require_reject_reason ?? true,
        review_sort_mode: data.review_sort_mode || "random",
        show_consistency_diff: false,
        show_standard_ref: false,
      };
      setFormData(loadedData);
      // 同步更新模板分类状态
      if (loadedData.template_category) {
        setSelectedTemplateCategory(loadedData.template_category);
      }

      // 根据任务状态自动设置只读模式：如果不是草稿状态，自动设置为只读
      const taskState = data.project_status || data.state || "";
      const isDraft = taskState === "草稿" || taskState === "CREATED" || taskState === "" || !taskState;
      if (!isDraft) {
        setInternalReadOnly(true);
      }
    } catch (error) {
      console.error("Failed to load task config:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      if (currentStep < STEPS.length) {
        setCurrentStep(currentStep + 1);
      }
    }
  };

  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const buildConfigPayload = (saveAsDraft) => {
    // “质检不通过后处理”的两个选项暂时隐藏，提交时固定为默认策略
    // 临时设计：一致性与质检辅助参考整项隐藏，提交时强制关闭，避免历史值继续生效
    const confidenceThresholdEnabled = !!formData.confidence_threshold_enabled;
    return {
      ...formData,
      confidence_threshold_enabled: confidenceThresholdEnabled,
      confidence_threshold: confidenceThresholdEnabled ? formData.confidence_threshold : null,
      calculate_consistency: false,
      consistency_threshold: 70,
      show_consistency_diff: false,
      show_standard_ref: false,
      reject_action: "return_to_annotator",
      correction_limit: "2",
      save_as_draft: saveAsDraft,
    };
  };

  const persistDraftConfig = async () => {
    const payload = buildConfigPayload(true);
    if (wizardTaskId) {
      await api.callApi("tasks-center-config-update", {
        params: { pk: wizardTaskId },
        body: payload,
      });
      return wizardTaskId;
    }
    const response = await api.callApi("tasks-center-config-create", {
      body: payload,
    });
    const data = response?.response || response || {};
    const newId = data.id ?? data.pk ?? null;
    if (!newId) {
      throw new Error("保存草稿未返回任务 ID");
    }
    setWizardTaskId(newId);
    return newId;
  };

  /** 预标注提示词等需 project pk 时，在向导内静默保存草稿（不关闭向导） */
  const ensureTaskDraftSaved = async () => {
    if (wizardTaskId) {
      try {
        await persistDraftConfig();
      } catch (error) {
        console.error("Failed to update draft before prompt action:", error);
        throw error;
      }
      return wizardTaskId;
    }
    try {
      return await persistDraftConfig();
    } catch (error) {
      console.error("Failed to create draft before prompt action:", error);
      toast?.show({
        message: error?.message || "请先填写任务名称、负责人与数据源后再生成提示词",
        type: ToastType.warning,
      });
      throw error;
    }
  };

  const handleSaveDraft = async () => {
    try {
      setLoading(true);
      await persistDraftConfig();

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Failed to save draft:", error);
      toast?.show({ message: "保存草稿失败，请重试", type: ToastType.error });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) {
      return;
    }

    try {
      setLoading(true);
      const payload = buildConfigPayload(false);

      if (wizardTaskId) {
        await api.callApi("tasks-center-config-update", {
          params: { pk: wizardTaskId },
          body: payload,
        });
      } else {
        const response = await api.callApi("tasks-center-config-create", {
          body: payload,
        });
        const data = response?.response || response || {};
        const newId = data.id ?? data.pk ?? null;
        if (newId) {
          setWizardTaskId(newId);
        }
      }

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Failed to submit:", error);
      toast?.show({ message: "提交失败，请检查必填项", type: ToastType.error });
    } finally {
      setLoading(false);
    }
  };

  const validateCurrentStep = () => {
    const step = currentStep;

    if (step === 1) {
      if (!formData.task_name) {
        toast?.show({ message: "请填写任务名称", type: ToastType.warning });
        return false;
      }
      // 判断任务负责人至少要选择1个
      if (!formData.task_managers || formData.task_managers.length === 0) {
        toast?.show({ message: "请至少选择一个任务负责人", type: ToastType.warning });
        return false;
      }
    } else if (step === 2) {
      if (!formData.data_source_id) {
        toast?.show({ message: "请选择数据源", type: ToastType.warning });
        return false;
      }
      const annotatorCount = (formData.task_members || []).filter((m) => m.role === "标注员").length;
      const maxAllowed = Math.min(3, Math.max(1, annotatorCount));
      const currentCount = formData.annotator_count_per_task ?? 1;
      if (annotatorCount > 0 && currentCount > maxAllowed) {
        toast?.show({
          message: `单个任务分配标注员数量不能大于任务成员中的标注员数量（当前标注员 ${annotatorCount} 人，请选择不超过 ${maxAllowed} 人）`,
          type: ToastType.warning,
        });
        return false;
      }
      if (
        selectedDataSource?.data_structure === "text_info" &&
        String(formData.file_conversion_tool || "").trim()
      ) {
        const formats = formData.file_conversion_output_formats;
        if (!Array.isArray(formats) || formats.length === 0) {
          toast?.show({ message: "启用文件转换时请至少选择一种输出格式", type: ToastType.warning });
          return false;
        }
      }
    } else if (step === 3) {
      // 标注配置验证（包含模板选择和标注配置）
      if (!formData.template_id) {
        toast?.show({ message: "请选择模板", type: ToastType.warning });
        return false;
      }
      if (formData.preannotation_enabled) {
        const llmEnabled = formData.preannotation_llm_enabled !== false;
        const smallEnabled = !!formData.preannotation_small_model_enabled;
        if (!llmEnabled && !smallEnabled) {
          toast?.show({ message: "开启预标注时，至少启用一种模型来源（大模型 API 或专项 AI 模型）", type: ToastType.warning });
          return false;
        }
        if (llmEnabled && !formData.preannotation_model) {
          toast?.show({ message: "启用大模型 API 时，必须选择预标注模型", type: ToastType.warning });
          return false;
        }
        if (smallEnabled) {
          const hasApi = (formData.preannotation_small_model_api_url || "").trim();
          const hasService = formData.preannotation_small_model_service_id;
          const isManual = !hasService || String(hasService) === SMALL_MODEL_MANUAL_VALUE;
          if (isManual && !hasApi) {
            toast?.show({ message: "手工输入专项 AI 模型时必须填写 API 地址", type: ToastType.warning });
            return false;
          }
          if (!isManual && !hasService) {
            toast?.show({ message: "启用专项 AI 模型时请选择模型服务或手工输入", type: ToastType.warning });
            return false;
          }
        }
        const rawThreshold = formData.confidence_threshold;
        const threshold = Number(rawThreshold);
        if (
          taskConfigAppliesConfidenceThreshold(formData)
          && (rawThreshold === "" || rawThreshold === null || rawThreshold === undefined || Number.isNaN(threshold) || threshold < 0 || threshold > 100)
        ) {
          toast?.show({ message: "请配置有效的置信度阈值（0-100）", type: ToastType.warning });
          return false;
        }
      }
    } else if (step === 4) {
      // 质量配置验证（质检规则 + 质检基础规则）
    }

    return true;
  };

  const updateFormData = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <Step1BasicInfo
            formData={formData}
            updateFormData={updateFormData}
            setFormData={setFormData}
            annotators={annotators}
            readOnly={readOnly}
          />
        );
      case 2:
        return (
          <Step2DataSource
            formData={formData}
            updateFormData={updateFormData}
            api={api}
            annotators={annotators}
            readOnly={readOnly}
            selectedDataSource={selectedDataSource}
            onSelectDataSource={(ds) => {
              setSelectedDataSource(ds);
              updateFormData("data_source_id", ds ? ds.id : null);
              updateFormData("dataset_id", ds ? ds.id : null);
              if (ds?.data_structure !== "text_info") {
                updateFormData("file_conversion_tool", "");
                updateFormData("file_conversion_output_formats", ["markdown"]);
              }
            }}
          />
        );
      case 3:
        return (
          <Step3Annotation
            formData={formData}
            updateFormData={updateFormData}
            templates={templates}
            selectedDataSource={selectedDataSource}
            selectedCategory={selectedTemplateCategory}
            onCategoryChange={setSelectedTemplateCategory}
            readOnly={readOnly}
            taskId={wizardTaskId}
            ensureTaskDraftSaved={ensureTaskDraftSaved}
          />
        );
      case 4:
        return (
          <Step4QualityCheck
            formData={formData}
            updateFormData={updateFormData}
            datasets={datasets}
            api={api}
            readOnly={readOnly}
          />
        );
      default:
        return null;
    }
  };

  if (!open) {
    return null;
  }

  return (
    <div className={cn("task-config-wizard").mod({ open, embedded: true }).toClassName()}>
      <div className={cn("task-config-wizard").elem("container").toClassName()}>
        <div className={cn("task-config-wizard").elem("main-wrapper").toClassName()}>
          {/* 左侧主要内容区域 */}
          <div className={cn("task-config-wizard").elem("main-content").toClassName()}>
            <div className={cn("task-config-wizard").elem("header").toClassName()}>
              <div className={cn("task-config-wizard").elem("title").toClassName()}>
                {taskId ? (readOnly ? "查看任务配置" : "配置任务") : "创建任务"}
              </div>
            </div>

            {/* 步骤内容 */}
            <div className={cn("task-config-wizard").elem("step-content").toClassName()}>
              <div className={cn("task-config-wizard").elem("step-header").toClassName()}>
                <div className={cn("task-config-wizard").elem("step-header-title").toClassName()}>
                  步骤{currentStep}/{STEPS.length}：{STEPS[currentStep - 1].title}
                </div>
                <div className={cn("task-config-wizard").elem("step-description").toClassName()}>
                  {STEPS[currentStep - 1].description.split("*").map((part, index, array) => {
                    if (index === 0) {
                      return <span key={index}>{part}</span>;
                    }
                    return (
                      <span key={index}>
                        <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
                        {part}
                      </span>
                    );
                  })}
                </div>
              </div>

              {loading && currentStep === 1 && taskId ? (
                <div className={cn("task-config-wizard").elem("loading").toClassName()}>加载中...</div>
              ) : (
                renderStepContent()
              )}
            </div>

            {/* 底部按钮 */}
            <div className={cn("task-config-wizard").elem("footer").toClassName()}>
              <Button onClick={handlePrev} disabled={currentStep === 1} look="outlined">
                上一步
              </Button>
              {!readOnly && (
                <Button
                  onClick={handleSaveDraft}
                  disabled={loading}
                  look="outlined"
                  className={cn("task-config-wizard").elem("save-draft-btn").toClassName()}
                >
                  保存草稿
                </Button>
              )}
              {currentStep < STEPS.length ? (
                <Button onClick={handleNext} disabled={loading}>
                  下一步
                </Button>
              ) : (
                !readOnly && (
                  <Button onClick={handleSubmit} disabled={loading}>
                    完成
                  </Button>
                )
              )}
            </div>
          </div>

          {/* 右侧固定侧边栏 */}
          <div className={cn("task-config-wizard").elem("sidebar").toClassName()}>
            {/* 返回任务列表按钮 */}
            <div className={cn("task-config-wizard").elem("sidebar-header").toClassName()}>
              <Button
                onClick={onClose}
                look="outlined"
                size="small"
                className={cn("task-config-wizard").elem("back-btn").toClassName()}
              >
                返回任务列表
              </Button>
            </div>

            {/* 纵向步骤指示器 */}
            <div className={cn("task-config-wizard").elem("steps").mod({ vertical: true }).toClassName()}>
              {STEPS.map((step, index) => {
                const isActive = currentStep === step.id;
                const isCompleted = currentStep > step.id;
                return (
                  <div
                    key={step.id}
                    className={cn("task-config-wizard")
                      .elem("step")
                      .mod({ active: isActive, completed: isCompleted, clickable: true })
                      .toClassName()}
                    onClick={() => {
                      // 允许点击任意步骤进行跳转
                      setCurrentStep(step.id);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <div className={cn("task-config-wizard").elem("step-content-wrapper").toClassName()}>
                      <div className={cn("task-config-wizard").elem("step-number").toClassName()}>{step.id}</div>
                      <div className={cn("task-config-wizard").elem("step-info").toClassName()}>
                        <div className={cn("task-config-wizard").elem("step-title").toClassName()}>{step.title}</div>
                        <div className={cn("task-config-wizard").elem("step-index").toClassName()}>{step.id}/{STEPS.length}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// 步骤1: 基本信息
const Step1BasicInfo = ({ formData, updateFormData, setFormData, annotators, readOnly = false }) => {
  const toast = useToast();
  const taskNameInputRef = useRef(null);

  // 根据任务名称自动生成任务编号
  const generateTaskNumber = (taskName) => {
    if (!taskName) return "";
    // 先移除特殊字符，只保留中文字符、字母和数字
    let prefix = taskName.replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, "");
    // 获取前10位字符串
    prefix = prefix.substring(0, 10);
    // 如果前缀为空，使用默认值
    if (!prefix) {
      prefix = "TASK";
    }
    // 生成随机数字（4位）
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}${randomNum}`;
  };

  const handleTaskNameChange = (e) => {
    const value = e.target.value;
    // 保存光标位置
    const cursorPosition = e.target.selectionStart;

    // 使用函数式更新来获取最新的formData状态，同时更新任务名称和任务编号
    // 注意：这里需要直接使用 setFormData，因为 updateFormData 可能无法访问到最新的状态
    setFormData((prev) => {
      const updated = { ...prev, task_name: value };
      // 如果任务编号为空或者是自动生成的格式（以4位数字结尾），则自动生成新编号
      if (!prev.task_number_code || prev.task_number_code.match(/\d{4}$/)) {
        updated.task_number_code = generateTaskNumber(value);
      }

      // 使用 setTimeout 恢复光标位置，避免状态更新导致光标跳转
      setTimeout(() => {
        if (taskNameInputRef.current) {
          const input = taskNameInputRef.current;
          // 确保输入框仍然有焦点
          if (document.activeElement === input) {
            input.setSelectionRange(cursorPosition, cursorPosition);
          }
        }
      }, 0);

      return updated;
    });
  };

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 任务核心信息</div>
        {/* 任务名称和任务编号在一行 */}
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>
              任务名称 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
            </label>
            <input
              ref={taskNameInputRef}
              type="text"
              className={cn("input-ls").toClassName()}
              value={formData.task_name || ""}
              onChange={handleTaskNameChange}
              placeholder="请输入任务名称"
              style={{ width: "100%" }}
              disabled={readOnly}
            />
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>任务编号</label>
            <Input
              value={formData.task_number_code}
              onChange={(e) => updateFormData("task_number_code", e.target.value)}
              placeholder="自动生成"
              disabled={readOnly}
            />
          </div>
        </div>
        {/* 任务描述独占一行 */}
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>标注任务需求描述</label>
          <TextArea
            value={formData.task_description}
            onChange={(e) => updateFormData("task_description", e.target.value)}
            placeholder="请输入任务描述"
            rows={3}
            style={{ width: "100%" }}
            disabled={readOnly}
          />
        </div>
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 任务时间配置</div>
        {/* 两个时间在一行，各占50% */}
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>计划启动时间</label>
            <Input
              type="date"
              value={
                formData.planned_start_time
                  ? formData.planned_start_time.includes("T")
                    ? formData.planned_start_time.split("T")[0]
                    : formData.planned_start_time.substring(0, 10)
                  : ""
              }
              disabled={readOnly}
              onChange={(e) => {
                const dateValue = e.target.value;
                if (dateValue) {
                  // 设置为当天的开始时间（00:00:00），使用本地时区
                  const [year, month, day] = dateValue.split("-").map(Number);
                  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
                  // 获取本地时间的 ISO 字符串（YYYY-MM-DDTHH:mm:ss格式）
                  const isoString =
                    date.getFullYear() +
                    "-" +
                    String(date.getMonth() + 1).padStart(2, "0") +
                    "-" +
                    String(date.getDate()).padStart(2, "0") +
                    "T00:00:00";

                  // 如果已设置的完成时间早于新的启动时间，清空完成时间
                  let shouldClearEndTime = false;
                  if (formData.planned_end_time) {
                    const endDateStr = formData.planned_end_time.includes("T")
                      ? formData.planned_end_time.split("T")[0]
                      : formData.planned_end_time.substring(0, 10);
                    if (dateValue > endDateStr) {
                      shouldClearEndTime = true;
                      toast?.show({ message: "计划完成时间不能早于计划启动时间，已清空完成时间", type: ToastType.warning });
                    }
                  }

                  updateFormData("planned_start_time", isoString);
                  if (shouldClearEndTime) {
                    updateFormData("planned_end_time", null);
                  }
                } else {
                  updateFormData("planned_start_time", null);
                }
              }}
              placeholder="请选择计划启动时间"
            />
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>计划完成时间</label>
            <Input
              type="date"
              min={
                formData.planned_start_time
                  ? formData.planned_start_time.includes("T")
                    ? formData.planned_start_time.split("T")[0]
                    : formData.planned_start_time.substring(0, 10)
                  : undefined
              }
              value={
                formData.planned_end_time
                  ? formData.planned_end_time.includes("T")
                    ? formData.planned_end_time.split("T")[0]
                    : formData.planned_end_time.substring(0, 10)
                  : ""
              }
              disabled={readOnly}
              onChange={(e) => {
                const dateValue = e.target.value;
                if (dateValue) {
                  // 检查是否早于计划启动时间
                  if (formData.planned_start_time) {
                    const startDateStr = formData.planned_start_time.includes("T")
                      ? formData.planned_start_time.split("T")[0]
                      : formData.planned_start_time.substring(0, 10);
                    if (dateValue < startDateStr) {
                      toast?.show({ message: "计划完成时间不能早于计划启动时间", type: ToastType.warning });
                      return; // 阻止设置
                    }
                  }

                  // 设置为当天的开始时间（00:00:00），使用本地时区
                  const [year, month, day] = dateValue.split("-").map(Number);
                  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
                  // 获取本地时间的 ISO 字符串（YYYY-MM-DDTHH:mm:ss格式）
                  const isoString =
                    date.getFullYear() +
                    "-" +
                    String(date.getMonth() + 1).padStart(2, "0") +
                    "-" +
                    String(date.getDate()).padStart(2, "0") +
                    "T00:00:00";
                  updateFormData("planned_end_time", isoString);
                  // type="date"的input在用户选择日期后会自动关闭，无需额外处理
                } else {
                  updateFormData("planned_end_time", null);
                }
              }}
              placeholder="请选择计划完成时间"
            />
          </div>
        </div>
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 任务负责人</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>请选择负责人（支持多选）</label>
          <Select
            multiple={true}
            value={formData.task_managers}
            onChange={(value) => updateFormData("task_managers", value)}
            options={annotators.map((a) => {
              // 显示用户名和姓名，姓名括号包起来（一般姓名是中文，用户名是英文id）
              const name = `${a.first_name || ""} ${a.last_name || ""}`.trim();
              const username = a.username || `user_${a.id}`;
              const label = name ? `${username} (${name})` : username;
              return {
                value: a.id,
                label: label,
              };
            })}
            placeholder="请选择负责人（支持多选）"
            disabled={readOnly}
          />
        </div>
      </div>
    </div>
  );
};

// 步骤2: 数据源和成员管理
const Step2DataSource = ({
  formData,
  updateFormData,
  api,
  annotators,
  readOnly = false,
  selectedDataSource,
  onSelectDataSource,
}) => {
  const toast = useToast();
  const [dataSourceModalOpen, setDataSourceModalOpen] = useState(false);
  const [dataSourceList, setDataSourceList] = useState([]);
  const [dataSourceSearchName, setDataSourceSearchName] = useState("");
  const [dataSourceCategoryFilter, setDataSourceCategoryFilter] = useState("");
  const [selectedDataSourceId, setSelectedDataSourceId] = useState(null);
  const [addMemberModalOpen, setAddMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [memberSearchName, setMemberSearchName] = useState("");
  const [memberSearchInput, setMemberSearchInput] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState("");
  const [allUsers, setAllUsers] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [recommendedRoles, setRecommendedRoles] = useState({});
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 10;

  // 获取数据源连接地址（从连接配置中提取）
  const getDataSourceUrl = (ds) => {
    if (!ds) return "";
    if (ds.connection_config) {
      const config = ds.connection_config;
      if (ds.storage_type === "local" && config.server_path) return config.server_path;
      if (config.host) return `${config.host}${config.port ? `:${config.port}` : ""}${config.remote_path || config.path || ""}`;
      if (config.endpoint) return `${config.endpoint}${config.bucket_name || ""}${config.prefix ? `/${config.prefix}` : ""}`;
      if (config.bucket_name || config.bucket) return config.bucket_name || config.bucket;
    }
    return ds.server_path || "";
  };

  // 获取存储类型显示文本
  const getStorageTypeDisplay = (storageType) => {
    const storageTypeMap = {
      local: "服务器文件存储",
      minio: "MinIO对象存储",
      s3: "AWS S3",
      oss: "阿里云 OSS",
      cos: "腾讯云 COS",
      sftp: "SFTP",
      ftp: "FTP",
      webdav: "WebDAV",
      mysql: "MySQL",
      postgresql: "PostgreSQL",
      client: "客户端上传",
    };
    return storageTypeMap[storageType] || storageType || "-";
  };

  // 获取数据类型显示文本
  const getCategoryDisplay = (category) => {
    if (!category) return "-";
    if (typeof category === "string" && ["图像", "文本", "音频", "视频", "表格", "点云"].includes(category)) {
      return category;
    }
    const categoryMap = {
      image: "图像",
      text: "文本",
      audio: "音频",
      video: "视频",
      table: "表格",
      point_cloud: "点云",
    };
    return categoryMap[category] || category || "-";
  };

  const getDataStructureDisplay = (dataStructure) => {
    if (!dataStructure) return "-";
    const dataStructureMap = {
      structured: "结构化数据",
      media: "媒体文件",
      time_series: "时间序列",
      time_series_multi: "时间序列（多个）",
      text_info: "文本文件",
      point_matrix_3d: "3D点阵",
      bim_model: "BIM模型",
    };
    return dataStructureMap[String(dataStructure).toLowerCase()] || dataStructure || "-";
  };

  // 获取所有用户 - 只在弹窗打开且没有搜索条件时加载
  useEffect(() => {
    if (addMemberModalOpen && !memberSearchName && !memberRoleFilter) {
      loadAllUsersForMembers();
    }
  }, [addMemberModalOpen, api]);

  // 初始化已选用户（除了任务负责人）
  useEffect(() => {
    if (addMemberModalOpen) {
      const currentMemberIds = (formData.task_members || [])
        .filter((m) => !formData.task_managers?.includes(m.user_id))
        .map((m) => m.user_id);
      setSelectedUserIds(currentMemberIds);
    }
  }, [addMemberModalOpen, formData.task_members, formData.task_managers]);

  // 加载数据源列表（用于数据源选择弹窗）
  useEffect(() => {
    const loadDataSourceList = async () => {
      if (dataSourceModalOpen) {
        try {
          const params = {};
          if (dataSourceSearchName?.trim()) params.search = dataSourceSearchName.trim();
          if (dataSourceCategoryFilter) {
            const dataStructureMap = {
              结构化数据: "structured",
              媒体文件: "media",
              时间序列: "time_series",
              "时间序列（多个）": "time_series_multi",
              文本文件: "text_info",
              "3D点阵": "point_matrix_3d",
              "BIM模型": "bim_model",
            };
            params.data_structure = dataStructureMap[dataSourceCategoryFilter] || dataSourceCategoryFilter;
          }
          const data = await api.callApi("dataSourcesList", { params });
          const list = data?.results ?? (Array.isArray(data) ? data : []);
          setDataSourceList(list);
          if (formData.data_source_id) {
            setSelectedDataSourceId(formData.data_source_id);
          } else {
            setSelectedDataSourceId(null);
          }
        } catch (error) {
          console.error("Failed to load data sources:", error);
          setDataSourceList([]);
        }
      }
    };
    loadDataSourceList();
  }, [dataSourceModalOpen, dataSourceSearchName, dataSourceCategoryFilter, api, formData.data_source_id]);

  // 打开数据源选择弹窗
  const handleOpenDataSourceModal = () => {
    setDataSourceModalOpen(true);
    setDataSourceSearchName("");
    setDataSourceCategoryFilter("");
    setSelectedDataSourceId(formData.data_source_id || null);
  };

  // 选择数据源（仅允许选择状态为“已启用”的，否则提示并清除）
  const handleSelectDataSource = (ds) => {
    const enabled = (ds?.enable_status || "") === "enabled";
    if (!enabled) {
      toast?.show({ message: "不能选择状态不为「已启用」的数据源，请选择已启用的数据源。", type: ToastType.warning });
      setSelectedDataSourceId(null);
      return;
    }
    if (!ds?.data_count || ds.data_count <= 0) {
      toast?.show({ message: "该数据源暂无数据，请先在数据资产中配置数据后再选择。", type: ToastType.warning });
      setSelectedDataSourceId(null);
      return;
    }
    onSelectDataSource(ds);
    setDataSourceModalOpen(false);
  };

  // 数据结构选项（用于弹窗筛选）
  const allCategories = [
    { value: "", label: "全部结构" },
    { value: "媒体文件", label: "媒体文件" },
    { value: "结构化数据", label: "结构化数据" },
    { value: "时间序列", label: "时间序列" },
    { value: "时间序列（多个）", label: "时间序列（多个）" },
    { value: "文本文件", label: "文本文件" },
    { value: "3D点阵", label: "3D点阵" },
    { value: "BIM模型", label: "BIM模型" },
  ];

  // 加载所有用户（用于添加成员弹窗）
  const loadAllUsersForMembers = async () => {
    try {
      // 使用 /api/users 接口，添加 for_task_members 参数
      const response = await api.callApi("users", {
        suppressError: false,
        params: {
          for_task_members: "true",
          // 不传搜索和角色过滤参数，获取所有用户
        },
      });

      // 处理返回的数据
      let allUsersData = [];
      const data = response?.response || response || {};

      if (Array.isArray(data)) {
        allUsersData = data;
      } else if (data.results && Array.isArray(data.results)) {
        allUsersData = data.results;
      }

      setAllUsers(filterTaskMemberCandidateUsers(allUsersData));
    } catch (error) {
      console.error("Failed to load users:", error);
      setAllUsers([]);
    }
  };

  // 打开添加成员弹窗
  const handleOpenAddMemberModal = () => {
    setAddMemberModalOpen(true);
    setMemberSearchInput("");
    setMemberSearchName("");
    setMemberRoleFilter("");
    setCurrentPage(1);
    setRecommendedRoles({});
    // 重置时加载所有用户
    loadAllUsersForMembers();
  };

  // 处理搜索（应用搜索条件和角色过滤）
  const handleSearch = async () => {
    setMemberSearchName(memberSearchInput);
    setCurrentPage(1); // 重置到第一页

    // 调用后端接口进行搜索
    try {
      const params = {
        for_task_members: "true",
      };

      // 添加搜索条件
      if (memberSearchInput) {
        params.search = memberSearchInput;
      }

      // 添加角色过滤条件
      if (memberRoleFilter) {
        // 将中文角色名称转换为角色代码
        const roleCodeMap = {
          标注员: "annotator",
          审核员: "reviewer",
          质检员: "quality_inspector",
          专家: "expert",
        };
        const roleCode = roleCodeMap[memberRoleFilter];
        if (roleCode) {
          params.role_code = roleCode;
        }
      }

      const response = await api.callApi("users", {
        suppressError: false,
        params: params,
      });

      // 处理返回的数据
      let usersData = [];
      const data = response?.response || response || {};

      if (Array.isArray(data)) {
        usersData = data;
      } else if (data.results && Array.isArray(data.results)) {
        usersData = data.results;
      }

      // 更新用户列表
      setAllUsers(filterTaskMemberCandidateUsers(usersData));
    } catch (error) {
      console.error("Failed to search users:", error);
    }
  };

  // 处理搜索输入框回车
  const handleSearchKeyPress = (e) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  // 过滤用户列表 - 后端已经处理了搜索和角色过滤，这里只做前端的基础处理
  // 注意：搜索和角色过滤现在由后端API处理，这里只保留所有用户用于显示
  const finalFilteredUsers = useMemo(() => {
    // 不排除任务负责人，让所有用户都显示
    return [...allUsers];
  }, [allUsers]);

  // 计算总页数
  useEffect(() => {
    if (addMemberModalOpen) {
      const total = finalFilteredUsers.length;
      setTotalPages(Math.ceil(total / pageSize));
    }
  }, [finalFilteredUsers.length, pageSize, addMemberModalOpen]);

  // 分页用户列表 - 使用 useMemo 缓存结果
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    return finalFilteredUsers.slice(start, end);
  }, [finalFilteredUsers, currentPage, pageSize]);

  // 切换用户选择
  const handleToggleUser = (userId) => {
    setSelectedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  };

  // 移除已选用户
  const handleRemoveSelectedUser = (userId) => {
    setSelectedUserIds((prev) => prev.filter((id) => id !== userId));
  };

  // 智能推荐成员：确认后先清空当前选择（负责人保留），再基于数据源信息调用后端推荐并更新已选用户与角色
  const handleSmartRecommend = async () => {
    if (!selectedDataSource) return;
    setSelectedUserIds([]);
    setRecommendedRoles({});

    const dataSourceName = selectedDataSource.name || "";
    // 业务场景相关信息在任务中心不展示，因此推荐入参仅保留数据源名称
    const business_scenario_labels = [dataSourceName];
    const users = allUsers.map((u) => ({
      user_id: u.id,
      role: u.role_name || u.role?.name || "",
      tags: Array.isArray(u.tags) ? u.tags : [],
    }));

    setRecommendLoading(true);
    try {
      const response = await api.callApi("tasks-center-recommend-members", {
        suppressError: false,
        body: { business_scenario_labels, users },
      });
      const data = response?.response || response || {};
      const annotators = data.annotators || [];
      const quality_inspectors = data.quality_inspectors || [];
      const reviewers = data.reviewers || [];
      const ids = [];
      const roles = {};
      [...annotators, ...quality_inspectors, ...reviewers].forEach((item) => {
        const uid = item.user_id;
        if (uid != null && !ids.includes(uid)) {
          ids.push(uid);
          roles[uid] = item.role || "标注员";
        }
      });
      setSelectedUserIds(ids);
      setRecommendedRoles(roles);

      // 若有角色未找到合适人选，弹窗提示
      const emptyRoleNames = [];
      if (annotators.length === 0) emptyRoleNames.push("标注员");
      if (quality_inspectors.length === 0) emptyRoleNames.push("质检员");
      if (reviewers.length === 0) emptyRoleNames.push("审核员");
      if (emptyRoleNames.length > 0) {
        toast?.show({ message: `以下角色未找到合适成员：${emptyRoleNames.join("、")}`, type: ToastType.warning });
      }
    } catch (err) {
      console.error("Smart recommend failed:", err);
    } finally {
      setRecommendLoading(false);
    }
  };

  // 确认添加成员
  const handleConfirmAddMembers = () => {
    const selectedUsers = allUsers.filter((u) => selectedUserIds.includes(u.id));
    // 定义有效的任务角色列表
    const validTaskRoles = ["项目负责人", "标注员", "审核员", "质检员"];

    const newMembers = selectedUsers.map((u) => {
      // 优先使用智能推荐的角色，否则使用用户的实际角色名称
      let userRole = recommendedRoles[u.id] || u.role_name || u.role?.name;

      // 如果用户角色不在有效任务角色列表中，使用"标注员"作为默认值
      if (!userRole || !validTaskRoles.includes(userRole)) {
        userRole = "标注员";
      }

      return {
        user_id: u.id,
        username: u.username,
        first_name: u.first_name || "",
        last_name: u.last_name || "",
        role: userRole,
        user_tags: Array.isArray(u.tags) ? u.tags : [],
      };
    });

    // 合并现有成员（排除已选中的用户，避免重复）
    const existingMembers = (formData.task_members || []).filter((m) => !selectedUserIds.includes(m.user_id));

    updateFormData("task_members", [...existingMembers, ...newMembers]);
    setAddMemberModalOpen(false);
  };

  // 编辑成员角色
  const handleEditMemberRole = (memberId, newRole) => {
    const updatedMembers = (formData.task_members || []).map((m) =>
      m.user_id === memberId ? { ...m, role: newRole } : m,
    );
    updateFormData("task_members", updatedMembers);
    setEditingMemberId(null);
  };

  // 删除成员
  const handleDeleteMember = (memberId) => {
    if (window.confirm("确定要删除该成员吗？")) {
      const updatedMembers = (formData.task_members || []).filter((m) => m.user_id !== memberId);
      updateFormData("task_members", updatedMembers);
    }
  };

  // 获取成员显示名称
  const getMemberDisplayName = (member) => {
    const name = `${member.first_name || ""} ${member.last_name || ""}`.trim();
    return name || member.username || `用户${member.user_id}`;
  };

  // 获取已选用户显示 - 使用 useMemo 缓存结果；智能推荐的角色优先
  const selectedUsersDisplay = useMemo(() => {
    return allUsers
      .filter((u) => selectedUserIds.includes(u.id))
      .map((u) => {
        const name = `${u.first_name || ""} ${u.last_name || ""}`.trim();
        // 优先使用智能推荐的角色，否则用户对象中的角色，再否则已存在成员的角色，最后默认标注员
        let role = recommendedRoles[u.id] || u.role_name || u.role?.name;
        if (!role) {
          const existingMember = (formData.task_members || []).find((m) => m.user_id === u.id);
          role = existingMember ? existingMember.role : null;
        }
        if (!role) {
          role = "标注员"; // 默认角色
        }
        return { ...u, displayName: name || u.username, role };
      });
  }, [allUsers, selectedUserIds, formData.task_members, recommendedRoles]);

  // 角色选项
  const roleOptions = [
    { value: "项目负责人", label: "项目负责人" },
    { value: "标注员", label: "标注员" },
    { value: "审核员", label: "审核员" },
    { value: "质检员", label: "质检员" },
  ];

  // 任务成员列表展示：以 task_members（配置）为唯一数据源，与后端返回的 task_members 保持一致
  // 不合并 task_managers，避免 retrieve 返回的 task_managers 来自 ProjectMember（含全部成员）导致人数多于配置
  const getAllMembersForDisplay = () => {
    const members = formData.task_members || [];
    const managerIds = new Set(formData.task_managers || []);
    if (members.length > 0) {
      // 有配置成员时只展示配置中的成员，角色以 task_managers 为准（在集合内则展示为项目负责人）
      return members.map((m) => ({
        ...m,
        role: managerIds.has(m.user_id) ? "项目负责人" : (m.role || "标注员"),
      }));
    }
    // 无配置成员时（仅完成步骤1）展示步骤1选中的负责人
    return (formData.task_managers || [])
      .map((managerId) => {
        const manager = annotators.find((a) => a.id === managerId);
        if (manager) {
          return {
            user_id: manager.id,
            username: manager.username,
            first_name: manager.first_name || "",
            last_name: manager.last_name || "",
            role: "项目负责人",
          };
        }
        return null;
      })
      .filter(Boolean);
  };

  const allMembersForDisplay = getAllMembersForDisplay();

  // 任务成员中“标注员”数量，用于标注重叠配置上限（配置不能大于该数量）
  const annotatorCount = useMemo(() => {
    return (formData.task_members || []).filter((m) => m.role === "标注员").length;
  }, [formData.task_members]);

  // 标注重叠配置：可选标注员数量上限 = min(3, 实际标注员数量)，至少为 1 时才有选项
  const maxAnnotatorSelect = Math.min(3, Math.max(1, annotatorCount));
  const annotatorCountOptions = useMemo(() => {
    const opts = [1, 2, 3].filter((n) => n <= maxAnnotatorSelect).map((n) => ({ value: n, label: `${n}人` }));
    return opts.length > 0 ? opts : [{ value: 1, label: "1人（请先添加标注员）" }];
  }, [maxAnnotatorSelect]);

  // 当标注员数量减少时，自动将“单个任务分配标注员数量”限制在不大于实际标注员数量
  useEffect(() => {
    const current = formData.annotator_count_per_task ?? 1;
    if (annotatorCount > 0 && current > maxAnnotatorSelect) {
      updateFormData("annotator_count_per_task", maxAnnotatorSelect);
    }
    const effectiveCount = (annotatorCount > 0 && current > maxAnnotatorSelect) ? maxAnnotatorSelect : current;
    if (effectiveCount <= 1 && formData.calculate_consistency) {
      updateFormData("calculate_consistency", false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotatorCount, maxAnnotatorSelect, formData.annotator_count_per_task]);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      {/* 1. 数据源选择 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 数据源选择</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            数据源 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Button
            onClick={handleOpenDataSourceModal}
            look="outlined"
            className={cn("task-config-wizard").elem("dataset-select-btn").toClassName()}
            disabled={readOnly}
          >
            {selectedDataSource ? selectedDataSource.name : "数据源选择"}
          </Button>
        </div>

        {/* 选中的数据源信息展示：数据源名称、数据量、数据结构、存储类型、存储地址；灰底灰黑、label 右对齐/内容左对齐、2 列 */}
        {selectedDataSource && (
          <div className={cn("task-config-wizard").elem("dataset-info").toClassName()} style={{ marginTop: "16px" }}>
            <div className={cn("task-config-wizard").elem("dataset-info-content").toClassName()}>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据源名称：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {selectedDataSource.name || "-"}
                  </span>
                </div>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据源数据量：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {selectedDataSource.data_count ?? 0}
                  </span>
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>数据结构：</span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getDataStructureDisplay(selectedDataSource.data_structure)}
                  </span>
                </div>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>存储类型：</span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getStorageTypeDisplay(selectedDataSource.storage_type) || "-"}
                  </span>
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>存储地址：</span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getDataSourceUrl(selectedDataSource) || "-"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {false && selectedDataSource?.data_structure === "text_info" && (
          <div
            className={cn("task-config-wizard").elem("dataset-info").toClassName()}
            style={{ marginTop: "16px" }}
          >
            <div className={cn("task-config-wizard").elem("section-title").toClassName()} style={{ marginBottom: "12px" }}>
              文件转换
            </div>
            <div className={cn("task-config-wizard").elem("dataset-info-content").toClassName()}>
              <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
                <label>转换工具</label>
                <Select
                  value={formData.file_conversion_tool || ""}
                  onChange={(value) => updateFormData("file_conversion_tool", value || "")}
                  options={FILE_CONVERSION_TOOL_OPTIONS}
                  placeholder="不转换"
                  disabled={readOnly}
                />
                <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                  选择转换工具后，任务启动时将对 PDF 文件执行转换；每个 PDF 对应一条任务数据，同时保留 PDF 与 MD 信息
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("form-row").toClassName()} style={{ marginTop: "12px" }}>
                <label>输出格式</label>
                <Select
                  multiple
                  value={
                    Array.isArray(formData.file_conversion_output_formats)
                      ? formData.file_conversion_output_formats
                      : ["markdown"]
                  }
                  onChange={(value) =>
                    updateFormData(
                      "file_conversion_output_formats",
                      Array.isArray(value) && value.length > 0 ? value : ["markdown"],
                    )
                  }
                  options={FILE_CONVERSION_OUTPUT_FORMAT_OPTIONS}
                  placeholder="请选择输出格式"
                  disabled={readOnly || !formData.file_conversion_tool}
                />
                <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                  默认 markdown，支持多选 markdown、json
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 成员管理：必须先选定数据源后才能继续 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div>
            <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 任务成员列表</div>
            {!formData.data_source_id && (
              <div style={{ fontSize: "12px", color: "#8c8c8c", marginTop: "4px" }}>
                请先选择数据源后再进行成员管理
              </div>
            )}
          </div>
          <Button
            onClick={handleOpenAddMemberModal}
            size="small"
            disabled={readOnly || !formData.data_source_id}
          >
            添加成员
          </Button>
        </div>

        {/* 成员表格 */}
        <div className={cn("task-config-wizard").elem("members-table").toClassName()}>
          <table>
            <thead>
              <tr>
                <th>成员信息</th>
                <th>任务角色</th>
                <th>用户名</th>
                <th>用户标签</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {allMembersForDisplay.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", color: "#999", padding: "20px" }}>
                    {formData.data_source_id ? '暂无成员，请点击"添加成员"添加' : "请先选择数据源后再添加成员"}
                  </td>
                </tr>
              ) : (
                allMembersForDisplay.map((member) => (
                  <tr key={member.user_id}>
                    <td>{getMemberDisplayName(member)}</td>
                    <td>
                      {editingMemberId === member.user_id ? (
                        <Select
                          value={member.role}
                          onChange={(value) => handleEditMemberRole(member.user_id, value)}
                          options={roleOptions}
                          onBlur={() => setEditingMemberId(null)}
                          autoFocus
                          disabled={readOnly || !formData.data_source_id}
                        />
                      ) : (
                        <span>{member.role}</span>
                      )}
                    </td>
                    <td>{member.username}</td>
                    <td>
                      {Array.isArray(member.user_tags)
                        ? member.user_tags.join("、")
                        : Array.isArray(member.tags)
                          ? member.tags.join("、")
                          : "-"}
                    </td>
                    <td>
                      {member.role !== "项目负责人" && (
                        <div style={{ display: "flex", gap: "8px" }}>
                          <Button
                            look="ghost"
                            size="small"
                            onClick={() => setEditingMemberId(member.user_id)}
                            disabled={readOnly || !formData.data_source_id}
                          >
                            编辑
                          </Button>
                          <Button
                            look="ghost"
                            size="small"
                            onClick={() => handleDeleteMember(member.user_id)}
                            disabled={readOnly || !formData.data_source_id}
                          >
                            删除
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 标注重叠配置已迁移到步骤4"质量配置"中 */}

      {/* 3. 任务排序方法 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 任务排序方法</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="radio"
              name="task_sort_method"
              value="id_asc"
              checked={(formData.task_sort_method || "id_asc") === "id_asc"}
              onChange={(e) => updateFormData("task_sort_method", "id_asc")}
              disabled={readOnly}
            />{" "}
            按任务ID
          </label>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>任务按其ID升序排列</div>
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="radio"
              name="task_sort_method"
              value="random"
              checked={(formData.task_sort_method || "id_asc") === "random"}
              onChange={(e) => updateFormData("task_sort_method", "random")}
              disabled={readOnly}
            />{" "}
            随机的
          </label>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>任务顺序随机</div>
        </div>
        {/* 预测得分选项暂时隐藏 */}
      </div>

      {/* 角色权限说明 */}
      <div className={cn("task-config-wizard").elem("role-permission-note").toClassName()}>
        <div className={cn("task-config-wizard").elem("role-permission-title").toClassName()}>角色权限说明</div>
        <ul className={cn("task-config-wizard").elem("role-permission-list").toClassName()}>
          <li>
            <strong>项目负责人</strong>：完整配置权限，可管理成员、审核流程、质量规则
          </li>
          <li>
            <strong>标注员</strong>：执行标注任务，无配置权限
          </li>
          <li>
            <strong>质检员</strong>：执行质量检查，可查看所有任务数据
          </li>
          <li>
            <strong>审核员</strong>：执行审核任务，可查看质量报告
          </li>
        </ul>
      </div>

      {/* 数据源选择弹窗 */}
      {dataSourceModalOpen && (
        <DataSourceSelectModal
          open={dataSourceModalOpen}
          onClose={() => setDataSourceModalOpen(false)}
          dataSources={dataSourceList}
          selectedDataSourceId={selectedDataSourceId}
          onSelect={(ds) => {
            if ((ds?.enable_status || "") !== "enabled") {
              toast?.show({ message: "不能选择状态不为「已启用」的数据源，请选择已启用的数据源。", type: ToastType.warning });
              setSelectedDataSourceId(null);
              return;
            }
            if (!ds?.data_count || ds.data_count <= 0) {
              toast?.show({ message: "该数据源暂无数据，请先在数据资产中配置数据后再选择。", type: ToastType.warning });
              setSelectedDataSourceId(null);
              return;
            }
            setSelectedDataSourceId(ds.id);
          }}
          searchName={dataSourceSearchName}
          onSearchNameChange={setDataSourceSearchName}
          categoryFilter={dataSourceCategoryFilter}
          onCategoryFilterChange={setDataSourceCategoryFilter}
          onConfirm={() => {
            if (selectedDataSourceId) {
              const selected = dataSourceList.find((d) => d.id === selectedDataSourceId);
              if (selected && (selected.enable_status || "") === "enabled") {
                handleSelectDataSource(selected);
              }
            }
          }}
        />
      )}

      {/* 添加成员弹窗 */}
      {addMemberModalOpen && (
        <AddMemberModal
          open={addMemberModalOpen}
          onClose={() => setAddMemberModalOpen(false)}
          allUsers={allUsers}
          selectedUserIds={selectedUserIds}
          onToggleUser={handleToggleUser}
          onRemoveSelectedUser={handleRemoveSelectedUser}
          searchName={memberSearchInput}
          onSearchNameChange={setMemberSearchInput}
          onSearch={handleSearch}
          onSearchKeyPress={handleSearchKeyPress}
          roleFilter={memberRoleFilter}
          onRoleFilterChange={setMemberRoleFilter}
          paginatedUsers={paginatedUsers}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          selectedUsersDisplay={selectedUsersDisplay}
          onConfirm={handleConfirmAddMembers}
          taskManagers={formData.task_managers || []}
          onSmartRecommend={handleSmartRecommend}
          recommendLoading={recommendLoading}
          canSmartRecommend={!!selectedDataSource}
        />
      )}
    </div>
  );
};

// 步骤3: 标注配置（包含模板选择和标注配置）
const Step3Annotation = ({
  formData,
  updateFormData,
  templates,
  selectedDataSource,
  selectedCategory,
  onCategoryChange,
  readOnly = false,
  taskId = null,
  ensureTaskDraftSaved = null,
}) => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState(null);
  const [templateConfigModalOpen, setTemplateConfigModalOpen] = useState(false);
  const [selectedTemplateForConfig, setSelectedTemplateForConfig] = useState(null);
  const [templateConfig, setTemplateConfig] = useState("");
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptActionLoading, setPromptActionLoading] = useState(false);
  const [preAnnotatePrompt, setPreAnnotatePrompt] = useState("");
  const [selectableModelServices, setSelectableModelServices] = useState([]);
  const [llmModelOptions, setLlmModelOptions] = useState(FALLBACK_QWEN_MODEL_OPTIONS);
  const [llmModelsLoading, setLlmModelsLoading] = useState(false);
  const [llmModelsMeta, setLlmModelsMeta] = useState({ source: "fallback", error: null });
  const [testingSmallModelApi, setTestingSmallModelApi] = useState(false);
  const [inlineModelWizardOpen, setInlineModelWizardOpen] = useState(false);
  const [inlineModelWizardServiceId, setInlineModelWizardServiceId] = useState(null);
  const [startingModelServiceId, setStartingModelServiceId] = useState(null);
  const [stoppingModelServiceId, setStoppingModelServiceId] = useState(null);
  const [logModalService, setLogModalService] = useState(null);
  const [resolvedTaskId, setResolvedTaskId] = useState(taskId);

  React.useEffect(() => {
    setResolvedTaskId(taskId);
  }, [taskId]);
  const annotationImportZipInputRef = useRef(null);

  const importFormatOptions = useMemo(
    () => [
      { value: "native_json", label: "JSON/JSONL（原生格式）" },
      { value: "coco", label: "COCO" },
      { value: "yolo", label: "YOLO txt" },
      { value: "voc", label: "Pascal VOC" },
    ],
    [],
  );

  const handleAnnotationImportFileSelected = async (e) => {
    const file = e?.target?.files?.[0];
    if (!file) return;
    if (!taskId) {
      toast?.show({ message: "请先保存草稿后再上传标注文件", type: ToastType.warning });
      return;
    }
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.callApi("tasks-center-annotation-import-upload", {
        params: { pk: taskId },
        body: fd,
      });
      const payload = res?.response ?? res ?? {};
      updateFormData("import_zip_path", payload.import_zip_path ?? "");
      updateFormData("import_file_name", payload.file_name ?? file.name ?? "");
      toast?.show({ message: "标注文件上传成功", type: ToastType.success });
    } catch (err) {
      console.error("Failed to upload annotation import file:", err);
    } finally {
      // allow re-upload same file
      if (e?.target) e.target.value = "";
    }
  };

  // 数据源分类到模板类型的映射（根据需求更新）
  const categoryToTemplateGroups = {
    image: ["Computer Vision"],
    text: ["Natural Language Processing", "Conversational AI"],
    audio: ["Audio/Speech Processing", "Conversational AI"],
    video: ["Videos"],
    media: ["Computer Vision", "Audio/Speech Processing", "Videos"],
    table: ["Structured Data Parsing"],
    bim_model: ["BIM Model"],
    point_cloud: ["Point Cloud", "Custom Template"], // 点云优先走3D点阵分组，兼容保留自定义模板
  };

  // 模板类型的中文名称映射（包含所有10种类型）
  const templateGroupToChinese = {
    "Computer Vision": "计算机视觉",
    "Natural Language Processing": "自然语言处理",
    "Conversational AI": "对话式人工智能",
    Chat: "对话式人工智能",
    "Audio/Speech Processing": "音频/语音处理",
    "Structured Data Parsing": "结构化数据解析",
    Videos: "视频",
    "Ranking & Scoring": "排名评分",
    "Time Series Analysis": "时间序列分析",
    "Generative AI": "生成式人工智能",
    "BIM Model": "BIM模型",
    "Point Cloud": "3D点阵",
    "Custom Template": "自定义模板",
  };

  // 模板标题的中文映射（所有模板）
  const templateTitleToChinese = {
    // 计算机视觉
    "Image Classification": "图像分类",
    "Object Detection with Bounding Boxes": "目标检测（边界框）",
    "Semantic Segmentation with Polygons": "语义分割（多边形）",
    "Semantic Segmentation with Masks": "语义分割（掩码）",
    "Keypoint Labeling": "关键点标注",
    Keypoints: "关键点标注",
    "Visual Question Answering": "视觉问答",
    "Optical Character Recognition": "光学字符识别",
    "OCR Labeling for PDFs": "PDF光学字符识别",
    "Multi-page document annotation": "多页文档标注",
    "Inventory Tracking": "库存跟踪",
    "Image Captioning": "图像描述",
    "Visual Genome": "视觉基因组",
    "Medical Image Classification with Bounding Boxes": "医学图像分类（边界框）",

    // 自然语言处理
    "Text Classification": "文本分类",
    "Named Entity Recognition": "命名实体识别",
    "Question Answering": "问答",
    "Relation Extraction": "关系抽取",
    "Text Summarization": "文本摘要",
    "Machine Translation": "机器翻译",
    "Content Moderation": "内容审核",
    Taxonomy: "分类体系",

    // 对话式人工智能
    "Intent Classification and Slot Filling": "意图分类与槽填充",
    "Response Generation": "回复生成",
    "Response Selection": "回复选择",
    "Coreference Resolution & Entity Linking": "共指消解与实体链接",
    "Coreference Resolution and Entity Linking": "共指消解与实体链接",

    // 音频/语音处理
    "Automatic Speech Recognition": "自动语音识别",
    "Automatic Speech Recognition using Segments": "分段自动语音识别",
    "Speech Transcription": "语音转录",
    "Speaker Segmentation": "说话人分割",
    "Sound Event Detection": "声音事件检测",
    "Signal Quality Detection": "信号质量检测",
    "Intent Classification": "意图分类",
    "Conversational Analysis": "对话分析",

    // 视频
    "Video Classification": "视频分类",
    "Video Object Tracking": "视频目标跟踪",
    "Video Timeline Segmentation": "视频时间线分割",
    "Video Frame Classification": "视频帧分类",

    // 结构化数据解析
    "Tabular Data": "表格数据",
    "PDF Classification": "PDF分类",
    "HTML Entity Recognition": "HTML实体识别",
    "Freeform Metadata": "自由格式元数据",

    // 排名评分
    "Document Retrieval": "文档检索",
    "Content-based Image Retrieval": "基于内容的图像检索",
    "ASR Hypotheses Selection": "ASR假设选择",
    "Pairwise classification": "成对分类",
    "Pairwise regression": "成对回归",
    "Search Page Ranking": "搜索结果页面排名",
    "Text-to-Image Generation": "文本到图像生成",

    // 时间序列分析
    "Time Series Forecasting": "时间序列预测",
    "Signal Quality": "信号质量",
    "Outliers & Anomaly Detection": "异常值检测",
    "Change Point Detection": "变化点检测",
    "Activity Recognition": "活动识别",

    // 生成式人工智能
    "Visual Ranker": "视觉排序器",
    "Supervised Language Model Fine-tuning": "监督式语言模型微调",
    "LLM Response Grading": "LLM响应评分",
    "LLM Ranker": "LLM排序器",
    "Human Preference collection for RLHF": "RLHF人类偏好收集",
    "Chatbot Model Assessment": "聊天机器人模型评估",
    "visual-ranker": "视觉排序器",
    "supervised-llm": "监督式语言模型微调",
    "response-grading": "LLM响应评分",
    "llm-ranker": "LLM排序器",
    "human-feedback-collection": "RLHF人类偏好收集",
    "chatbot-assessment": "聊天机器人模型评估",

    // 对话评估
    "Chatbot Evaluation": "聊天机器人评估",
    "Evaluate Production Conversations for RLHF": "RLHF生产对话评估",
    "Red-Teaming in Chat": "聊天红队测试",
    "Fine-Tune an Agent with an LLM": "使用LLM微调智能体",
    "Fine-Tune an Agent without an LLM": "不使用LLM微调智能体",

    // 社区贡献
    "Two-Level Sentiment Analysis of X / Twitter posts": "X/Twitter帖子两级情感分析",
    "OCR Invoices Pre-NER BIO Format": "发票OCR预NER BIO格式",
    "NER Tagging for Invoices (BIO Format)": "发票NER标注（BIO格式）",
    "HTML NER Tagging": "HTML NER标注",
    "Breast Cancer Mammogram Classification": "乳腺癌乳腺X光片分类",
  };

  const normalizeTemplateKey = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  const normalizedTemplateTitleMap = Object.entries(templateTitleToChinese).reduce((acc, [key, value]) => {
    const normalizedKey = normalizeTemplateKey(key);
    if (normalizedKey) {
      acc[normalizedKey] = value;
    }
    return acc;
  }, {});

  // 根据选中的数据源分类获取可用的模板类型（数据源 API 返回 category 为英文 key）
  const getAvailableTemplateGroups = () => {
    if (!selectedDataSource || !selectedDataSource.category) {
      return [];
    }
    const dataStructure = String(selectedDataSource.data_structure || "").trim().toLowerCase();
    if (dataStructure === "bim_model") {
      return categoryToTemplateGroups.bim_model || [];
    }
    const categoryKey =
      typeof selectedDataSource.category === "string" &&
      ["image", "text", "audio", "video", "table", "point_cloud", "media"].includes(selectedDataSource.category)
        ? selectedDataSource.category
        : { 图像: "image", 文本: "text", 音频: "audio", 视频: "video", 表格: "table", 点云: "point_cloud", 媒体文件: "media" }[
            selectedDataSource.category
          ] || "image";
    return categoryToTemplateGroups[categoryKey] || [];
  };

  // 获取可用的模板类型列表（推荐的模板类型）
  const availableGroups = getAvailableTemplateGroups();

  // 模板类型配置（包含所有类型）
  const allTemplateCategories = [
    { value: "Computer Vision", label: "计算机视觉", group: "Computer Vision" },
    { value: "Natural Language Processing", label: "自然语言处理", group: "Natural Language Processing" },
    { value: "Conversational AI", label: "对话式人工智能", group: "Conversational AI" },
    { value: "Audio/Speech Processing", label: "音频/语音处理", group: "Audio/Speech Processing" },
    { value: "Videos", label: "视频", group: "Videos" },
    { value: "Structured Data Parsing", label: "结构化数据解析", group: "Structured Data Parsing" },
    { value: "Ranking & Scoring", label: "排名评分", group: "Ranking & Scoring" },
    { value: "Time Series Analysis", label: "时间序列分析", group: "Time Series Analysis" },
    { value: "Generative AI", label: "生成式人工智能", group: "Generative AI" },
    { value: "BIM Model", label: "BIM模型", group: "BIM Model" },
    { value: "Point Cloud", label: "3D点阵", group: "Point Cloud" },
    { value: "Custom Template", label: "自定义模板", group: "Custom Template" },
  ];

  // 获取所有模板类型，推荐的排在前面，其他类型也可见可以选择
  const getSortedTemplateCategories = () => {
    // 分离推荐的和其他类型
    const recommended = [];
    const others = [];

    allTemplateCategories.forEach((cat) => {
      if (cat.value === "Custom Template") {
        const isPointCloud =
          selectedDataSource?.category === "point_cloud" || selectedDataSource?.category === "点云";
        if (isPointCloud) {
          recommended.push(cat);
        } else {
          others.push(cat);
        }
      } else if (availableGroups.includes(cat.group)) {
        // 推荐的模板类型
        recommended.push(cat);
      } else {
        // 其他类型也可见可以选择
        others.push(cat);
      }
    });

    // 推荐的排在前面，其他的排在后面
    return [...recommended, ...others];
  };

  // 获取排序后的模板类型列表（用于下拉选项）
  const availableTemplateCategories = getSortedTemplateCategories();

  // 根据当前选中的模板类型过滤模板
  const getFilteredTemplates = (category) => {
    const categoryToFilter = category || selectedCategory;
    if (!categoryToFilter) return [];
    return templates.filter((t) => {
      // 支持多种group名称匹配
      if (categoryToFilter === "Computer Vision") {
        return t.group === "Computer Vision";
      } else if (categoryToFilter === "Natural Language Processing") {
        return t.group === "Natural Language Processing";
      } else if (categoryToFilter === "Audio/Speech Processing") {
        return t.group === "Audio/Speech Processing";
      } else if (categoryToFilter === "Conversational AI") {
        return t.group === "Conversational AI" || t.group === "Chat";
      } else if (categoryToFilter === "Chat") {
        return t.group === "Chat" || t.group === "Conversational AI";
      } else if (categoryToFilter === "Videos") {
        return t.group === "Videos";
      } else if (categoryToFilter === "Structured Data Parsing") {
        return t.group === "Structured Data Parsing";
      } else if (categoryToFilter === "Ranking & Scoring") {
        return t.group === "Ranking & Scoring";
      } else if (categoryToFilter === "Time Series Analysis") {
        return t.group === "Time Series Analysis";
      } else if (categoryToFilter === "Generative AI") {
        return t.group === "Generative AI";
      } else if (categoryToFilter === "BIM Model") {
        return t.group === "BIM Model";
      } else if (categoryToFilter === "Point Cloud") {
        return t.group === "Point Cloud";
      } else if (categoryToFilter === "Custom Template") {
        // 自定义模板：返回空数组，因为没有对应的模板
        return false;
      }
      return t.group === categoryToFilter;
    });
  };

  // 获取模板的中文名称
  const getTemplateChineseName = (template) => {
    const candidates = [
      template?.title,
      template?.name,
      template?.id,
      template?.template_id,
      template?.slug,
      template?.path,
    ].filter(Boolean);

    for (const key of candidates) {
      if (templateTitleToChinese[key]) return templateTitleToChinese[key];
      const normalizedMatch = normalizedTemplateTitleMap[normalizeTemplateKey(key)];
      if (normalizedMatch) return normalizedMatch;
    }

    return template?.title || template?.name || "";
  };

  // 获取选中的模板信息
  const getSelectedTemplate = () => {
    if (!formData.template_id) return null;
    const category = formData.template_category || selectedCategory;
    const templatesInCategory = getFilteredTemplates(category);
    return templatesInCategory.find((t) => formData.template_id === t.title || formData.template_id === t.name);
  };

  const selectedTemplate = getSelectedTemplate();

  // 处理模板类型下拉选择
  const handleCategoryChange = (newCategory) => {
    updateFormData("template_category", newCategory);
    onCategoryChange(newCategory);
    // 新配置任务：下拉选择后自动弹出窗口
    if (!formData.template_id) {
      setModalCategory(newCategory);
      setTemplateModalOpen(true);
    } else {
      // 已配置任务：下拉选择后弹出窗口
      setModalCategory(newCategory);
      setTemplateModalOpen(true);
    }
  };

  // 处理打开模板选择弹窗
  const handleOpenTemplateModal = () => {
    setModalCategory(formData.template_category || selectedCategory);
    // 如果已选择模板，需要找到对应的模板对象
    if (formData.template_id) {
      const selectedTemplate = templates.find(
        (t) => t.title === formData.template_id || t.name === formData.template_id
      );
      if (selectedTemplate) {
        // 如果已选择模板，打开配置弹窗而不是选择弹窗
        // 优先使用已保存的配置，如果没有则使用模板的原始配置
        const savedConfig = formData.label_config || "";
        const templateConfigXML = savedConfig || selectedTemplate.config || "";
        setSelectedTemplateForConfig(selectedTemplate);
        setTemplateConfig(templateConfigXML);
        setTemplateConfigModalOpen(true);
        return;
      }
    }
    // 如果没有选择模板，打开选择弹窗
    setTemplateModalOpen(true);
  };

  // 处理模板选择
  const handleSelectTemplate = (template) => {
    const templateKey = template.title || template.name;
    const templateDisplayName = getTemplateChineseName(template);
    const currentTemplateKey = formData.template_id || "";
    const isSwitchingTemplate = currentTemplateKey && currentTemplateKey !== templateKey;
    // 先保存选中的模板ID
    updateFormData("template_id", templateKey);
    updateFormData("template_name", templateDisplayName || templateKey || "");
    // 从模板选择弹窗里显式重新选择模板时，应始终加载模板当前最新配置。
    // 否则用户在“系统模板管理”中更新模板后，这里仍会复用旧的 formData.label_config，
    // 看起来像模板没有生效。
    const templateConfigXML = template.config || "";
    // 设置选中的模板和配置
    setSelectedTemplateForConfig(template);
    setTemplateConfig(templateConfigXML);
    // 关闭模板选择弹窗，打开模板配置弹窗
    setTemplateModalOpen(false);
    setTemplateConfigModalOpen(true);
  };

  // 处理模板配置更新
  const handleTemplateConfigUpdate = (config) => {
    setTemplateConfig(config);
  };

  // 从XML配置中提取标签
  const extractLabelsFromConfig = (configXML) => {
    if (!configXML || !configXML.trim()) {
      return [];
    }

    try {
      const parser = new DOMParser();
      const xml = parser.parseFromString(configXML, "text/xml");
      const labels = [];

      // 查找所有Label元素
      const labelElements = xml.querySelectorAll("Label");
      labelElements.forEach((labelElem) => {
        const value = labelElem.getAttribute("value");
        if (value) {
          labels.push({
            value,
            background: labelElem.getAttribute("background") || "",
          });
        }
      });

      // 查找所有Choice元素
      const choiceElements = xml.querySelectorAll("Choice");
      choiceElements.forEach((choiceElem) => {
        const value = choiceElem.getAttribute("value");
        if (value) {
          labels.push({
            value,
            background: "", // Choice通常没有背景色
          });
        }
      });

      return labels;
    } catch (error) {
      console.error("Failed to extract labels from config:", error);
      return [];
    }
  };

  // 处理模板配置保存
  const handleTemplateConfigSave = async (configToSave = null) => {
    try {
      // 使用传入的配置或当前的templateConfig
      const config = configToSave || templateConfig;
      // 将配置保存到formData
      updateFormData("label_config", config);
      // 从配置中提取标签并更新formData.labels
      if (config) {
        const extractedLabels = extractLabelsFromConfig(config);
        if (extractedLabels.length > 0) {
          updateFormData("labels", extractedLabels);
        }
      }
      return true;
    } catch (error) {
      console.error("Failed to save template config:", error);
      return error;
    }
  };

  // 处理模板配置取消
  const handleTemplateConfigCancel = () => {
    setTemplateConfigModalOpen(false);
    setSelectedTemplateForConfig(null);
    setTemplateConfig("");
  };

  // 同步formData中的template_category到selectedCategory
  React.useEffect(() => {
    if (formData.template_category && formData.template_category !== selectedCategory) {
      onCategoryChange(formData.template_category);
    }
  }, [formData.template_category]);

  // 初始化：根据数据源分类推荐模板类型，默认选择到可选范围第1个
  React.useEffect(() => {
    const availableGroups = getAvailableTemplateGroups();

    if (selectedDataSource && availableGroups.length > 0 && !formData.template_id) {
      const firstRecommended = availableGroups[0];
      const currentCategory = formData.template_category;
      if (!currentCategory || !availableGroups.includes(currentCategory)) {
        if (firstRecommended) {
          onCategoryChange(firstRecommended);
          updateFormData("template_category", firstRecommended);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDataSource?.id, selectedDataSource?.category]);

  // 获取下拉选项
  const categoryOptions = availableTemplateCategories.map((cat) => ({
    value: cat.value,
    label: cat.label,
    disabled: false,
  }));

  const loadSelectableModelServices = React.useCallback(async () => {
    try {
      const pk = resolvedTaskId ? String(resolvedTaskId) : null;
      const response = await api.callApi("model-services-selectable", {
        params: pk ? { project_id: pk } : {},
        suppressError: true,
      });
      const data = response?.response || response || [];
      setSelectableModelServices(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load selectable model services:", error);
      setSelectableModelServices([]);
    }
  }, [api, resolvedTaskId]);

  const loadPreannotationLlmModels = React.useCallback(async (refresh = false) => {
    setLlmModelsLoading(true);
    try {
      const response = await api.callApi("tasks-center-preannotation-llm-models", {
        params: refresh ? { refresh: "1" } : {},
        suppressError: true,
      });
      const payload = response?.response || response || {};
      const models = Array.isArray(payload.models) ? payload.models : [];
      if (models.length) {
        setLlmModelOptions(models);
      } else {
        setLlmModelOptions(FALLBACK_QWEN_MODEL_OPTIONS);
      }
      setLlmModelsMeta({
        source: payload.source || "fallback",
        error: payload.error || null,
      });
    } catch (error) {
      console.error("Failed to load DashScope LLM models:", error);
      setLlmModelOptions(FALLBACK_QWEN_MODEL_OPTIONS);
      setLlmModelsMeta({ source: "fallback", error: "拉取模型列表失败，已使用内置兜底列表" });
    } finally {
      setLlmModelsLoading(false);
    }
  }, [api]);

  React.useEffect(() => {
    if (formData.preannotation_enabled && formData.preannotation_llm_enabled !== false) {
      loadPreannotationLlmModels(false);
    }
  }, [formData.preannotation_enabled, formData.preannotation_llm_enabled, loadPreannotationLlmModels]);

  React.useEffect(() => {
    if (formData.preannotation_enabled && formData.preannotation_small_model_enabled) {
      loadSelectableModelServices();
    }
  }, [formData.preannotation_enabled, formData.preannotation_small_model_enabled, loadSelectableModelServices]);

  React.useEffect(() => {
    if (!(formData.preannotation_enabled && formData.preannotation_small_model_enabled)) return undefined;
    const timer = window.setInterval(() => {
      loadSelectableModelServices();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [formData.preannotation_enabled, formData.preannotation_small_model_enabled, loadSelectableModelServices]);

  React.useEffect(() => {
    if (!formData.preannotation_small_model_enabled) return;
    const serviceId = formData.preannotation_small_model_service_id;
    if (!serviceId) return;
    const selected = (selectableModelServices || []).find((item) => String(item.id) === String(serviceId));
    if (!selected) return;
    const latestApiUrl = (selected.api_url || "").trim();
    if (latestApiUrl && (formData.preannotation_small_model_api_url || "").trim() !== latestApiUrl) {
      updateFormData("preannotation_small_model_api_url", latestApiUrl);
    }
    if (formData.preannotation_small_model_service_shared !== !!selected.is_shared) {
      updateFormData("preannotation_small_model_service_shared", !!selected.is_shared);
    }
  }, [
    formData.preannotation_small_model_enabled,
    formData.preannotation_small_model_service_id,
    formData.preannotation_small_model_api_url,
    formData.preannotation_small_model_service_shared,
    selectableModelServices,
  ]);

  const smallModelOptions = [
    ...(selectableModelServices || []).map((item) => ({
      value: item.id,
      label: formatServiceOptionLabel(item),
    })),
    { value: SMALL_MODEL_CREATE_NEW_VALUE, label: "新建预标注模型服务…" },
    { value: SMALL_MODEL_MANUAL_VALUE, label: "手工输入 API" },
  ];

  const llmModelOptionsWithSelection = useMemo(() => {
    const options = [...(llmModelOptions || [])];
    const current = formData.preannotation_model;
    if (current && !options.some((item) => item.value === current)) {
      options.unshift({
        value: current,
        label: `${current}（不在最新列表）`,
        group: "当前已选",
      });
    }
    return options;
  }, [llmModelOptions, formData.preannotation_model]);

  const isManualSmallModelInput =
    !formData.preannotation_small_model_service_id ||
    String(formData.preannotation_small_model_service_id) === SMALL_MODEL_MANUAL_VALUE;
  const smallModelSelectValue = isManualSmallModelInput
    ? SMALL_MODEL_MANUAL_VALUE
    : formData.preannotation_small_model_service_id;

  const handleSelectSmallModelService = async (serviceId) => {
    if (String(serviceId) === SMALL_MODEL_MANUAL_VALUE) {
      updateFormData("preannotation_small_model_service_id", null);
      updateFormData("preannotation_small_model_service_shared", false);
      return;
    }
    if (String(serviceId) === SMALL_MODEL_CREATE_NEW_VALUE) {
      let pk = resolvedTaskId;
      if (!pk && typeof ensureTaskDraftSaved === "function") {
        try {
          pk = await ensureTaskDraftSaved();
          if (pk) setResolvedTaskId(pk);
        } catch (e) {
          toast?.show({ message: "请先保存任务草稿后再新建模型服务", type: ToastType.warning });
          return;
        }
      }
      if (!pk) {
        toast?.show({ message: "请先保存任务草稿后再新建模型服务", type: ToastType.warning });
        return;
      }
      setInlineModelWizardServiceId(null);
      setInlineModelWizardOpen(true);
      return;
    }

    const selected = (selectableModelServices || []).find((item) => String(item.id) === String(serviceId));
    updateFormData("preannotation_small_model_service_id", selected?.id ?? serviceId);
    updateFormData("preannotation_small_model_service_shared", !!selected?.is_shared);
    if (selected?.api_url) {
      updateFormData("preannotation_small_model_api_url", selected.api_url);
    }
  };

  const handleStartSelectedModelService = async () => {
    const serviceId = formData.preannotation_small_model_service_id;
    if (!serviceId) return;
    setStartingModelServiceId(serviceId);
    try {
      const response = await api.callApi("model-services-start", {
        params: { pk: serviceId },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (data.api_url) {
        updateFormData("preannotation_small_model_api_url", data.api_url);
      }
      toast?.show({ message: data.message || "已发起启动", type: ToastType.success });
      await loadSelectableModelServices();
    } catch (error) {
      console.error("Failed to start model service:", error);
      toast?.show({ message: "启动模型服务失败", type: ToastType.error });
    } finally {
      setStartingModelServiceId(null);
    }
  };

  const handleInlineModelServiceCreated = (service) => {
    if (!service?.id) return;
    updateFormData("preannotation_small_model_service_id", service.id);
    updateFormData("preannotation_small_model_service_shared", !!service.is_shared);
    if (service.api_url) {
      updateFormData("preannotation_small_model_api_url", service.api_url);
    }
    loadSelectableModelServices();
  };

  const selectedSmallModelService = (selectableModelServices || []).find(
    (item) => String(item.id) === String(formData.preannotation_small_model_service_id),
  );
  const selectedServiceNeedsStart = selectedSmallModelService
    && selectedSmallModelService.service_status !== "running"
    && selectedSmallModelService.service_status !== "starting"
    && !isManualSmallModelInput;

  const selectedServiceIsActive = selectedSmallModelService
    && (selectedSmallModelService.service_status === "running"
      || selectedSmallModelService.service_status === "starting");

  const canEditSelectedTaskService = Boolean(
    selectedSmallModelService
    && resolvedTaskId
    && !isManualSmallModelInput,
  );

  const handleStopSelectedModelService = async () => {
    const serviceId = formData.preannotation_small_model_service_id;
    if (!serviceId) return;
    setStoppingModelServiceId(serviceId);
    try {
      const response = await api.callApi("model-services-stop", {
        params: { pk: serviceId },
        suppressError: true,
      });
      const data = response?.response || response || {};
      toast?.show({ message: data.message || "模型服务已停止", type: ToastType.success });
      await loadSelectableModelServices();
    } catch (error) {
      console.error("Failed to stop model service:", error);
      toast?.show({ message: "停止模型服务失败", type: ToastType.error });
    } finally {
      setStoppingModelServiceId(null);
    }
  };

  const handleOpenEditSelectedModelService = () => {
    if (!canEditSelectedTaskService) return;
    setInlineModelWizardServiceId(formData.preannotation_small_model_service_id);
    setInlineModelWizardOpen(true);
  };

  const handleInlineModelServiceUpdated = (service) => {
    handleInlineModelServiceCreated(service);
    setInlineModelWizardServiceId(null);
  };

  const handleTestSmallModelApi = async () => {
    const apiUrl = (formData.preannotation_small_model_api_url || "").trim();
    if (!apiUrl) {
      toast?.show({ message: "请先填写专项 AI 模型 API 地址", type: ToastType.warning });
      return;
    }
    setTestingSmallModelApi(true);
    try {
      const response = await api.callApi("model-services-test-connection", {
        body: { api_url: apiUrl },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (data.ok) {
        toast?.show({ message: data.message || "接口可访问", type: ToastType.success });
      } else {
        toast?.show({ message: data.message || "接口不可访问", type: ToastType.warning });
      }
    } catch (error) {
      console.error("Failed to test small model api:", error);
      toast?.show({ message: "接口测试失败", type: ToastType.error });
    } finally {
      setTestingSmallModelApi(false);
    }
  };

  // 获取当前选中的模板类型中文名称
  const getCurrentCategoryLabel = () => {
    const category = formData.template_category || selectedCategory;
    const cat = allTemplateCategories.find((c) => c.value === category);
    return cat ? cat.label : category;
  };

  const canGeneratePrompt = Boolean(
    (selectedTemplate || formData.template_id) &&
      formData.preannotation_enabled &&
      (
        ((formData.preannotation_llm_enabled !== false) && formData.preannotation_model) ||
        (formData.preannotation_small_model_enabled && (
          (formData.preannotation_small_model_api_url || "").trim()
          || formData.preannotation_small_model_service_id
        ))
      ) &&
      !readOnly,
  );

  const resolveTaskPk = async () => {
    if (taskId) {
      return taskId;
    }
    if (typeof ensureTaskDraftSaved === "function") {
      return ensureTaskDraftSaved();
    }
    return null;
  };

  const callPreAnnotatePromptApiWithFallback = async ({ action, body = null, pk }) => {
    const taskPk = pk ?? taskId;
    if (!taskPk) {
      throw new Error("请先保存任务后再生成提示词");
    }
    const isGenerate = action === "generate";
    const isUpdate = action === "update";
    const methodName = isGenerate
      ? "tasks-center-preannotation-prompt-generate"
      : isUpdate
        ? "tasks-center-preannotation-prompt-update"
        : "tasks-center-preannotation-prompt-retrieve";

    try {
      // 优先走 API 映射（正常路径）
      return await api.callApi(methodName, {
        params: { pk: taskPk },
        ...((isGenerate || isUpdate) ? { body } : {}),
      });
    } catch (error) {
      const message = error?.message || "";
      // API 单例在热更新下不会重建，新增 method 可能暂时不可见，这里兜底直接请求 URL
      if (!message.includes("Method") || !message.includes("not found")) {
        throw error;
      }

      const base = window.APP_SETTINGS?.hostname || "";
      const url = `${base}/api/tasks-center/config/${taskPk}/preannotation-prompt/${isGenerate ? "generate/" : ""}`;
      const response = await fetch(url, {
        method: isGenerate ? "POST" : isUpdate ? "PATCH" : "GET",
        headers: (isGenerate || isUpdate) ? { "Content-Type": "application/json" } : undefined,
        credentials: "same-origin",
        ...((isGenerate || isUpdate) ? { body: JSON.stringify(body || {}) } : {}),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status})`);
      }
      return data;
    }
  };

  const handleOpenGeneratePromptModal = async () => {
    setPromptActionLoading(true);
    try {
      const taskPk = await resolveTaskPk();
      if (!taskPk) {
        toast?.show({ message: "请先保存任务后再生成提示词", type: ToastType.warning });
        return;
      }
      setPromptLoading(true);
      setPromptModalOpen(true);
      const response = await callPreAnnotatePromptApiWithFallback({
        action: "retrieve",
        pk: taskPk,
      });
      const data = response?.response || response || {};
      setPreAnnotatePrompt(data.pre_annotate_system_prompt || "");
    } catch (error) {
      console.error("Failed to load pre-annotate prompt:", error);
      setPreAnnotatePrompt("");
      setPromptModalOpen(false);
    } finally {
      setPromptLoading(false);
      setPromptActionLoading(false);
    }
  };

  const handleSmartGeneratePreAnnotatePrompt = async () => {
    const taskPk = await resolveTaskPk();
    if (!taskPk) {
      throw new Error("请先保存任务后再生成提示词");
    }
    const response = await callPreAnnotatePromptApiWithFallback({
      action: "generate",
      pk: taskPk,
      body: {
        preannotation_enabled: formData.preannotation_enabled,
        preannotation_model: formData.preannotation_model,
        preannotation_llm_enabled: formData.preannotation_llm_enabled,
        preannotation_small_model_enabled: formData.preannotation_small_model_enabled,
        preannotation_small_model_service_id: formData.preannotation_small_model_service_id,
        preannotation_small_model_api_url: formData.preannotation_small_model_api_url,
        label_config: formData.label_config || "",
      },
    });
    const data = response?.response || response || {};
    const generatedPrompt = data.pre_annotate_system_prompt || "";
    setPreAnnotatePrompt(generatedPrompt);
    return generatedPrompt;
  };

  const handleSavePreAnnotatePrompt = async (newPromptText) => {
    let taskPk;
    try {
      taskPk = await resolveTaskPk();
    } catch (error) {
      console.error("Failed to resolve task pk for prompt save:", error);
      return false;
    }
    if (!taskPk) {
      toast?.show({ message: "请先保存任务后再保存提示词", type: ToastType.warning });
      return false;
    }
    try {
      const response = await callPreAnnotatePromptApiWithFallback({
        action: "update",
        pk: taskPk,
        body: { pre_annotate_system_prompt: newPromptText ?? "" },
      });
      const data = response?.response || response || {};
      setPreAnnotatePrompt(data.pre_annotate_system_prompt || newPromptText || "");
      toast?.show({ message: data.message || "预标注提示词保存成功", type: ToastType.success });
      setPromptModalOpen(false);
      return true;
    } catch (error) {
      console.error("Failed to save pre-annotate prompt:", error);
      return false;
    }
  };

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      {/* 1. 模板选择 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 模板选择</div>
        <div className={cn("task-config-wizard").elem("template-selector-new").toClassName()}>
          <div className={cn("task-config-wizard").elem("template-form-row").toClassName()}>
            <label>
              模板类型 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
            </label>
            <Select
              value={formData.template_category || selectedCategory}
              onChange={handleCategoryChange}
              options={categoryOptions}
              placeholder="请选择模板类型"
              className={cn("task-config-wizard").elem("select-standard").toClassName()}
              triggerClassName={cn("task-config-wizard").elem("template-select-trigger").toClassName()}
              disabled={readOnly}
            />
          </div>

          <div className={cn("task-config-wizard").elem("template-form-row").toClassName()}>
            <label>
              已选择模板 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
            </label>
            <div className={cn("task-config-wizard").elem("template-selected-container").toClassName()}>
              <button
                type="button"
                className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()}`}
                onClick={handleOpenTemplateModal}
              >
                {selectedTemplate ? getTemplateChineseName(selectedTemplate) : "请选择模板"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 预标注配置（AI辅助） */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 预标注配置（AI辅助）</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.preannotation_enabled}
              onChange={(e) => updateFormData("preannotation_enabled", e.target.checked)}
              disabled={readOnly}
            />{" "}
            开启预标注
          </label>
        </div>
        {formData.preannotation_enabled && (
          <>
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                模型来源 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
              </label>
              <div style={{ display: "flex", gap: 16 }}>
                <label>
                  <input
                    type="checkbox"
                    checked={formData.preannotation_llm_enabled !== false}
                    onChange={(e) => updateFormData("preannotation_llm_enabled", e.target.checked)}
                    disabled={readOnly}
                  />{" "}
                  大模型 API
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!formData.preannotation_small_model_enabled}
                    onChange={(e) => updateFormData("preannotation_small_model_enabled", e.target.checked)}
                    disabled={readOnly}
                  />{" "}
                  专项 AI 模型
                </label>
              </div>
            </div>
            {(formData.preannotation_llm_enabled !== false) && (
              <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
                <label>
                  大模型 API <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
                </label>
                <div className={cn("task-config-wizard").elem("preannotate-inline-row").toClassName()}>
                  <div className={cn("task-config-wizard").elem("preannotate-inline-input").toClassName()}>
                    <Select
                      value={formData.preannotation_model}
                      onChange={(value) => updateFormData("preannotation_model", value)}
                      options={llmModelOptionsWithSelection}
                      placeholder={llmModelsLoading ? "正在拉取可用模型…" : "请选择预标注模型"}
                      className={cn("task-config-wizard").elem("select-standard").toClassName()}
                      triggerClassName={cn("task-config-wizard").elem("template-select-trigger").toClassName()}
                      disabled={readOnly || llmModelsLoading}
                    />
                  </div>
                  <button
                    type="button"
                    className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()} ${cn("task-config-wizard").elem("preannotate-inline-action-btn").toClassName()}`}
                    onClick={() => loadPreannotationLlmModels(true)}
                    disabled={readOnly || llmModelsLoading}
                    title="从 DashScope 重新拉取当前账号可用模型"
                  >
                    {llmModelsLoading ? "刷新中…" : "刷新模型"}
                  </button>
                  <button
                    type="button"
                    className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()} ${cn("task-config-wizard").elem("preannotate-inline-action-btn").toClassName()}`}
                    onClick={handleOpenGeneratePromptModal}
                    disabled={!canGeneratePrompt || promptActionLoading}
                  >
                    {promptActionLoading ? "准备中…" : "生成提示词"}
                  </button>
                </div>
                <div style={{ color: "#666", marginTop: 6, fontSize: 12 }}>
                  {llmModelsMeta.source === "dashscope_api"
                    ? "模型列表来自 DashScope 在线查询（已过滤预标注相关千问模型）"
                    : "模型列表为内置兜底；请配置 DASHSCOPE_API_KEY 后点击「刷新模型」"}
                  {llmModelsMeta.error ? `；${llmModelsMeta.error}` : ""}
                  {formData.preannotation_model
                    && !llmModelOptions.some((item) => item.value === formData.preannotation_model)
                    && `；当前选中「${formData.preannotation_model}」不在最新列表中，建议重新选择`}
                </div>
              </div>
            )}
            {formData.preannotation_small_model_enabled && (
              <>
                <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
                  <label>专项 AI 模型服务</label>
                  <Select
                    value={smallModelSelectValue}
                    onChange={handleSelectSmallModelService}
                    options={smallModelOptions}
                    placeholder="请选择、新建或手工输入"
                    className={cn("task-config-wizard").elem("select-standard").toClassName()}
                    triggerClassName={cn("task-config-wizard").elem("template-select-trigger").toClassName()}
                    disabled={readOnly}
                  />
                  {!isManualSmallModelInput && (
                    <div style={{ color: "#666", marginTop: 6, fontSize: 12 }}>
                      {formData.preannotation_small_model_service_shared
                        ? "已选共享服务：无任务需要预标注时将自动停服"
                        : "已选本任务服务：预标注结束后将自动停服"}
                      {selectedSmallModelService?.service_status
                        ? `（${SERVICE_STATUS_LABELS[selectedSmallModelService.service_status] || selectedSmallModelService.service_status}`
                        : ""}
                      {selectedSmallModelService?.startup_phase
                        ? ` / ${MODEL_STARTUP_PHASE_LABELS[selectedSmallModelService.startup_phase] || selectedSmallModelService.startup_phase}`
                        : ""}
                      {selectedSmallModelService?.service_status ? "）" : ""}
                      {!selectedSmallModelService?.api_url && "；任务启动时将自动启动服务，预训练权重在首次推理时按需下载"}
                    </div>
                  )}
                  {!readOnly && !isManualSmallModelInput && (
                    <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {canEditSelectedTaskService && (
                        <button
                          type="button"
                          className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()}`}
                          onClick={handleOpenEditSelectedModelService}
                        >
                          编辑服务配置
                        </button>
                      )}
                      {selectedServiceNeedsStart && (
                        <button
                          type="button"
                          className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()}`}
                          onClick={handleStartSelectedModelService}
                          disabled={startingModelServiceId === formData.preannotation_small_model_service_id}
                        >
                          {startingModelServiceId === formData.preannotation_small_model_service_id ? "启动中…" : "启动服务"}
                        </button>
                      )}
                      {selectedServiceIsActive && (
                        <button
                          type="button"
                          className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()}`}
                          onClick={handleStopSelectedModelService}
                          disabled={stoppingModelServiceId === formData.preannotation_small_model_service_id}
                        >
                          {stoppingModelServiceId === formData.preannotation_small_model_service_id ? "停止中…" : "停止服务"}
                        </button>
                      )}
                      {!isManualSmallModelInput && formData.preannotation_small_model_service_id && (
                        <button
                          type="button"
                          className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()}`}
                          onClick={() => setLogModalService({
                            id: formData.preannotation_small_model_service_id,
                            name: selectedSmallModelService?.name,
                          })}
                        >
                          查看启动日志
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
                  <label>
                    API地址 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
                  </label>
                  <div className={cn("task-config-wizard").elem("preannotate-inline-row").toClassName()}>
                    <input
                      type="text"
                      value={formData.preannotation_small_model_api_url || ""}
                      onChange={(e) => updateFormData("preannotation_small_model_api_url", e.target.value)}
                      className={`${cn("task-config-wizard").elem("input-standard").toClassName()} ${cn("task-config-wizard").elem("preannotate-inline-input").toClassName()}`}
                      disabled={readOnly || !isManualSmallModelInput}
                      placeholder={isManualSmallModelInput ? "例如: http://127.0.0.1:9091" : "已自动同步本地模型服务地址"}
                    />
                    <button
                      type="button"
                      className={`${cn("task-config-wizard").elem("template-selected-tag").toClassName()} ${cn("task-config-wizard").elem("template-action-btn").toClassName()} ${cn("task-config-wizard").elem("preannotate-inline-action-btn").toClassName()}`}
                      onClick={handleTestSmallModelApi}
                      disabled={readOnly || testingSmallModelApi}
                    >
                      {testingSmallModelApi ? "测试中..." : "测试接口"}
                    </button>
                  </div>
                </div>
              </>
            )}
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                <input
                  type="checkbox"
                  checked={!!formData.confidence_threshold_enabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateFormData("confidence_threshold_enabled", checked);
                    if (checked) {
                      if (formData.confidence_threshold === "" || formData.confidence_threshold == null) {
                        updateFormData("confidence_threshold", 50);
                      }
                    } else {
                      updateFormData("confidence_threshold", null);
                    }
                  }}
                  disabled={readOnly}
                />{" "}
                启用置信度阈值
              </label>
              <div style={{ color: "#666", marginTop: 6, fontSize: 12 }}>
                用于过滤低置信度预测结果；检测/分类类模型建议开启，pdf2md 等转换类通常无需配置
              </div>
            </div>
            {formData.confidence_threshold_enabled && (
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                置信度阈值(%)
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 12, width: "100%" }}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={formData.confidence_threshold ?? 50}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      updateFormData("confidence_threshold", "");
                      return;
                    }
                    const next = Number(raw);
                    updateFormData("confidence_threshold", Number.isNaN(next) ? "" : next);
                  }}
                  className={cn("task-config-wizard").elem("input-standard").toClassName()}
                  disabled={readOnly}
                  placeholder="0-100，推荐 50"
                  style={{ flex: 1 }}
                />
                <span style={{ color: "#666", whiteSpace: "nowrap" }}>
                  用于过滤低置信度预测结果
                </span>
              </div>
            </div>
            )}
          </>
        )}
      </div>

      <TaskInlineModelServiceWizard
        open={inlineModelWizardOpen}
        onClose={() => {
          setInlineModelWizardOpen(false);
          setInlineModelWizardServiceId(null);
        }}
        taskId={resolvedTaskId}
        serviceId={inlineModelWizardServiceId}
        templateCategory={formData.template_category || selectedCategory}
        labelConfig={formData.label_config || ""}
        onCreated={handleInlineModelServiceCreated}
        onUpdated={handleInlineModelServiceUpdated}
      />

      <ModelServiceLogModal
        open={Boolean(logModalService?.id)}
        onClose={() => setLogModalService(null)}
        serviceId={logModalService?.id}
        serviceName={logModalService?.name}
      />

      {/* 3. 已有标注导入 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 已有标注导入</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={!!formData.import_enabled}
              onChange={(e) => updateFormData("import_enabled", e.target.checked)}
              disabled={readOnly}
            />{" "}
            导入
          </label>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
            标注文件格式需要与当前标注任务的标注模板一致；不一致会在启动时失败并记录失败原因。
          </div>
        </div>

        {formData.import_enabled && (
          <>
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>标注文件来源</label>
              <Select
                value={formData.import_source || "auto_scan"}
                onChange={(value) => updateFormData("import_source", value)}
                options={[
                  { value: "auto_scan", label: "同目录自动扫描（默认）" },
                  { value: "zip_upload", label: "上传压缩包（启动时解压解析）" },
                ]}
                className={cn("task-config-wizard").elem("select-standard").toClassName()}
                triggerClassName={cn("task-config-wizard").elem("template-select-trigger").toClassName()}
                disabled={readOnly}
              />
              {(formData.import_source || "auto_scan") === "auto_scan" ? (
                <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                  默认从与媒体文件同目录扫描标注文件（如 YOLO 同名 txt、VOC 同名 xml、COCO 的 annotations.json 等）。
                </div>
              ) : null}
            </div>

            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>导入格式</label>
              <Select
                value={formData.import_format}
                onChange={(value) => updateFormData("import_format", value)}
                options={importFormatOptions}
                placeholder="请选择导入格式"
                className={cn("task-config-wizard").elem("select-standard").toClassName()}
                triggerClassName={cn("task-config-wizard").elem("template-select-trigger").toClassName()}
                disabled={readOnly}
              />
            </div>

            {(formData.import_source || "auto_scan") === "zip_upload" ? (
              <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
                <label>
                  标注压缩包（zip） <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
                </label>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    width: "100%",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <input
                      ref={annotationImportZipInputRef}
                      type="file"
                      accept=".zip,application/zip"
                      onChange={handleAnnotationImportFileSelected}
                      disabled={readOnly || !taskId}
                      style={{
                        position: "absolute",
                        width: 1,
                        height: 1,
                        padding: 0,
                        margin: -1,
                        overflow: "hidden",
                        clip: "rect(0,0,0,0)",
                        whiteSpace: "nowrap",
                        border: 0,
                      }}
                      aria-label="选择标注压缩包 zip 文件"
                    />
                    <Button
                      type="button"
                      size="small"
                      look="outlined"
                      onClick={() => annotationImportZipInputRef.current?.click()}
                      disabled={readOnly || !taskId}
                    >
                      {formData.import_file_name ? "重新选择压缩包" : "选择压缩包"}
                    </Button>
                    <span
                      style={{
                        color: formData.import_file_name ? "#333" : "#888",
                        whiteSpace: "normal",
                        wordBreak: "break-all",
                        lineHeight: 1.4,
                        flex: "1 1 200px",
                      }}
                    >
                      {formData.import_file_name
                        ? `已选择：${formData.import_file_name}`
                        : "尚未选择文件（上传成功后请点击「保存」写入任务配置）"}
                    </span>
                  </div>
                </div>
                {!taskId && (
                  <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                    提示：首次创建任务请先“保存草稿”，再上传标注文件。
                  </div>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>


      {/* 模板选择弹窗 */}
      {templateModalOpen && (
        <TemplateSelectModal
          open={templateModalOpen}
          onClose={() => setTemplateModalOpen(false)}
          templates={templates}
          category={modalCategory || formData.template_category || selectedCategory}
          selectedTemplateId={formData.template_id}
          onSelect={handleSelectTemplate}
          templateGroupToChinese={templateGroupToChinese}
          templateTitleToChinese={templateTitleToChinese}
          getFilteredTemplates={getFilteredTemplates}
        />
      )}

      {/* 模板配置弹窗 */}
      {templateConfigModalOpen && selectedTemplateForConfig && (
        <TemplateConfigModal
          open={templateConfigModalOpen}
          onClose={handleTemplateConfigCancel}
          template={selectedTemplateForConfig}
          getTemplateChineseName={getTemplateChineseName}
          initialConfig={templateConfig}
          onUpdate={handleTemplateConfigUpdate}
          onSave={handleTemplateConfigSave}
          selectedDataSource={selectedDataSource}
          formData={formData}
          api={api}
          readOnly={readOnly}
        />
      )}

      {promptModalOpen && (
        <PreAnnotatePromptModal
          open={promptModalOpen}
          loading={promptLoading}
          promptText={preAnnotatePrompt}
          readOnly={readOnly}
          onSmartGenerate={handleSmartGeneratePreAnnotatePrompt}
          onSave={handleSavePreAnnotatePrompt}
          onClose={() => setPromptModalOpen(false)}
        />
      )}

    </div>
  );
};

// 步骤4: 质量配置（合并原"质检配置"和"审核配置"两个步骤）
// 需求变更：专家质检相关操作和展示先隐藏，后续可恢复
const EXPERT_QUALITY_VISIBLE = false;
// 临时设计：隐藏「质量权重配置」（标记为X），恢复展示时改为 true
const QUALITY_WEIGHT_VISIBLE = false;
// 临时设计：隐藏「质检完成条件」（标记为X），与其他配置存在重叠
const QUALITY_CHECK_COMPLETION_VISIBLE = false;
// 临时设计：隐藏「标注员基准评估」，暂时不支持配置，不生效
const BENCHMARK_ASSESSMENT_VISIBLE = false;
// 临时设计：隐藏「低质量任务处理 - 标记为整改中」选项
const LOW_QUALITY_MARK_VISIBLE = false;
// 临时设计：隐藏「低质量任务处理 - 自动分配额外标注员重新标注」选项
const LOW_QUALITY_REASSIGN_VISIBLE = false;
// 临时设计：隐藏「计算标注一致性」配置项
const CONSISTENCY_CONFIG_VISIBLE = false;
// 临时设计：隐藏「质检辅助参考 - 显示数据标准参考示例」选项
const STANDARD_REF_VISIBLE = false;
// 临时设计：隐藏「6. 质检辅助参考」整个配置项
const QUALITY_AUX_REFERENCE_VISIBLE = false;
const Step4QualityCheck = ({ formData, updateFormData, datasets, api, readOnly = false }) => {
  const toast = useToast();
  // 标注重叠配置：可选标注员数量上限
  const annotatorCount = (formData.task_members || []).filter(
    (m) => m.role === "标注员" || m.role === "annotator"
  ).length;
  const maxAnnotatorSelect = Math.min(3, Math.max(1, annotatorCount));
  const annotatorCountOptions = useMemo(() => {
    const opts = [1, 2, 3].filter((n) => n <= maxAnnotatorSelect).map((n) => ({ value: n, label: `${n}人` }));
    return opts.length > 0 ? opts : [{ value: 1, label: "1人（请先添加标注员）" }];
  }, [maxAnnotatorSelect]);

  const [addExpertModalOpen, setAddExpertModalOpen] = useState(false);
  const [expertList, setExpertList] = useState([]);
  const [expertSearchInput, setExpertSearchInput] = useState("");
  const [expertSearchName, setExpertSearchName] = useState("");
  const [expertSelectedIds, setExpertSelectedIds] = useState([]);
  const [expertSelectedTagValues, setExpertSelectedTagValues] = useState([]);
  const [expertCurrentPage, setExpertCurrentPage] = useState(1);
  const [expertTotalPages, setExpertTotalPages] = useState(1);
  const [expertListLoading, setExpertListLoading] = useState(false);
  const expertPageSize = 10;

  // 打开“添加专家”弹窗时拉取专家列表（仅 专家 角色，与步骤2添加成员一致）
  const loadExperts = React.useCallback(
    async (search = "") => {
      if (!api) return;
      setExpertListLoading(true);
      try {
        const params = { for_task_members: "true", role_code: "expert" };
        if (search) params.search = search;
        const res = await api.callApi("users", { params });
        const data = res?.response || res || {};
        const list = Array.isArray(data) ? data : data.results || [];
        setExpertList(list);
      } catch (err) {
        console.error("Failed to load experts:", err);
        setExpertList([]);
      } finally {
        setExpertListLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    if (addExpertModalOpen) {
      setExpertSearchInput("");
      setExpertSearchName("");
      setExpertSelectedIds([]);
      setExpertSelectedTagValues([]);
      setExpertCurrentPage(1);
      loadExperts("");
    }
  }, [addExpertModalOpen, loadExperts]);

  useEffect(() => {
    if (addExpertModalOpen) {
      const total = expertList.length;
      setExpertTotalPages(Math.max(1, Math.ceil(total / expertPageSize)));
    }
  }, [addExpertModalOpen, expertList.length, expertPageSize]);

  const handleOpenAddExpert = () => {
    setAddExpertModalOpen(true);
  };

  const handleExpertSearch = () => {
    setExpertSearchName(expertSearchInput);
    setExpertCurrentPage(1);
    loadExperts(expertSearchInput);
  };

  const handleExpertSearchKeyPress = (e) => {
    if (e.key === "Enter") handleExpertSearch();
  };

  const paginatedExperts = useMemo(() => {
    const start = (expertCurrentPage - 1) * expertPageSize;
    return expertList.slice(start, start + expertPageSize);
  }, [expertList, expertCurrentPage, expertPageSize]);

  const handleToggleExpert = (userId) => {
    setExpertSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleRemoveSelectedExpert = (userId) => {
    setExpertSelectedIds((prev) => prev.filter((id) => id !== userId));
  };

  const expertSelectedUsersDisplay = useMemo(() => {
    return expertList
      .filter((u) => expertSelectedIds.includes(u.id))
      .map((u) => {
        const name = `${u.first_name || ""} ${u.last_name || ""}`.trim();
        const role = u.role_name || u.role?.name || "专家";
        return { ...u, displayName: name || u.username, role };
      });
  }, [expertList, expertSelectedIds]);

  const handleConfirmAddExpert = () => {
    const existing = formData.expert_quality_config || [];
    const toAdd = expertSelectedUsersDisplay.filter((u) => !existing.some((e) => e.expert_id === u.id));
    if (toAdd.length === 0 && expertSelectedUsersDisplay.length > 0) {
      toast?.show({ message: "所选专家均已添加，请勿重复添加", type: ToastType.warning });
      return;
    }
    const newEntries = toAdd.map((u) => ({
      expert_id: u.id,
      expert_name: u.displayName || u.username || `用户${u.id}`,
      tag_list: [...expertSelectedTagValues],
    }));
    updateFormData("expert_quality_config", [...existing, ...newEntries]);
    setAddExpertModalOpen(false);
  };

  const handleRemoveExpert = (index) => {
    const list = [...(formData.expert_quality_config || [])];
    list.splice(index, 1);
    updateFormData("expert_quality_config", list);
  };

  const handleRemoveExpertTag = (expertIndex, tagValue) => {
    const list = (formData.expert_quality_config || []).map((item, i) => {
      if (i !== expertIndex) return item;
      const tag_list = (item.tag_list || []).filter((t) => t !== tagValue);
      return { ...item, tag_list };
    });
    updateFormData("expert_quality_config", list);
  };

  // 初始化质量权重（如果标签列表有变化，自动初始化新标签的权重）
  useEffect(() => {
    const labels = formData.labels || [];
    if (labels.length > 0) {
      const weights = { ...(formData.quality_weights || {}) };
      let hasNewLabel = false;

      labels.forEach((label) => {
        if (!(label.value in weights)) {
          weights[label.value] = 0;
          hasNewLabel = true;
        }
      });

      // 移除已删除标签的权重
      const labelValues = new Set(labels.map((l) => l.value));
      Object.keys(weights).forEach((key) => {
        if (!labelValues.has(key)) {
          delete weights[key];
          hasNewLabel = true;
        }
      });

      if (hasNewLabel) {
        updateFormData("quality_weights", weights);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.labels]);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      {/* 1. 基础质量规则 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 基础质量规则</div>
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>最低质量分数</label>
            <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
              <Input
                type="number"
                min={0}
                max={100}
                value={formData.min_quality_score ?? 95}
                onChange={(e) =>
                  updateFormData("min_quality_score", e.target.value ? Number.parseInt(e.target.value) : 95)
                }
                placeholder="0-100"
                className={cn("task-config-wizard").elem("input-percent").toClassName()}
                disabled={readOnly}
              />
              <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
            </div>
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              低于此分数的任务将被标记为不合格（质量分数口径：质检第一次通过率/首次通过率）
            </div>
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>抽样检查比例</label>
            <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
              <Input
                type="number"
                min={0}
                max={100}
                value={formData.manual_check_percentage ?? 100}
                onChange={(e) =>
                  updateFormData("manual_check_percentage", e.target.value ? Number.parseInt(e.target.value) : 100)
                }
                placeholder="0-100"
                className={cn("task-config-wizard").elem("input-percent").toClassName()}
                disabled={readOnly}
              />
              <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
            </div>
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              随机抽取的任务比例进行质量检查
            </div>
          </div>
        </div>
        {/* 质检模式 & 最少质检人数（原"5. 质检基础规则"合并到此处） */}
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()} style={{ marginTop: '12px' }}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>质检模式</label>
            <div className={cn("task-config-wizard").elem("select-wrapper").toClassName()}>
              <Select
                value={formData.review_mode || "parallel"}
                onChange={(value) => updateFormData("review_mode", value)}
                options={[
                  { value: "parallel", label: "并行质检" },
                  { value: "sequential", label: "顺序质检" },
                ]}
                disabled={readOnly}
              />
            </div>
          </div>
          {/* 最少质检人数：仅在顺序质检模式下展示，用 display 控制避免 ResizeObserver 循环错误 */}
          <div className={cn("task-config-wizard").elem("form-col").toClassName()} style={{ display: (formData.review_mode || "parallel") === "sequential" ? undefined : "none" }}>
            <label>最少质检人数</label>
            <div className={cn("task-config-wizard").elem("number-input-group").toClassName()}>
              <button
                type="button"
                className={cn("task-config-wizard").elem("number-btn").toClassName()}
                onClick={() => {
                  const current = formData.min_reviewers || 1;
                  if (current > 1) {
                    updateFormData("min_reviewers", current - 1);
                  }
                }}
                disabled={readOnly}
              >
                -
              </button>
              <Input
                type="number"
                min={1}
                value={formData.min_reviewers || 1}
                onChange={(e) => {
                  const value = Number.parseInt(e.target.value) || 1;
                  const maxQC = (formData.task_members || []).filter((m) => m.role === "质检员").length || 999;
                  updateFormData("min_reviewers", Math.min(value, maxQC));
                }}
                className={cn("task-config-wizard").elem("number-input").toClassName()}
                disabled={readOnly}
              />
              <button
                type="button"
                className={cn("task-config-wizard").elem("number-btn").toClassName()}
                onClick={() => {
                  const current = formData.min_reviewers || 1;
                  const maxQC = (formData.task_members || []).filter((m) => m.role === "质检员").length || 999;
                  if (current < maxQC) {
                    updateFormData("min_reviewers", current + 1);
                  }
                }}
                disabled={readOnly}
              >
                +
              </button>
            </div>
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              不可超过步骤2中配置的质检员数量
            </div>
          </div>
        </div>

        {/* 专家质检（可选）- 当前隐藏，EXPERT_QUALITY_VISIBLE 为 true 时展示 */}
        {EXPERT_QUALITY_VISIBLE && (
          <div className={cn("task-config-wizard").elem("expert-quality-block").toClassName()}>
            <div className={cn("task-config-wizard").elem("section-subtitle").toClassName()}>专家质检</div>
            <div className={cn("task-config-wizard").elem("expert-quality-list").toClassName()}>
              {(formData.expert_quality_config || []).map((item, index) => (
                <div key={`${item.expert_id}-${index}`} className={cn("task-config-wizard").elem("expert-row").toClassName()}>
                  <span className={cn("task-config-wizard").elem("expert-name").toClassName()}>
                    {item.expert_name || `用户${item.expert_id}`}
                  </span>
                  <span className={cn("task-config-wizard").elem("expert-tags").toClassName()}>
                    {(item.tag_list || []).map((tagValue) => (
                      <span
                        key={tagValue}
                        className={cn("task-config-wizard").elem("expert-tag").toClassName()}
                        onMouseEnter={(e) => {
                          const el = e.currentTarget.querySelector(".task-config-wizard__expert-tag-remove");
                          if (el) el.style.visibility = "visible";
                        }}
                        onMouseLeave={(e) => {
                          const el = e.currentTarget.querySelector(".task-config-wizard__expert-tag-remove");
                          if (el) el.style.visibility = "hidden";
                        }}
                      >
                        {tagValue}
                        {!readOnly && (
                          <span
                            className={cn("task-config-wizard").elem("expert-tag-remove").toClassName()}
                            onClick={() => handleRemoveExpertTag(index, tagValue)}
                            title="删除该标签"
                          >
                            ×
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                  {!readOnly && (
                    <Button
                      size="small"
                      variant="ghost"
                      className={cn("task-config-wizard").elem("expert-row-remove").toClassName()}
                      onClick={() => handleRemoveExpert(index)}
                    >
                      删除专家
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {!readOnly && (
              <Button
                size="small"
                variant="secondary"
                className={cn("task-config-wizard").elem("add-expert-btn").toClassName()}
                onClick={handleOpenAddExpert}
              >
                添加专家
              </Button>
            )}
          </div>
        )}
      </div>

      {/* 标注员基准评估 - 暂时隐藏，BENCHMARK_ASSESSMENT_VISIBLE 为 true 时展示 */}
      {BENCHMARK_ASSESSMENT_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>标注员基准评估</div>
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="checkbox"
                checked={formData.enable_benchmark_assessment || false}
                onChange={(e) => updateFormData("enable_benchmark_assessment", e.target.checked)}
                disabled={readOnly}
              />{" "}
              启用基准评估
            </label>
          </div>
          {formData.enable_benchmark_assessment && (
            <>
              <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
                <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
                  <label>基准达标阈值</label>
                  <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={formData.benchmark_threshold ?? ""}
                      onChange={(e) =>
                        updateFormData("benchmark_threshold", e.target.value ? Number.parseInt(e.target.value) : null)
                      }
                      placeholder="0-100"
                      className={cn("task-config-wizard").elem("input-percent").toClassName()}
                      disabled={readOnly}
                    />
                    <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
                  </div>
                </div>
                <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
                  <label>不达标处理</label>
                  <div className={cn("task-config-wizard").elem("select-wrapper").toClassName()}>
                    <Select
                      value={formData.benchmark_fail_action || ""}
                      onChange={(value) => updateFormData("benchmark_fail_action", value)}
                      options={[
                        { value: "suspend", label: "暂停标注权限" },
                        { value: "reduce_task", label: "减少任务分配量" },
                      ]}
                      placeholder="请选择处理方式"
                      disabled={readOnly}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* 质量权重配置 - 临时隐藏（标记为X），QUALITY_WEIGHT_VISIBLE 为 true 时展示 */}
      {QUALITY_WEIGHT_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>质量权重配置</div>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>设置各标注维度的质量评分权重</div>
          {formData.labels && formData.labels.length > 0 ? (
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <div className={cn("task-config-wizard").elem("weights-grid").toClassName()}>
                {formData.labels.map((label) => (
                  <div key={label.value} className={cn("task-config-wizard").elem("form-col").toClassName()}>
                    <label>{label.value}</label>
                    <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={formData.quality_weights?.[label.value] ?? 0}
                        onChange={(e) => {
                          const weights = { ...(formData.quality_weights || {}) };
                          const value = e.target.value ? Number.parseInt(e.target.value) : 0;
                          // 确保值在0-100范围内
                          const clampedValue = Math.max(0, Math.min(100, value));
                          weights[label.value] = clampedValue;
                          updateFormData("quality_weights", weights);
                        }}
                        placeholder="0-100"
                        className={cn("task-config-wizard").elem("input-percent").toClassName()}
                        disabled={readOnly}
                      />
                      <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              请先在"标注配置"步骤中配置标签列表
            </div>
          )}
        </div>
      )}

      {/* 2. 标注重叠配置（从步骤2迁移） */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 标注重叠配置</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>单个任务分配标注员数量</label>
          <Select
            value={formData.annotator_count_per_task ?? 1}
            onChange={(value) => updateFormData("annotator_count_per_task", Number.parseInt(value))}
            options={annotatorCountOptions}
            className={cn("task-config-wizard").elem("select-narrow").toClassName()}
            disabled={readOnly}
          />
        </div>
        {CONSISTENCY_CONFIG_VISIBLE && (
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="checkbox"
                checked={formData.calculate_consistency || false}
                onChange={(e) => updateFormData("calculate_consistency", e.target.checked)}
                disabled={readOnly || (formData.annotator_count_per_task ?? 1) <= 1}
              />{" "}
              计算标注一致性
              {(formData.annotator_count_per_task ?? 1) <= 1 && (
                <span style={{ color: "#999", fontSize: "12px", marginLeft: "8px" }}>（需标注员数量大于1）</span>
              )}
            </label>
          </div>
        )}
      </div>

      {/* 3. 质检拒绝/整改策略（合并原低质量任务处理 + 质检拒绝/整改策略） */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 质检拒绝/整改策略</div>
        <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
          打回原标注员整改
        </div>
        {/* 自动分配额外标注员重新标注 - 暂时隐藏 */}
        {LOW_QUALITY_REASSIGN_VISIBLE && (
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="radio"
                name="low_quality_action"
                value="reassign"
                checked={formData.low_quality_action === "reassign"}
                onChange={(e) => updateFormData("low_quality_action", "reassign")}
                disabled={readOnly}
              />{" "}
              自动分配额外标注员重新标注
            </label>
          </div>
        )}
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: '13px' }}>整改次数：</span>
            <div className={cn("task-config-wizard").elem("select-wrapper-inline").toClassName()}>
              <Select
                value={formData.return_correction_count || 2}
                onChange={(value) => updateFormData("return_correction_count", Number.parseInt(value))}
                options={[
                  { value: 1, label: "1次" },
                  { value: 2, label: "2次" },
                ]}
                placeholder="请选择"
                disabled={readOnly}
              />
            </div>
          </div>
        </div>
        {/* 标记为"整改中" - 暂时隐藏 */}
        {LOW_QUALITY_MARK_VISIBLE && (
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="radio"
                name="low_quality_action"
                value="manual_review"
                checked={formData.low_quality_action === "manual_review"}
                onChange={(e) => updateFormData("low_quality_action", "manual_review")}
                disabled={readOnly}
              />{" "}
              标记为"整改中"
            </label>
          </div>
        )}
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.require_reject_reason ?? true}
              onChange={(e) => updateFormData("require_reject_reason", e.target.checked)}
              disabled={readOnly}
            />{" "}
            拒绝时必须填写整改原因
          </label>
        </div>
      </div>

      {/* 4. 标注员任务量限制 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>4. 标注员任务量限制</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.limit_annotator_workload || false}
              onChange={(e) => updateFormData("limit_annotator_workload", e.target.checked)}
              disabled={readOnly}
            />{" "}
            限制单个标注员的任务量
          </label>
        </div>
        {formData.limit_annotator_workload && (
          <>
            <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
              <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
                <label>每日最多任务数：</label>
                <Input
                  type="number"
                  min={1}
                  value={formData.max_daily_tasks ?? 1000}
                  onChange={(e) =>
                    updateFormData("max_daily_tasks", e.target.value ? Number.parseInt(e.target.value) : 1000)
                  }
                  placeholder="请输入整数"
                  className={cn("task-config-wizard").elem("input-standard").toClassName()}
                  disabled={readOnly}
                />
              </div>
            </div>
            {/* "达限后自动暂停分配新任务" 隐藏，默认生效 */}
          </>
        )}
      </div>

      {/* 质检完成条件 - 暂时隐藏（标记为X），与其他配置存在重叠 */}
      {QUALITY_CHECK_COMPLETION_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>质检完成条件</div>
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="radio"
                name="review_completion_condition"
                value="at_least_one"
                checked={formData.review_completion_condition === "at_least_one"}
                onChange={(e) => updateFormData("review_completion_condition", e.target.value)}
                disabled={readOnly}
              />{" "}
              满足最少质检人数且至少1个标注通过即完成
            </label>
            <label style={{ marginTop: "8px" }}>
              <input
                type="radio"
                name="review_completion_condition"
                value="all_pass"
                checked={formData.review_completion_condition === "all_pass"}
                onChange={(e) => updateFormData("review_completion_condition", e.target.value)}
                disabled={readOnly}
              />{" "}
              所有标注均通过质检才完成
            </label>
            <label style={{ marginTop: "8px" }}>
              <input
                type="radio"
                name="review_completion_condition"
                value="sampling"
                checked={formData.review_completion_condition === "sampling"}
                onChange={(e) => updateFormData("review_completion_condition", e.target.value)}
                disabled={readOnly}
              />{" "}
              按比例抽检
            </label>
            {formData.review_completion_condition === "sampling" && (
              <div style={{ marginTop: "8px", marginLeft: "24px" }}>
                <label>抽检</label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={formData.sampling_review_percentage || 20}
                  onChange={(e) => {
                    const value = Number.parseInt(e.target.value) || 20;
                    updateFormData("sampling_review_percentage", value);
                  }}
                  style={{ width: "80px", marginLeft: "8px", marginRight: "8px" }}
                  disabled={readOnly}
                />
                <span>%任务</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. 质检任务排序 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>5. 质检任务排序</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>质检任务排序：</label>
          <div style={{ marginTop: "8px" }}>
            <label>
              <input
                type="radio"
                name="review_sort_mode"
                value="id_asc"
                checked={formData.review_sort_mode === "id_asc"}
                onChange={(e) => updateFormData("review_sort_mode", e.target.value)}
                disabled={readOnly}
              />{" "}
              按任务ID升序
            </label>
            <label style={{ marginTop: "8px", display: "block" }}>
              <input
                type="radio"
                name="review_sort_mode"
                value="random"
                checked={formData.review_sort_mode === "random"}
                onChange={(e) => updateFormData("review_sort_mode", e.target.value)}
                disabled={readOnly}
              />{" "}
              随机排序
            </label>
          </div>
        </div>
      </div>

      {/* 6. 质检辅助参考（整项临时隐藏） */}
      {QUALITY_AUX_REFERENCE_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>6. 质检辅助参考</div>
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="checkbox"
                checked={formData.show_consistency_diff ?? false}
                onChange={(e) => updateFormData("show_consistency_diff", e.target.checked)}
                disabled={readOnly || !formData.calculate_consistency}
              />{" "}
              显示多标注员的一致性差异
              {!formData.calculate_consistency ? (
                <span className={cn("task-config-wizard").elem("field-note-inline").toClassName()}>
                  （需在标注重叠配置中启用"计算标注一致性"后才可使用）
                </span>
              ) : (
                <span className={cn("task-config-wizard").elem("field-note-inline").toClassName()}>
                  （勾选后在质检界面展示一致性计算结果）
                </span>
              )}
            </label>
            {/* 显示数据标准参考示例 - 暂时隐藏 */}
            {STANDARD_REF_VISIBLE && (
              <label style={{ marginTop: "8px" }}>
                <input
                  type="checkbox"
                  checked={formData.show_standard_ref ?? true}
                  onChange={(e) => updateFormData("show_standard_ref", e.target.checked)}
                  disabled={readOnly}
                />{" "}
                显示数据标准参考示例
              </label>
            )}
          </div>
        </div>
      )}

      {/* 配置建议 */}
      <div className={cn("task-config-wizard").elem("config-suggestion").toClassName()}>
        <div className={cn("task-config-wizard").elem("config-suggestion-title").toClassName()}>💡 配置建议</div>
        <ul className={cn("task-config-wizard").elem("config-suggestion-list").toClassName()}>
          <li>顺序质检适合需要多轮严格把关的场景</li>
        </ul>
      </div>

      {/* 添加专家弹窗（专家质检隐藏时不展示） */}
      {EXPERT_QUALITY_VISIBLE && addExpertModalOpen && (
        <AddExpertModal
          open={addExpertModalOpen}
          onClose={() => setAddExpertModalOpen(false)}
          allUsers={expertList}
          selectedUserIds={expertSelectedIds}
          onToggleUser={handleToggleExpert}
          onRemoveSelectedUser={handleRemoveSelectedExpert}
          searchName={expertSearchInput}
          onSearchNameChange={setExpertSearchInput}
          onSearch={handleExpertSearch}
          onSearchKeyPress={handleExpertSearchKeyPress}
          paginatedUsers={paginatedExperts}
          currentPage={expertCurrentPage}
          totalPages={expertTotalPages}
          onPageChange={setExpertCurrentPage}
          selectedUsersDisplay={expertSelectedUsersDisplay}
          labels={formData.labels || []}
          selectedTagValues={expertSelectedTagValues}
          onTagValuesChange={setExpertSelectedTagValues}
          onConfirm={handleConfirmAddExpert}
          loading={expertListLoading}
          existingExpertConfig={formData.expert_quality_config || []}
        />
      )}
    </div>
  );
};

// 数据源选择弹窗（参考“数据资产 > 数据源”列表：单选框、数据源名称、数据结构、连接、状态；支持数据结构筛选、按数据源名称查询）
const DataSourceSelectModal = ({
  open,
  onClose,
  dataSources,
  selectedDataSourceId,
  onSelect,
  searchName,
  onSearchNameChange,
  categoryFilter,
  onCategoryFilterChange,
  onConfirm,
}) => {
  if (!open) return null;

  const getDataStructureDisplay = (dataStructure) => {
    if (!dataStructure) return "-";
    const dataStructureMap = {
      structured: "结构化数据",
      media: "媒体文件",
      time_series: "时间序列",
      time_series_multi: "时间序列（多个）",
      text_info: "文本文件",
      point_matrix_3d: "3D点阵",
      bim_model: "BIM模型",
    };
    return dataStructureMap[String(dataStructure).toLowerCase()] || dataStructure || "-";
  };

  const getConnectionStatusText = (status) => {
    const statusMap = { not_tested: "未测试", success: "已连接", failed: "未连接" };
    return statusMap[status] || status || "未测试";
  };

  const getEnableStatusText = (status) => {
    const statusMap = { enabled: "已启用", disabled: "未启用", scanning: "启用中", error: "异常" };
    return statusMap[status] || status || "-";
  };

  const selected = dataSources.find((d) => d.id === selectedDataSourceId);
  const canConfirm = selectedDataSourceId && selected && (selected.enable_status || "") === "enabled";

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("dataset-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>数据源查询</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          <div className={cn("task-config-wizard").elem("dataset-filter-row").toClassName()}>
            <Input
              placeholder="按数据源名称搜索"
              value={searchName}
              onChange={(e) => onSearchNameChange(e.target.value)}
              style={{ flex: 1 }}
            />
            <Select
              value={categoryFilter}
              onChange={onCategoryFilterChange}
              options={[
                { value: "", label: "全部结构" },
                { value: "媒体文件", label: "媒体文件" },
                { value: "结构化数据", label: "结构化数据" },
                { value: "时间序列", label: "时间序列" },
                { value: "时间序列（多个）", label: "时间序列（多个）" },
                { value: "文本文件", label: "文本文件" },
              ]}
              placeholder="数据结构"
              style={{ width: 150, marginLeft: 8 }}
            />
          </div>

          <div className={cn("task-config-wizard").elem("dataset-list").toClassName()}>
            {dataSources.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>暂无数据源</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #ddd" }}>
                    <th style={{ padding: "12px", textAlign: "left", width: "50px" }}></th>
                    <th style={{ padding: "12px", textAlign: "left" }}>数据源名称</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>数据结构</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>连接</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {dataSources.map((ds) => {
                    const isSelected = ds.id === selectedDataSourceId;
                    const dataStructure = getDataStructureDisplay(ds.data_structure);
                    const connectionText = ds.connection_status_display || getConnectionStatusText(ds.connection_status || "not_tested");
                    const statusText = ds.enable_status_display || getEnableStatusText(ds.enable_status || "disabled");
                    return (
                      <tr
                        key={ds.id}
                        className={cn("task-config-wizard").elem("dataset-list-item").mod({ selected: isSelected }).toClassName()}
                        onClick={() => onSelect(ds)}
                        style={{ cursor: "pointer", borderBottom: "1px solid #eee" }}
                      >
                        <td style={{ padding: "12px", textAlign: "center" }}>
                          <input
                            type="radio"
                            checked={isSelected}
                            onChange={() => onSelect(ds)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                        <td style={{ padding: "12px" }}>{ds.name || "-"}</td>
                        <td style={{ padding: "12px" }}>{dataStructure}</td>
                        <td style={{ padding: "12px" }}>{connectionText}</td>
                        <td style={{ padding: "12px" }}>{statusText}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
          <Button onClick={onConfirm} disabled={!canConfirm}>
            确定
          </Button>
        </div>
      </div>
    </div>
  );
};

// 数据集选择弹窗（保留兼容，任务步骤2 已改为数据源选择）
const DatasetSelectModal = ({
  open,
  onClose,
  datasets,
  allGroups,
  selectedDatasetId,
  onSelect,
  searchName,
  onSearchNameChange,
  groupFilter,
  onGroupFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  getQualityDisplay,
  onConfirm,
}) => {
  if (!open) return null;

  // 获取数据类型显示文本
  const getCategoryDisplay = (category) => {
    if (!category) return "-";
    if (typeof category === "string" && ["图像", "文本", "音频", "视频", "表格", "点云"].includes(category)) {
      return category;
    }
    const categoryMap = {
      image: "图像",
      text: "文本",
      audio: "音频",
      video: "视频",
      table: "表格",
      point_cloud: "点云",
    };
    return categoryMap[category] || category || "-";
  };

  // 获取分组显示文本
  const getGroupDisplay = (group) => {
    if (!group) return "-";
    if (typeof group === "string" && ["BIM类数据集", "施工安全类", "通用类"].includes(group)) {
      return group;
    }
    const groupMap = {
      bim: "BIM类数据集",
      construction_safety: "施工安全类",
      general: "通用类",
    };
    return groupMap[group] || group || "-";
  };

  // 获取状态显示文本（根据数据集质量评分）
  const getStatusDisplay = (dataset) => {
    if (!dataset) return "-";
    const score = dataset.quality_score || 0;
    if (score >= 90) {
      return { text: "优秀", color: "#2e7d32" };
    } else if (score >= 80) {
      return { text: "良好", color: "#1976d2" };
    } else {
      return { text: "待整改", color: "#c62828" };
    }
  };

  // 获取协议显示文本（根据存储类型映射）
  const getProtocolDisplay = (storageType) => {
    if (!storageType) return "-";
    const protocolMap = {
      local: "HTTP",
      minio: "MinIO",
      s3: "S3",
      oss: "OSS",
      cos: "COS",
      sftp: "SFTP",
      ftp: "FTP",
      webdav: "WebDAV",
      mysql: "MySQL",
      postgresql: "PostgreSQL",
      client: "客户端",
    };
    return protocolMap[storageType] || storageType || "-";
  };

  // 获取协议/类型显示文本（协议 + 数据类型）
  const getProtocolTypeDisplay = (dataset) => {
    if (!dataset) return "-";
    const protocol = getProtocolDisplay(dataset.data_source_storage_type);
    const category = getCategoryDisplay(dataset.data_source_category);
    if (protocol && category) {
      return `${protocol}/${category}`;
    }
    return protocol || category || "-";
  };

  // 获取连接状态显示文本
  const getConnectionStatusDisplay = (status) => {
    if (!status) return "未测试";
    const statusMap = {
      not_tested: "未测试",
      success: "已连接",
      failed: "未连接",
    };
    return statusMap[status] || status || "未测试";
  };

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("dataset-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>数据集查询</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          {/* 搜索和筛选 */}
          <div className={cn("task-config-wizard").elem("dataset-filter-row").toClassName()}>
            <Input
              placeholder="按数据集名称搜索"
              value={searchName}
              onChange={(e) => onSearchNameChange(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  // 触发搜索
                }
              }}
              style={{ flex: 1 }}
            />
            <Select
              value={categoryFilter}
              onChange={onCategoryFilterChange}
              options={[
                { value: "", label: "全部类型" },
                { value: "图像", label: "图像" },
                { value: "文本", label: "文本" },
                { value: "音频", label: "音频" },
                { value: "视频", label: "视频" },
                { value: "表格", label: "表格" },
                { value: "点云", label: "点云" },
              ]}
              placeholder="数据类型"
              style={{ width: 150, marginLeft: 8 }}
            />
            <Select
              value={groupFilter}
              onChange={onGroupFilterChange}
              options={[
                { value: "", label: "全部分组" },
                ...allGroups.map((g) => ({ value: g.value, label: g.label })),
              ]}
              placeholder="关联分组"
              style={{ width: 150, marginLeft: 8 }}
            />
          </div>

          {/* 数据集列表 */}
          <div className={cn("task-config-wizard").elem("dataset-list").toClassName()}>
            {datasets.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>暂无数据集</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #ddd" }}>
                    <th style={{ padding: "12px", textAlign: "left", width: "50px" }}></th>
                    <th style={{ padding: "12px", textAlign: "left" }}>数据集名称</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>协议/类型</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>关联分组</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>连接</th>
                    <th style={{ padding: "12px", textAlign: "left" }}>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {datasets.map((dataset) => {
                    const isSelected = dataset.id === selectedDatasetId;
                    const status = getStatusDisplay(dataset);

                    return (
                      <tr
                        key={dataset.id}
                        className={cn("task-config-wizard")
                          .elem("dataset-list-item")
                          .mod({ selected: isSelected })
                          .toClassName()}
                        onClick={() => onSelect(dataset)}
                        style={{ cursor: "pointer", borderBottom: "1px solid #eee" }}
                      >
                        <td style={{ padding: "12px", textAlign: "center" }}>
                          <input
                            type="radio"
                            checked={isSelected}
                            onChange={() => onSelect(dataset)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                        <td style={{ padding: "12px" }}>{dataset.name || "-"}</td>
                        <td style={{ padding: "12px" }}>{getProtocolTypeDisplay(dataset)}</td>
                        <td style={{ padding: "12px" }}>
                          {dataset.group_display || getGroupDisplay(dataset.group) || "-"}
                        </td>
                        <td style={{ padding: "12px" }}>
                          {getConnectionStatusDisplay(dataset.data_source_connection_status) || "-"}
                        </td>
                        <td style={{ padding: "12px", color: status.color }}>{status.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
          <Button onClick={onConfirm} disabled={!selectedDatasetId}>
            确定
          </Button>
        </div>
      </div>
    </div>
  );
};

// 添加成员弹窗
export const AddMemberModal = ({
  open,
  onClose,
  allUsers,
  selectedUserIds,
  onToggleUser,
  onRemoveSelectedUser,
  searchName,
  onSearchNameChange,
  onSearch,
  onSearchKeyPress,
  roleFilter,
  onRoleFilterChange,
  paginatedUsers,
  currentPage,
  totalPages,
  onPageChange,
  selectedUsersDisplay,
  onConfirm,
  taskManagers,
  onSmartRecommend,
  recommendLoading,
  canSmartRecommend,
}) => {
  if (!open) return null;

  // 处理搜索输入框回车
  const handleKeyPress = (e) => {
    if (e.key === "Enter" && onSearch) {
      onSearch();
    }
  };

  const handleSmartRecommendClick = () => {
    if (
      selectedUserIds.length > 0 &&
      !window.confirm("使用智能推荐将清空当前已选成员（任务负责人保留），是否继续？")
    ) {
      return;
    }
    onSmartRecommend?.();
  };

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("add-member-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>添加成员</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          {/* 搜索栏：用户名/姓名搜索、角色过滤、搜索按钮 */}
          <div className={cn("task-config-wizard").elem("member-search-row").toClassName()}>
            <Input
              placeholder="搜索用户名、姓名"
              value={searchName}
              onChange={(e) => onSearchNameChange(e.target.value)}
              onKeyPress={onSearchKeyPress || handleKeyPress}
              style={{ width: 200 }}
            />
            <Select
              value={roleFilter}
              onChange={onRoleFilterChange}
              options={[
                { value: "", label: "全部角色" },
                { value: "标注员", label: "标注员" },
                { value: "审核员", label: "审核员" },
                { value: "质检员", label: "质检员" },
                { value: "专家", label: "专家" },
              ]}
              placeholder="角色过滤"
              style={{ width: 120, marginLeft: 8 }}
            />
            <Button onClick={onSearch} variant="primary" look="outlined" size="small" style={{ marginLeft: 8 }}>
              搜索
            </Button>
          </div>

          {/* 已选用户标签 */}
          {selectedUsersDisplay.length > 0 && (
            <div className={cn("task-config-wizard").elem("selected-users").toClassName()}>
              {selectedUsersDisplay.map((user) => {
                const name = `${user.first_name || ""} ${user.last_name || ""}`.trim();
                const displayName = name || user.username;
                return (
                  <span
                    key={user.id}
                    className={cn("task-config-wizard").elem("selected-user-tag").toClassName()}
                    onClick={() => onRemoveSelectedUser(user.id)}
                    title="点击删除"
                  >
                    {displayName}（{user.role || "标注员"}） ×
                  </span>
                );
              })}
            </div>
          )}

          {/* 用户列表：多选框、用户名、姓名、角色、用户标签 */}
          <div className={cn("task-config-wizard").elem("member-list").toClassName()}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: "40px" }}></th>
                  <th>用户名</th>
                  <th>姓名</th>
                  <th>角色</th>
                  <th>用户标签</th>
                </tr>
              </thead>
              <tbody>
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: "center", padding: "20px", color: "#999" }}>
                      暂无用户
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((user) => {
                    const isTaskManager = taskManagers.includes(user.id);
                    const isSelected = selectedUserIds.includes(user.id);
                    const name = `${user.first_name || ""} ${user.last_name || ""}`.trim();
                    // 优先从用户对象中获取角色名称，如果没有则使用已选用户中的角色，最后才使用默认值
                    let role = user.role_name || user.role?.name;
                    if (!role) {
                      const selectedUser = selectedUsersDisplay.find((su) => su.id === user.id);
                      role = selectedUser?.role;
                    }
                    if (!role) {
                      role = isTaskManager ? "项目负责人" : "标注员";
                    }
                    const userTags = Array.isArray(user.tags) ? user.tags : [];
                    const tagsDisplay = userTags.length > 0 ? userTags.join("、") : "-";

                    return (
                      <tr key={user.id} style={isTaskManager ? { opacity: 0.6, backgroundColor: "#f5f5f5" } : {}}>
                        <td>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isTaskManager}
                            onChange={() => !isTaskManager && onToggleUser(user.id)}
                            title={isTaskManager ? "任务负责人已固定，不可选择" : ""}
                          />
                        </td>
                        <td>{user.username}</td>
                        <td>{name || "-"}</td>
                        <td>{role}</td>
                        <td>{tagsDisplay}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 分页 */}
          {totalPages > 1 && (
            <div className={cn("task-config-wizard").elem("pagination").toClassName()}>
              <Button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                look="outlined"
                size="small"
              >
                上一页
              </Button>
              <span style={{ margin: "0 16px" }}>
                第 {currentPage} / {totalPages} 页
              </span>
              <Button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
                look="outlined"
                size="small"
              >
                下一页
              </Button>
            </div>
          )}
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
          <Button onClick={onConfirm}>确定</Button>
        </div>
      </div>
    </div>
  );
};

// 添加专家弹窗（与步骤2添加成员界面一致，角色固定为专家；已有配置携带到弹窗中展示）
const AddExpertModal = ({
  open,
  onClose,
  allUsers,
  selectedUserIds,
  onToggleUser,
  onRemoveSelectedUser,
  searchName,
  onSearchNameChange,
  onSearch,
  onSearchKeyPress,
  paginatedUsers,
  currentPage,
  totalPages,
  onPageChange,
  selectedUsersDisplay,
  labels,
  selectedTagValues,
  onTagValuesChange,
  onConfirm,
  loading,
  existingExpertConfig = [],
}) => {
  if (!open) return null;

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && onSearch) onSearch();
  };

  const existingExpertIds = useMemo(
    () => (existingExpertConfig || []).map((e) => e.expert_id),
    [existingExpertConfig],
  );

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("add-member-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>
            选择专家并配置关注标签
          </div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          {/* 当前已配置专家：已有配置携带到弹窗中 */}
          {existingExpertConfig.length > 0 && (
            <div className={cn("task-config-wizard").elem("expert-existing-section").toClassName()}>
              <span className={cn("task-config-wizard").elem("expert-existing-label").toClassName()}>
                当前已配置专家：
              </span>
              <span className={cn("task-config-wizard").elem("expert-existing-list").toClassName()}>
                {existingExpertConfig.map((item, idx) => (
                  <span key={`${item.expert_id}-${idx}`} className={cn("task-config-wizard").elem("expert-existing-tag").toClassName()}>
                    {item.expert_name || `用户${item.expert_id}`}
                    {(item.tag_list || []).length > 0 && (
                      <span className={cn("task-config-wizard").elem("expert-existing-tag-sublabel").toClassName()}>
                        （{(item.tag_list || []).join("、")}）
                      </span>
                    )}
                  </span>
                ))}
              </span>
            </div>
          )}

          {/* 搜索栏：与步骤2一致，角色固定为专家 */}
          <div className={cn("task-config-wizard").elem("member-search-row").toClassName()}>
            <Input
              placeholder="搜索用户名、姓名"
              value={searchName}
              onChange={(e) => onSearchNameChange(e.target.value)}
              onKeyPress={onSearchKeyPress || handleKeyPress}
              style={{ width: 200 }}
            />
            <span className={cn("task-config-wizard").elem("expert-role-fixed").toClassName()}>
              角色：专家
            </span>
            <Button
              onClick={onSearch}
              variant="primary"
              look="outlined"
              size="small"
              style={{ marginLeft: 8 }}
              disabled={loading}
            >
              {loading ? "加载中…" : "搜索"}
            </Button>
          </div>

          {/* 已选用户标签 */}
          {selectedUsersDisplay.length > 0 && (
            <div className={cn("task-config-wizard").elem("selected-users").toClassName()}>
              {selectedUsersDisplay.map((user) => {
                const displayName = user.displayName || user.username;
                return (
                  <span
                    key={user.id}
                    className={cn("task-config-wizard").elem("selected-user-tag").toClassName()}
                    onClick={() => onRemoveSelectedUser(user.id)}
                    title="点击删除"
                  >
                    {displayName}（{user.role || "专家"}） ×
                  </span>
                );
              })}
            </div>
          )}

          {/* 用户列表：与步骤2添加成员一致 */}
          <div className={cn("task-config-wizard").elem("member-list").toClassName()}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: "40px" }}></th>
                  <th>用户名</th>
                  <th>姓名</th>
                  <th>角色</th>
                  <th>用户标签</th>
                </tr>
              </thead>
              <tbody>
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: "center", padding: "20px", color: "#999" }}>
                      {loading ? "加载中…" : "暂无专家用户，请确保已分配专家角色"}
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((user) => {
                    const isAlreadyAdded = existingExpertIds.includes(user.id);
                    const isSelected = selectedUserIds.includes(user.id);
                    const name = `${user.first_name || ""} ${user.last_name || ""}`.trim();
                    const role = user.role_name || user.role?.name || "专家";
                    const userTags = Array.isArray(user.tags) ? user.tags : [];
                    const tagsDisplay = userTags.length > 0 ? userTags.join("、") : "-";
                    return (
                      <tr key={user.id} className={isAlreadyAdded ? cn("task-config-wizard").elem("expert-row-already-added").toClassName() : ""}>
                        <td>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isAlreadyAdded}
                            onChange={() => !isAlreadyAdded && onToggleUser(user.id)}
                            title={isAlreadyAdded ? "该专家已配置，请在主列表删除后再添加" : ""}
                          />
                        </td>
                        <td>{user.username}</td>
                        <td>{name || "-"}</td>
                        <td>
                          {isAlreadyAdded ? (
                            <span className={cn("task-config-wizard").elem("expert-badge-added").toClassName()}>已添加</span>
                          ) : (
                            role
                          )}
                        </td>
                        <td>{tagsDisplay}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 分页 */}
          {totalPages > 1 && (
            <div className={cn("task-config-wizard").elem("pagination").toClassName()}>
              <Button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                look="outlined"
                size="small"
              >
                上一页
              </Button>
              <span style={{ margin: "0 16px" }}>
                第 {currentPage} / {totalPages} 页
              </span>
              <Button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
                look="outlined"
                size="small"
              >
                下一页
              </Button>
            </div>
          )}

          {/* 关注标签（可多选）- 与标注配置的标签一致 */}
          {labels.length > 0 && (
            <div className={cn("task-config-wizard").elem("expert-labels-section").toClassName()}>
              <label className={cn("task-config-wizard").elem("expert-labels-title").toClassName()}>
                关注标签（可多选）
              </label>
              <div className={cn("task-config-wizard").elem("expert-label-checkboxes").toClassName()}>
                {labels.map((label) => (
                  <label
                    key={label.value}
                    className={cn("task-config-wizard").elem("expert-label-option").toClassName()}
                  >
                    <input
                      type="checkbox"
                      checked={(selectedTagValues || []).includes(label.value)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          onTagValuesChange([...(selectedTagValues || []), label.value]);
                        } else {
                          onTagValuesChange((selectedTagValues || []).filter((t) => t !== label.value));
                        }
                      }}
                    />
                    {label.value}
                  </label>
                ))}
              </div>
            </div>
          )}
          {labels.length === 0 && (
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              请先在「标注配置」中配置标签列表
            </div>
          )}
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
          <Button onClick={onConfirm} disabled={selectedUserIds.length === 0}>
            确定
          </Button>
        </div>
      </div>
    </div>
  );
};

// 模板配置弹窗
const TemplateConfigModal = ({
  open,
  onClose,
  template,
  getTemplateChineseName,
  initialConfig,
  onUpdate,
  onSave,
  selectedDataSource,
  formData,
  api,
  readOnly = false,
}) => {
  const toast = useToast();
  const { user } = useAuth();
  const hideCodeMode = !canEditLabelConfigCode(user?.role_code ?? user?.role?.code);
  const canSmartGenerate = canUseLabelConfigSmartGenerate(user?.role_code ?? user?.role?.code);
  const [config, setConfig] = useState(initialConfig || "");
  const configRef = useRef(initialConfig || "");
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [configPageKey, setConfigPageKey] = useState(0);
  const [smartGenerateModalOpen, setSmartGenerateModalOpen] = useState(false);
  const [smartPreviewLoading, setSmartPreviewLoading] = useState(false);
  const [smartPreviewData, setSmartPreviewData] = useState({
    supported: false,
    unsupported_reason: "",
    sample_data: null,
    prompt_template: "",
  });
  const [previewTaskData, setPreviewTaskData] = useState(null);
  const [smartGenerating, setSmartGenerating] = useState(false);
  const [smartPromptText, setSmartPromptText] = useState("");

  // 当initialConfig变化时，更新config
  useEffect(() => {
    const nextConfig = initialConfig || "";
    configRef.current = nextConfig;
    setConfig(nextConfig);
    setHasChanges(false);
  }, [initialConfig]);

  // 获取模板的中文名称
  const resolveTemplateChineseName = () => {
    if (!template) return "";
    if (typeof getTemplateChineseName === "function") {
      return getTemplateChineseName(template);
    }
    return template.title || template.name || "";
  };

  // 处理配置更新：仅当新配置与当前配置真正不同时才标记为有更改，避免
  // ConfigPage 初次加载或内部同步触发的 onUpdate 造成“未修改也提示未保存”的误报
  const handleConfigUpdate = (newConfig) => {
    if (readOnly) return; // 只读模式不允许更新配置
    const nextConfig = newConfig || "";
    const isChange = nextConfig.trim() !== (configRef.current || "").trim();
    configRef.current = nextConfig;
    if (isChange && !hasChanges) setHasChanges(true);
  };

  // 处理保存
  const handleSave = async () => {
    if (readOnly) return; // 只读模式不允许保存
    setSaving(true);
    try {
      const latestConfig = configRef.current || "";
      // 确保最新的配置已经同步到父组件
      if (onUpdate) {
        onUpdate(latestConfig);
      }
      // 调用保存逻辑，传入最新的配置值
      const result = await onSave(latestConfig);
      if (result === true) {
        setHasChanges(false);
        setConfig(latestConfig);
        onClose();
      } else {
        // 如果保存失败，显示错误信息
        console.error("Failed to save template config:", result);
      }
    } catch (error) {
      console.error("Failed to save template config:", error);
    } finally {
      setSaving(false);
    }
  };

  // 处理关闭
  const handleClose = () => {
    if (readOnly) {
      // 只读模式直接关闭，无需确认
      onClose();
      return;
    }
    if (hasChanges) {
      // 可以添加确认对话框
      if (window.confirm("您有未保存的更改，确定要关闭吗？")) {
        setHasChanges(false);
        const resetConfig = initialConfig || "";
        configRef.current = resetConfig;
        setConfig(resetConfig);
        onClose();
      }
    } else {
      onClose();
    }
  };

  // 获取数据源/数据集列信息（任务关联数据源时可能无 data_columns，传空数组）
  const columns = selectedDataSource?.data_columns || [];

  const getSmartGenerateSupport = () => {
    const category = String(selectedDataSource?.category || "").toLowerCase();
    const dataStructure = String(selectedDataSource?.data_structure || "").toLowerCase();
    if (!selectedDataSource?.id) {
      return { supported: false, reason: "请先选择数据源后再进行代码智能生成" };
    }
    if (["time_series", "time_series_multi"].includes(dataStructure)) {
      return { supported: true, reason: "" };
    }
    if (!["image", "audio", "video", "table", "structure", "text"].includes(category)) {
      return { supported: false, reason: "当前仅支持图像/音频/视频、文本、结构化和时间序列数据智能生成" };
    }
    return { supported: true, reason: "" };
  };
  const smartGenerateSupport = getSmartGenerateSupport();

  const labelsConfigured = (formData?.labels || []).length > 0;

  const getTemplateDescription = () => {
    return template?.description || template?.task || template?.doc_url || "";
  };

  const buildSmartGeneratePromptText = (previewData) => {
    const sampleItems = previewData?.sample_data?.items || [];
    const modelSamplePayload = previewData?.sample_data?.model_sample_payload;
    const sampleType = String(previewData?.sample_data?.type || "").toLowerCase();
    const preferStructuredRecords = sampleType === "structured" && Array.isArray(sampleItems) && sampleItems.length > 0;
    const promptSample = preferStructuredRecords
      ? sampleItems
      : (modelSamplePayload && (Array.isArray(modelSamplePayload) ? modelSamplePayload.length > 0 : true)
        ? modelSamplePayload
        : sampleItems);
    const interfaceSchema = (modelSamplePayload && typeof modelSamplePayload === "object")
      ? (modelSamplePayload.interface_schema || {})
      : {};
    const mediaType = (modelSamplePayload && typeof modelSamplePayload === "object" && modelSamplePayload.media_type)
      ? modelSamplePayload.media_type
      : sampleType;
    const labelValues = (formData?.labels || [])
      .map((item) => item?.value)
      .filter((value) => typeof value === "string" && value.trim().length > 0);

    const promptTemplate = previewData?.prompt_template || LOCAL_SMART_PROMPT_TEMPLATE_FALLBACK;
    return renderSmartPromptTemplate(promptTemplate, {
      template_category: String(formData?.template_category || template?.group || ""),
      template_name: String(template?.title || template?.name || ""),
      template_description: String(getTemplateDescription()),
      label_config: String(configRef.current || config || ""),
      labels: JSON.stringify(labelValues, null, 2),
      media_type: String(mediaType || ""),
      interface_schema: JSON.stringify(interfaceSchema || {}, null, 2),
      sample_items: JSON.stringify(promptSample || [], null, 2),
    });
  };

  const callSmartGenerateApiWithFallback = async ({ action, params = null, body = null }) => {
    const isPreview = action === "preview";
    const methodName = isPreview
      ? "tasks-center-label-config-smart-generate-preview"
      : "tasks-center-label-config-smart-generate";

    try {
      return await api.callApi(methodName, {
        ...(params ? { params } : {}),
        ...(body ? { body } : {}),
        suppressError: true,
      });
    } catch (error) {
      const message = error?.message || "";
      if (!message.includes("Method") || !message.includes("not found")) {
        throw error;
      }

      const base = window.APP_SETTINGS?.hostname || "";
      const path = isPreview
        ? `/api/tasks-center/config/label-config-smart-generate/preview/?data_source_id=${encodeURIComponent(
            params?.data_source_id || "",
          )}${params?.template_id ? `&template_id=${encodeURIComponent(params.template_id)}` : ""}`
        : "/api/tasks-center/config/label-config-smart-generate/";
      const url = `${base}${path}`;
      const response = await fetch(url, {
        method: isPreview ? "GET" : "POST",
        headers: isPreview ? undefined : { "Content-Type": "application/json" },
        credentials: "same-origin",
        ...(isPreview ? {} : { body: JSON.stringify(body || {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status})`);
      }
      return data;
    }
  };

  const buildPreviewTaskDataFromSmartSample = (sampleData) => {
    if (!sampleData || typeof sampleData !== "object") return null;

    const directPreviewTaskData = sampleData.preview_task_data;
    if (directPreviewTaskData && typeof directPreviewTaskData === "object") {
      return directPreviewTaskData;
    }

    const sampleType = String(sampleData.type || "").toLowerCase();
    const sampleItems = Array.isArray(sampleData.items) ? sampleData.items : [];
    const firstItem = sampleItems[0] && typeof sampleItems[0] === "object" ? sampleItems[0] : null;
    const modelSamplePayload = sampleData.model_sample_payload && typeof sampleData.model_sample_payload === "object"
      ? sampleData.model_sample_payload
      : {};
    const taskDataSchema = modelSamplePayload?.interface_schema?.task_data || {};
    const keys = Object.keys(taskDataSchema || {})
      .map((key) => String(key || "").trim())
      .filter(Boolean)
      .map((key) => (key.startsWith("$") ? key.slice(1) : key))
      .filter(Boolean);
    const previewUrl = firstItem?.preview_url || modelSamplePayload?.preview_url || "";

    if (keys.length > 0 && previewUrl) {
      return keys.reduce((result, key) => {
        result[key] = previewUrl;
        return result;
      }, {});
    }

    if (sampleType === "structured" && firstItem && !firstItem.preview_url) {
      return firstItem;
    }

    if (sampleType === "text_info") {
      const source = firstItem && typeof firstItem === "object" ? firstItem : modelSamplePayload;
      if (source && typeof source === "object") {
        const content = source.content_head_5k || "";
        const suffix = source.source_file_suffix || "";
        const renderType = source.render_type || "plain_text";
        if (renderType === "pdf" && source.preview_url) {
          return {
            pdf: source.preview_url,
            file_suffix: suffix,
            text_render_type: renderType,
          };
        }
        const next = {
          text: content,
          data_file_content: content,
          file_suffix: suffix,
          text_render_type: renderType,
        };
        if (renderType === "markdown") {
          next.markdown_text = content;
        } else if (renderType === "code") {
          next.code_text = content;
          next.code_language = source.code_language || "text";
        }
        return next;
      }
    }

    return null;
  };

  const fetchSmartPreviewData = async () => {
    const templateId = formData?.template_id || template?.title || template?.name || "";
    const response = await callSmartGenerateApiWithFallback({
      action: "preview",
      params: {
        data_source_id: selectedDataSource?.id,
        ...(templateId ? { template_id: templateId } : {}),
      },
    });
    const data = response?.response || response || {};
    const normalized = {
      supported: !!data.supported,
      unsupported_reason: data.unsupported_reason || "",
      sample_data: data.sample_data || { type: "", items: [] },
      prompt_template: data.prompt_template || "",
    };
    setSmartPreviewData(normalized);
    setPreviewTaskData(buildPreviewTaskDataFromSmartSample(normalized.sample_data));
    return normalized;
  };

  useEffect(() => {
    if (!open || !selectedDataSource?.id) {
      setPreviewTaskData(null);
      return;
    }

    let cancelled = false;
    const loadPreviewTaskData = async () => {
      try {
        await fetchSmartPreviewData();
        if (cancelled) return;
      } catch (error) {
        if (!cancelled) {
          setPreviewTaskData(null);
        }
      }
    };
    loadPreviewTaskData();
    return () => {
      cancelled = true;
    };
  }, [open, selectedDataSource?.id]);

  const handleOpenSmartGenerateModal = async () => {
    if (!smartGenerateSupport.supported) {
      return;
    }
    setSmartGenerateModalOpen(true);
    setSmartPreviewLoading(true);
    try {
      const normalized = await fetchSmartPreviewData();
      setSmartPromptText(buildSmartGeneratePromptText(normalized));
    } catch (error) {
      console.error("Failed to load smart-generate preview:", error);
      setSmartPreviewData({
        supported: false,
        unsupported_reason: "获取样例数据失败",
        sample_data: { type: "", items: [] },
        prompt_template: "",
      });
      setSmartPromptText("");
    } finally {
      setSmartPreviewLoading(false);
    }
  };

  const handleSmartGenerateCode = async (promptTextOverride) => {
    setSmartGenerating(true);
    try {
      const latestPromptText = typeof promptTextOverride === "string" ? promptTextOverride : smartPromptText;
      const response = await callSmartGenerateApiWithFallback({
        action: "generate",
        body: {
          data_source_id: selectedDataSource?.id,
          template_id: formData?.template_id || template?.title || template?.name || "",
          template_category: formData?.template_category || template?.group || "",
          template_name: template?.title || template?.name || "",
          template_description: getTemplateDescription(),
          label_config: configRef.current || config || "",
          prompt_text: latestPromptText || "",
        },
      });
      const data = response?.response || response || {};
      const generatedCode = data.generated_code || "";
      if (!generatedCode) {
        throw new Error("未生成有效代码");
      }
      configRef.current = generatedCode;
      setConfig(generatedCode);
      // ConfigPage 组件内部只在初始挂载时读取 config，这里通过 key 强制重建以立即显示新代码
      setConfigPageKey((prev) => prev + 1);
      setHasChanges(true);
      if (onUpdate) onUpdate(generatedCode);
      setSmartGenerateModalOpen(false);
      toast?.show({ message: "代码智能生成成功，已替换当前配置", type: ToastType.success });
    } catch (error) {
      console.error("Failed to smart-generate label config:", error);
      toast?.show({ message: error?.message || "代码智能生成失败", type: ToastType.error });
    } finally {
      setSmartGenerating(false);
    }
  };

  // 创建一个虚拟项目对象用于ConfigPage
  // 如果任务ID不存在，使用临时ID（API调用可能会失败，但不影响配置编辑）
  const virtualProject = {
    id: "temp-template-config", // 临时ID，用于配置模板
    title: formData.task_name || template?.title || template?.name || "模板配置",
  };

  if (!open) return null;

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={handleClose}>
      <div
        className={cn("task-config-wizard").elem("template-config-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
        style={{ width: "90vw", height: "90vh", maxWidth: "1400px", maxHeight: "900px" }}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>
            {readOnly ? "查看模板配置" : "配置模板"} - {resolveTemplateChineseName()}
            {!readOnly && hasChanges && <span style={{ color: "#ff4d4f", marginLeft: "8px" }}>*</span>}
          </div>
          <Button onClick={handleClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div
          className={cn("task-config-wizard").elem("modal-content").toClassName()}
          style={{ height: "calc(90vh - 120px)", overflow: "auto" }}
        >
          <div className={cn("task-config-wizard").elem("smart-generate-toolbar").toClassName()}>
            {canSmartGenerate && (
            <span
              className={cn("task-config-wizard").elem("smart-generate-trigger-wrap").toClassName()}
              title={!smartGenerateSupport.supported ? smartGenerateSupport.reason : ""}
            >
              <Button
                onClick={handleOpenSmartGenerateModal}
                look="outlined"
                size="small"
                disabled={readOnly || !smartGenerateSupport.supported}
              >
                代码智能生成
              </Button>
            </span>
            )}
          </div>
          <ConfigPage
            key={`template-config-${configPageKey}`}
            config={config}
            columns={columns}
            project={virtualProject}
            onUpdate={readOnly ? () => {} : handleConfigUpdate}
            onSaveClick={readOnly ? undefined : handleSave}
            disableSaveButton={true}
            show={true}
            hasChanges={readOnly ? false : hasChanges}
            api={api}
            hideDataSeriesButton={true}
            hideBrowseTemplatesButton={true}
            stableCodeEditor={true}
            useNativeCodeEditor={true}
            readOnly={readOnly}
            hideCodeMode={hideCodeMode}
            sampleImage={template?.image || "/static/samples/sample.jpg"}
            previewTaskData={previewTaskData}
          />
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          {readOnly ? (
            <Button onClick={handleClose} look="primary">
              关闭
            </Button>
          ) : (
            <>
              <Button onClick={handleClose} look="outlined">
                取消
              </Button>
              <Button onClick={handleSave} look="primary" waiting={saving}>
                {saving ? "保存中..." : "确定"}
              </Button>
            </>
          )}
        </div>
      </div>
      <LabelConfigSmartGenerateModal
        open={smartGenerateModalOpen}
        loading={smartPreviewLoading}
        generating={smartGenerating}
        labelsConfigured={labelsConfigured}
        previewData={smartPreviewData}
        promptText={smartPromptText}
        onPromptChange={setSmartPromptText}
        onClose={() => setSmartGenerateModalOpen(false)}
        onGenerate={handleSmartGenerateCode}
      />
    </div>
  );
};

const LabelConfigSmartGenerateModal = ({
  open,
  loading = false,
  generating = false,
  labelsConfigured = false,
  previewData,
  promptText = "",
  onPromptChange,
  onClose,
  onGenerate,
}) => {
  if (!open) return null;

  const supported = !!previewData?.supported;
  const unsupportedReason = previewData?.unsupported_reason || "";
  const sampleItems = previewData?.sample_data?.items || [];
  const modelSamplePayload = previewData?.sample_data?.model_sample_payload;
  const sampleType = String(previewData?.sample_data?.type || "").toLowerCase();
  const preferStructuredRecords = sampleType === "structured" && Array.isArray(sampleItems) && sampleItems.length > 0;
  const previewPayload = preferStructuredRecords
    ? sampleItems
    : (modelSamplePayload && (Array.isArray(modelSamplePayload) ? modelSamplePayload.length > 0 : true)
      ? modelSamplePayload
      : sampleItems);
  const hasPreviewPayload = Array.isArray(previewPayload)
    ? previewPayload.length > 0
    : Boolean(previewPayload && Object.keys(previewPayload).length > 0);
  const firstMediaItem = Array.isArray(sampleItems) ? sampleItems[0] : null;
  const mediaPreviewUrl = firstMediaItem?.preview_url || "";
  const showMediaPreview = ["image", "audio", "video"].includes(sampleType) && !!mediaPreviewUrl;
  const textSampleSource = firstMediaItem && typeof firstMediaItem === "object" ? firstMediaItem : modelSamplePayload;
  const textRenderType = String(textSampleSource?.render_type || "").toLowerCase();
  const textPreviewContent = String(textSampleSource?.content_head_5k || "");
  const textCodeLanguage = String(textSampleSource?.code_language || "text");
  const showTextPreview = sampleType === "text_info" && !!textPreviewContent;
  const canGenerate =
    supported &&
    (hasPreviewPayload || showTextPreview) &&
    !!String(promptText || "").trim() &&
    !generating &&
    !loading;

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("smart-generate-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>代码智能生成确认</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          <div className={cn("task-config-wizard").elem("smart-generate-status").toClassName()}>
            {labelsConfigured ? "标签已配置" : "标签未配置（仅提示，不影响本次智能生成）"}
          </div>

          {!supported && (
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              {unsupportedReason || "当前数据类型暂不支持代码智能生成"}
            </div>
          )}

          {loading ? (
            <div className={cn("task-config-wizard").elem("loading").toClassName()}>样例加载中...</div>
          ) : (
            <div className={cn("task-config-wizard").elem("smart-generate-content").toClassName()}>
              <div className={cn("task-config-wizard").elem("smart-generate-preview").toClassName()}>
                <div className={cn("task-config-wizard").elem("smart-generate-preview-title").toClassName()}>
                  发送给大模型的范例数据预览（与实际发送一致）
                </div>
                {showMediaPreview && (
                  <div className={cn("task-config-wizard").elem("smart-generate-media").toClassName()}>
                    {sampleType === "image" && (
                      <img
                        src={mediaPreviewUrl}
                        alt={firstMediaItem?.name || "sample-image"}
                        className={cn("task-config-wizard").elem("smart-generate-image").toClassName()}
                      />
                    )}
                    {sampleType === "audio" && (
                      <audio
                        src={mediaPreviewUrl}
                        controls
                        preload="metadata"
                        className={cn("task-config-wizard").elem("smart-generate-audio").toClassName()}
                      />
                    )}
                    {sampleType === "video" && (
                      <video
                        src={mediaPreviewUrl}
                        controls
                        preload="metadata"
                        className={cn("task-config-wizard").elem("smart-generate-video").toClassName()}
                      />
                    )}
                  </div>
                )}
                {showTextPreview && (
                  <div className={cn("task-config-wizard").elem("smart-generate-text-preview").toClassName()}>
                    {textRenderType === "markdown" ? (
                      <div className={cn("task-config-wizard").elem("markdown-content").toClassName()}>
                        <ReactMarkdown>{textPreviewContent}</ReactMarkdown>
                      </div>
                    ) : (
                      <pre className={cn("task-config-wizard").elem("smart-generate-json").toClassName()}>
                        <code className={`language-${textCodeLanguage}`}>{textPreviewContent}</code>
                      </pre>
                    )}
                  </div>
                )}
                {hasPreviewPayload ? (
                  <pre className={cn("task-config-wizard").elem("smart-generate-json").toClassName()}>
                    {JSON.stringify(previewPayload, null, 2)}
                  </pre>
                ) : (
                  <div className={cn("task-config-wizard").elem("empty-text").toClassName()}>未获取到可发送的范例数据</div>
                )}
              </div>

              <div className={cn("task-config-wizard").elem("smart-generate-prompt-split").toClassName()}>
                <div className={cn("task-config-wizard").elem("prompt-pane").toClassName()}>
                  <div className={cn("task-config-wizard").elem("prompt-pane-title").toClassName()}>
                    系统生成提示词（可编辑）
                  </div>
                  <div className={cn("task-config-wizard").elem("prompt-editor-wrap").toClassName()}>
                    <TextArea
                      value={promptText}
                      onChange={(e) => onPromptChange?.(e.target.value)}
                      rows={20}
                      placeholder="请输入用于代码智能生成的提示词"
                      className={cn("task-config-wizard").elem("prompt-editor-textarea").toClassName()}
                    />
                  </div>
                </div>

                <div className={cn("task-config-wizard").elem("prompt-pane").toClassName()}>
                  <div className={cn("task-config-wizard").elem("prompt-pane-title").toClassName()}>提示词预览</div>
                  <div className={cn("task-config-wizard").elem("prompt-preview-wrap").toClassName()}>
                    <div className={cn("task-config-wizard").elem("markdown-content").toClassName()}>
                      {promptText ? (
                        <ReactMarkdown>{promptText}</ReactMarkdown>
                      ) : (
                        <div className={cn("task-config-wizard").elem("empty-text").toClassName()}>暂无提示词内容</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
          <Button onClick={() => onGenerate?.(promptText)} look="primary" disabled={!canGenerate} waiting={generating}>
            {generating ? "生成中..." : "生成"}
          </Button>
        </div>
      </div>
    </div>
  );
};

const PreAnnotatePromptModal = ({
  open,
  loading = false,
  promptText,
  readOnly = false,
  onSmartGenerate,
  onSave,
  onClose,
}) => {
  const [editText, setEditText] = useState(promptText || "");
  const [saving, setSaving] = useState(false);
  const [smartGenerating, setSmartGenerating] = useState(false);
  const previewRef = useRef(null);
  const editorWrapRef = useRef(null);
  const syncFromRef = useRef(null);

  useEffect(() => {
    setEditText(promptText || "");
  }, [promptText, open]);

  const handleSave = async () => {
    if (readOnly || !onSave) return;
    setSaving(true);
    try {
      await onSave(editText || "");
    } finally {
      setSaving(false);
    }
  };

  const handleSmartGenerate = async () => {
    if (readOnly || !onSmartGenerate) return;
    const hasExisting = Boolean(editText?.trim());
    if (hasExisting) {
      const ok = window.confirm("当前已存在提示词，点击智能生成将清空并更新提示词内容，是否继续？");
      if (!ok) return;
    }
    setSmartGenerating(true);
    try {
      const generatedPrompt = await onSmartGenerate();
      if (typeof generatedPrompt === "string") {
        setEditText(generatedPrompt);
      }
    } catch (error) {
      console.error("Failed to smart-generate prompt:", error);
    } finally {
      setSmartGenerating(false);
    }
  };

  const syncScrollByRatio = (sourceEl, targetEl) => {
    if (!sourceEl || !targetEl) return;
    const sourceMax = sourceEl.scrollHeight - sourceEl.clientHeight;
    const targetMax = targetEl.scrollHeight - targetEl.clientHeight;
    const ratio = sourceMax > 0 ? sourceEl.scrollTop / sourceMax : 0;
    targetEl.scrollTop = ratio * Math.max(targetMax, 0);
  };

  const handleEditorScroll = (e) => {
    if (syncFromRef.current === "preview") return;
    syncFromRef.current = "editor";
    syncScrollByRatio(e.currentTarget, previewRef.current);
    requestAnimationFrame(() => {
      if (syncFromRef.current === "editor") syncFromRef.current = null;
    });
  };

  const handlePreviewScroll = (e) => {
    if (syncFromRef.current === "editor") return;
    const editorEl = editorWrapRef.current?.querySelector("textarea");
    if (!editorEl) return;
    syncFromRef.current = "preview";
    syncScrollByRatio(e.currentTarget, editorEl);
    requestAnimationFrame(() => {
      if (syncFromRef.current === "preview") syncFromRef.current = null;
    });
  };

  if (!open) return null;

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("preannotate-prompt-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>生成提示词</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div
          className={`${cn("task-config-wizard").elem("modal-content").toClassName()} ${cn("task-config-wizard").elem("preannotate-prompt-content").toClassName()}`}
        >
          {loading ? (
            <div className={cn("task-config-wizard").elem("loading").toClassName()}>加载中...</div>
          ) : readOnly ? (
            <div
              className={cn("task-config-wizard").elem("prompt-preview-wrap").toClassName()}
              ref={previewRef}
            >
              <div className={cn("task-config-wizard").elem("markdown-content").toClassName()}>
                {editText ? (
                  <ReactMarkdown>{editText}</ReactMarkdown>
                ) : (
                  <div className={cn("task-config-wizard").elem("empty-text").toClassName()}>暂无预标注提示词，请先生成。</div>
                )}
              </div>
            </div>
          ) : (
            <div className={cn("task-config-wizard").elem("prompt-split").toClassName()}>
              <div className={cn("task-config-wizard").elem("prompt-pane").toClassName()}>
                <div className={cn("task-config-wizard").elem("prompt-pane-title-row").toClassName()}>
                  <div className={cn("task-config-wizard").elem("prompt-pane-title").toClassName()}>提示词内容（支持 markdown）</div>
                  <Button onClick={handleSmartGenerate} look="outlined" size="small" waiting={smartGenerating}>
                    {smartGenerating ? "智能生成中..." : "智能生成"}
                  </Button>
                </div>
                <div className={cn("task-config-wizard").elem("prompt-editor-wrap").toClassName()} ref={editorWrapRef}>
                  <TextArea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onScroll={handleEditorScroll}
                    rows={24}
                    placeholder="请输入预标注提示词"
                    className={cn("task-config-wizard").elem("prompt-editor-textarea").toClassName()}
                  />
                </div>
              </div>

              <div className={cn("task-config-wizard").elem("prompt-pane").toClassName()}>
                <div className={cn("task-config-wizard").elem("prompt-pane-title").toClassName()}>提示词预览</div>
                <div
                  className={cn("task-config-wizard").elem("prompt-preview-wrap").toClassName()}
                  ref={previewRef}
                  onScroll={handlePreviewScroll}
                >
                  <div className={cn("task-config-wizard").elem("markdown-content").toClassName()}>
                    {editText ? (
                      <ReactMarkdown>{editText}</ReactMarkdown>
                    ) : (
                      <div className={cn("task-config-wizard").elem("empty-text").toClassName()}>暂无预标注提示词，请先生成。</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          {readOnly ? (
            <Button onClick={onClose} look="primary">
              关闭
            </Button>
          ) : (
            <>
              <Button onClick={onClose} look="outlined">
                关闭
              </Button>
              <Button onClick={handleSave} look="primary" waiting={saving}>
                {saving ? "保存中..." : "保存"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
