import React, { useState, useEffect, useRef, useMemo } from "react";
import { Button, Select } from "@humansignal/ui";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { cn } from "../../utils/bem";
import "../../components/Form/Elements/Input/Input.scss";
import "./TaskConfigWizard.scss";
import { ConfigPage } from "../../pages/CreateProject/Config/Config";

const STEPS = [
  { id: 1, title: "基本信息", description: "完成任务基础信息录入，明确任务定位（*为必填项）" },
  { id: 2, title: "数据集和成员管理", description: "选择任务所需的数据集并管理任务成员(*为必填项)" },
  { id: 3, title: "标注配置", description: "选择模板并配置标注操作规则与AI预标注辅助功能，提升标注效率（*为必填项）" },
  { id: 4, title: "质检配置", description: "复用平台数据标准，配置项目级质检规则，确保标注成果合规（*为必填项）" },
  { id: 5, title: "审核配置", description: "配置项目标注成果的审核流程、人员分工与异议处理规则（*为必填项）" },
];

export const TaskConfigWizard = ({ open, onClose, taskId = null, onSuccess, readOnly: externalReadOnly = false }) => {
  const api = React.useContext(ApiContext);
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [annotators, setAnnotators] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [qualityCheckers, setQualityCheckers] = useState([]);
  const [datasets, setDatasets] = useState([]);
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

    // 步骤2: 数据集和成员管理
    dataset_id: null,
    task_members: [], // [{user_id, role, username, first_name, last_name}]

    // 步骤3: 标注配置（包含模板选择和标注配置）
    template_category: "Computer Vision",
    template_id: "",
    label_config: "", // 模板配置XML
    preannotation_enabled: false,
    preannotation_model_id: null,
    confidence_threshold: null,
    label_system_id: null,
    labels: [], // 标签列表 [{value, background, ...}]

    // 步骤2 第3部分 & 步骤4 共用: 标注重叠配置（位于步骤2，默认标注员数量为1）
    annotator_count_per_task: 1,
    calculate_consistency: false,
    consistency_threshold: 70,
    // 步骤2 第4部分: 任务排序方法
    task_sort_method: "id_asc", // 'id_asc' | 'random' | 'prediction_score'
    // 步骤4: 质检配置
    // 1. 基础质量规则
    min_quality_score: 95,
    manual_check_percentage: 25,
    expert_quality_config: [], // [{ expert_id, expert_name?, tag_list: [label value] }]
    // 3. 标注员基准评估
    enable_benchmark_assessment: false,
    benchmark_threshold: null,
    benchmark_fail_action: null, // 'suspend' or 'reduce_task'
    // 4. 质量权重配置
    quality_weights: {}, // { label_value: weight }
    // 5. 低质量任务处理
    low_quality_action: null, // 'reassign' or 'return' or 'manual_review'
    return_correction_count: 1, // 当low_quality_action为'return'时使用
    // 6. 标注员任务量限制
    limit_annotator_workload: false,
    max_daily_tasks: null,
    auto_suspend_on_limit: false,

    // 步骤5: 审核配置
    // 1. 审核基础规则
    review_mode: "sequential", // 'sequential' | 'parallel'
    min_reviewers: 2,
    require_manager_approval: true,
    auto_assign_reviewers: true,
    // 2. 审核完成条件
    review_completion_condition: "at_least_one", // 'at_least_one' | 'all_pass' | 'sampling'
    sampling_review_percentage: 20,
    // 3. 拒绝/整改策略
    reject_action: "remove_from_queue", // 'return_to_annotator' | 'remove_from_queue' | 'reviewer_choice'
    correction_limit: "2", // '1' | '2' | 'unlimited'
    require_reject_reason: true,
    // 4. 审核任务范围与排序
    review_manual_only: false,
    review_completed_only: true,
    review_sort_mode: "random", // 'id_asc' | 'random'
    // 5. 审核辅助参考
    show_consistency_diff: true,
    show_standard_ref: true,
  });

  // 加载数据
  useEffect(() => {
    if (open) {
      loadAnnotators();
      loadReviewers();
      loadQualityCheckers();
      loadDatasets();
      loadTemplates();
      if (taskId) {
        loadTaskConfig();
      }
    }
  }, [open, taskId]);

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

  const loadReviewers = async () => {
    try {
      const response = await api.callApi("tasks-center-reviewers", {
        suppressError: false,
      });
      // callApi返回的是包装后的响应，数据可能在response.response或直接是response
      const data = response?.response || response || [];
      setReviewers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load reviewers:", error);
      setReviewers([]);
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

  const loadTaskConfig = async () => {
    try {
      setLoading(true);
      const response = await api.callApi("tasks-center-config-retrieve", {
        params: { pk: taskId },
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
        dataset_id: data.dataset_id || data.data_source_id || null, // 兼容旧数据
        task_members: data.task_members || [],
        template_category: data.template_category || "Computer Vision",
        template_id: data.template_id || "",
        label_config: data.label_config || "", // 加载已保存的标注配置
        preannotation_enabled: data.preannotation_enabled || false,
        preannotation_model_id: data.preannotation_model_id || null,
        confidence_threshold: data.confidence_threshold || null,
        label_system_id: data.label_system_id || null,
        labels: data.labels || [],
        // 步骤4: 质检配置（抽样检查比例存于 manual_check_percentage）
        min_quality_score: data.min_quality_score ?? 95,
        manual_check_percentage: data.manual_check_percentage ?? data.sampling_check_percentage ?? 25,
        expert_quality_config: data.expert_quality_config || [],
        annotator_count_per_task: data.annotator_count_per_task ?? 1,
        calculate_consistency: data.calculate_consistency ?? false,
        consistency_threshold: data.consistency_threshold ?? 70,
        task_sort_method: data.task_sort_method || "id_asc",
        enable_benchmark_assessment: data.enable_benchmark_assessment ?? false,
        benchmark_threshold: data.benchmark_threshold ?? null,
        benchmark_fail_action: data.benchmark_fail_action ?? null,
        quality_weights: data.quality_weights || {},
        low_quality_action: data.low_quality_action ?? null,
        return_correction_count: data.return_correction_count ?? 1,
        limit_annotator_workload: data.limit_annotator_workload ?? false,
        max_daily_tasks: data.max_daily_tasks ?? null,
        auto_suspend_on_limit: data.auto_suspend_on_limit ?? false,
        // 步骤5: 审核配置
        review_mode: data.review_mode || "sequential",
        min_reviewers: data.min_reviewers ?? 2,
        require_manager_approval: data.require_manager_approval ?? true,
        auto_assign_reviewers: data.auto_assign_reviewers ?? true,
        review_completion_condition: data.review_completion_condition || "at_least_one",
        sampling_review_percentage: data.sampling_review_percentage ?? 20,
        reject_action: data.reject_action || "remove_from_queue",
        correction_limit: data.correction_limit || "2",
        require_reject_reason: data.require_reject_reason ?? true,
        review_manual_only: data.review_manual_only ?? false,
        review_completed_only: data.review_completed_only ?? true,
        review_sort_mode: data.review_sort_mode || "random",
        show_consistency_diff: data.show_consistency_diff ?? true,
        show_standard_ref: data.show_standard_ref ?? true,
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

  const handleSaveDraft = async () => {
    try {
      setLoading(true);
      const payload = { ...formData, save_as_draft: true };

      if (taskId) {
        await api.callApi("tasks-center-config-update", {
          params: { pk: taskId },
          body: payload,
        });
      } else {
        await api.callApi("tasks-center-config-create", {
          body: payload,
        });
      }

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Failed to save draft:", error);
      alert("保存草稿失败，请重试");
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
      const payload = { ...formData, save_as_draft: false };

      if (taskId) {
        await api.callApi("tasks-center-config-update", {
          params: { pk: taskId },
          body: payload,
        });
      } else {
        await api.callApi("tasks-center-config-create", {
          body: payload,
        });
      }

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Failed to submit:", error);
      alert("提交失败，请检查必填项");
    } finally {
      setLoading(false);
    }
  };

  const validateCurrentStep = () => {
    const step = currentStep;

    if (step === 1) {
      if (!formData.task_name) {
        alert("请填写任务名称");
        return false;
      }
      // 判断任务负责人至少要选择1个
      if (!formData.task_managers || formData.task_managers.length === 0) {
        alert("请至少选择一个任务负责人");
        return false;
      }
    } else if (step === 2) {
      if (!formData.dataset_id) {
        alert("请选择数据集");
        return false;
      }
      const annotatorCount = (formData.task_members || []).filter((m) => m.role === "标注员").length;
      const maxAllowed = Math.min(3, Math.max(1, annotatorCount));
      const currentCount = formData.annotator_count_per_task ?? 1;
      if (annotatorCount > 0 && currentCount > maxAllowed) {
        alert(`单个任务分配标注员数量不能大于任务成员中的标注员数量（当前标注员 ${annotatorCount} 人，请选择不超过 ${maxAllowed} 人）`);
        return false;
      }
    } else if (step === 3) {
      // 标注配置验证（包含模板选择和标注配置）
      if (!formData.template_id) {
        alert("请选择模板");
        return false;
      }
      if (formData.preannotation_enabled) {
        if (!formData.preannotation_model_id || formData.confidence_threshold === null) {
          alert("开启预标注时，必须选择预标注模型和设置置信度阈值");
          return false;
        }
      }
    } else if (step === 4) {
      // 质检配置验证
    } else if (step === 5) {
      // 审核配置验证（根据新需求，可能不需要必填验证，或者验证逻辑待定）
      // 暂时不进行验证，允许保存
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
          <Step2Dataset
            formData={formData}
            updateFormData={updateFormData}
            datasets={datasets}
            api={api}
            annotators={annotators}
            readOnly={readOnly}
          />
        );
      case 3:
        return (
          <Step3Annotation
            formData={formData}
            updateFormData={updateFormData}
            templates={templates}
            datasets={datasets}
            selectedCategory={selectedTemplateCategory}
            onCategoryChange={setSelectedTemplateCategory}
            readOnly={readOnly}
            taskId={taskId}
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
      case 5:
        return (
          <Step5Review
            formData={formData}
            updateFormData={updateFormData}
            reviewers={reviewers}
            annotators={annotators}
            onSave={handleSaveDraft}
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
                  步骤{currentStep}/5：{STEPS[currentStep - 1].title}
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
                        <div className={cn("task-config-wizard").elem("step-index").toClassName()}>{step.id}/5</div>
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
          <label>任务描述</label>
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
                      alert("计划完成时间不能早于计划启动时间，已清空完成时间");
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
                      alert("计划完成时间不能早于计划启动时间");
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

// 步骤2: 数据集和成员管理
const Step2Dataset = ({ formData, updateFormData, datasets, api, annotators, readOnly = false }) => {
  const [datasetModalOpen, setDatasetModalOpen] = useState(false);
  const [selectedDataset, setSelectedDataset] = useState(null);
  const [datasetList, setDatasetList] = useState([]);
  const [datasetSearchName, setDatasetSearchName] = useState("");
  const [datasetGroupFilter, setDatasetGroupFilter] = useState("");
  const [datasetCategoryFilter, setDatasetCategoryFilter] = useState("");
  const [selectedDatasetId, setSelectedDatasetId] = useState(null);
  const [addMemberModalOpen, setAddMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [memberSearchName, setMemberSearchName] = useState("");
  const [memberSearchInput, setMemberSearchInput] = useState(""); // 搜索输入框的值
  const [memberRoleFilter, setMemberRoleFilter] = useState("");
  const [allUsers, setAllUsers] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [recommendedRoles, setRecommendedRoles] = useState({}); // 智能推荐选中的用户角色：userId -> "标注员"|"审核员"|"质检员"
  const [recommendLoading, setRecommendLoading] = useState(false); // 智能推荐请求中
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 10;
  const [scenarioList, setScenarioList] = useState([]); // 业务场景列表，用于展示数据源关联的场景标签（参考 DatasetConfigModal）

  // 加载业务场景列表（用于展示数据源关联的业务场景，与数据集信息查询时一致）
  useEffect(() => {
    let cancelled = false;
    api
      .callApi("dataSourceScenarioList", { suppressError: true })
      .then((res) => {
        if (cancelled) return;
        const data = res?.response ?? res ?? [];
        setScenarioList(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setScenarioList([]);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  // 加载选中的数据集
  useEffect(() => {
    const loadSelectedDataset = async () => {
      if (formData.dataset_id) {
        try {
          const response = await api.callApi("dataset", {
            params: { id: formData.dataset_id },
          });
          const data = response?.response || response || {};
          setSelectedDataset(data);
        } catch (error) {
          console.error("Failed to load dataset:", error);
          setSelectedDataset(null);
        }
      } else {
        setSelectedDataset(null);
      }
    };
    loadSelectedDataset();
  }, [formData.dataset_id, api]);

  // 获取数据集数据源连接地址（从数据源连接配置中提取）
  const getDataSourceUrl = (dataset) => {
    if (!dataset || !dataset.data_source) return "";
    // 数据集包含data_source_connection_url字段，直接使用
    if (dataset.data_source_connection_url) {
      return dataset.data_source_connection_url;
    }
    return "";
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
    // 如果已经是中文，直接返回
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
    const groupMap = {
      bim: "BIM类数据集",
      construction_safety: "施工安全类",
      general: "通用类",
    };
    return groupMap[group] || group || "-";
  };

  // 获取所有用户（使用 /api/users 接口）- 只在弹窗打开且没有搜索条件时加载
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

  // 加载数据集列表（用于数据集选择弹窗）
  useEffect(() => {
    const loadDatasetList = async () => {
      if (datasetModalOpen) {
        try {
          const params = {};
          if (datasetSearchName) {
            params.search = datasetSearchName;
          }
          if (datasetGroupFilter) {
            params.group = datasetGroupFilter;
          }
          if (datasetCategoryFilter) {
            // 将中文转换为英文
            const categoryMap = {
              图像: "image",
              文本: "text",
              音频: "audio",
              视频: "video",
              表格: "table",
              点云: "point_cloud",
            };
            params.category = categoryMap[datasetCategoryFilter] || datasetCategoryFilter;
          }

          const response = await api.callApi("datasetsList", { params });
          const data = response?.response || response || {};
          setDatasetList(Array.isArray(data) ? data : data.results || []);

          // 初始化选中状态
          if (formData.dataset_id) {
            setSelectedDatasetId(formData.dataset_id);
          }
        } catch (error) {
          console.error("Failed to load datasets:", error);
          setDatasetList([]);
        }
      }
    };
    loadDatasetList();
  }, [datasetModalOpen, datasetSearchName, datasetGroupFilter, datasetCategoryFilter, api, formData.dataset_id]);

  // 打开数据集选择弹窗
  const handleOpenDatasetModal = () => {
    setDatasetModalOpen(true);
    setDatasetSearchName("");
    setDatasetGroupFilter("");
    setDatasetCategoryFilter("");
    setSelectedDatasetId(formData.dataset_id || null);
  };

  // 选择数据集
  const handleSelectDataset = (dataset) => {
    updateFormData("dataset_id", dataset.id);
    setSelectedDataset(dataset);
    setDatasetModalOpen(false);
  };

  // 获取所有分组选项
  const allGroups = [
    { value: "bim", label: "BIM类数据集" },
    { value: "construction_safety", label: "施工安全类" },
    { value: "general", label: "通用类" },
  ];

  // 获取所有数据类型选项
  const allCategories = [
    { value: "图像", label: "图像" },
    { value: "文本", label: "文本" },
    { value: "音频", label: "音频" },
    { value: "视频", label: "视频" },
    { value: "表格", label: "表格" },
    { value: "点云", label: "点云" },
  ];

  // 获取质量显示
  const getQualityDisplay = (score) => {
    if (score >= 90) {
      return { text: "优秀", color: "#2e7d32" };
    } else if (score >= 80) {
      return { text: "良好", color: "#1976d2" };
    } else {
      return { text: "待整改", color: "#c62828" };
    }
  };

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

      setAllUsers(allUsersData);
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
      setAllUsers(usersData);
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

  // 智能推荐成员：确认后先清空当前选择（负责人保留），再根据数据集场景调用后端推荐并更新已选用户与角色
  const handleSmartRecommend = async () => {
    if (!selectedDataset) return;
    // 先清空当前选择（除任务负责人外；负责人不在 selectedUserIds 中，故直接清空即可）
    setSelectedUserIds([]);
    setRecommendedRoles({});

    const datasetName = selectedDataset.name || "";
    const scenarioIds = selectedDataset.data_source?.business_scenario_ids || [];
    const scenarioNames = scenarioIds
      .map((id) => {
        const s = scenarioList.find((sc) => String(sc.id) === String(id));
        return s ? s.name : "";
      })
      .filter(Boolean);
    const business_scenario_labels = [datasetName, ...scenarioNames];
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
        window.alert(`以下角色未找到合适成员：${emptyRoleNames.join("、")}`);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅在校验上限变化时做 clamping
  }, [annotatorCount, maxAnnotatorSelect]);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      {/* 数据集选择 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 数据集选择</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            数据集 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Button
            onClick={handleOpenDatasetModal}
            look="outlined"
            className={cn("task-config-wizard").elem("dataset-select-btn").toClassName()}
            disabled={readOnly}
          >
            {selectedDataset ? selectedDataset.name : "数据集选择"}
          </Button>
        </div>

        {/* 选中的数据集信息展示：7 项、标签格式、灰底灰黑、label 右对齐/内容左对齐、2 列 */}
        {selectedDataset && (
          <div className={cn("task-config-wizard").elem("dataset-info").toClassName()} style={{ marginTop: "16px" }}>
            <div className={cn("task-config-wizard").elem("dataset-info-content").toClassName()}>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据集名称：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {selectedDataset.name || "-"}
                  </span>
                </div>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据源名称：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {selectedDataset.data_source_name || "-"}
                  </span>
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据集数据量：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {selectedDataset.data_count ?? 0}
                  </span>
                </div>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                    数据源分类：
                  </span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getCategoryDisplay(selectedDataset.data_source_category) || "-"}
                  </span>
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>存储类型：</span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getStorageTypeDisplay(selectedDataset.data_source_storage_type) || "-"}
                  </span>
                </div>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>存储地址：</span>
                  <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                    {getDataSourceUrl(selectedDataset) || "-"}
                  </span>
                </div>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
                <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                  <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>业务场景：</span>
                  <div className={cn("task-config-wizard").elem("dataset-info-tags-wrap").toClassName()}>
                    {(selectedDataset.data_source?.business_scenario_ids || []).length > 0 ? (
                      (selectedDataset.data_source.business_scenario_ids || []).map((id) => {
                        const item = scenarioList.find((s) => String(s.id) === String(id));
                        return (
                          <span
                            key={id}
                            className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}
                          >
                            {item ? item.name : id}
                          </span>
                        );
                      })
                    ) : (
                      <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>-</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 成员管理：必须先选定数据集后才能继续 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div>
            <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 任务成员列表</div>
            {!formData.dataset_id && (
              <div style={{ fontSize: "12px", color: "#8c8c8c", marginTop: "4px" }}>
                请先选择数据集后再进行成员管理
              </div>
            )}
          </div>
          <Button
            onClick={handleOpenAddMemberModal}
            size="small"
            disabled={readOnly || !formData.dataset_id}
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
                    {formData.dataset_id ? '暂无成员，请点击"添加成员"添加' : "请先选择数据集后再添加成员"}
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
                          disabled={readOnly || !formData.dataset_id}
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
                            disabled={readOnly || !formData.dataset_id}
                          >
                            编辑
                          </Button>
                          <Button
                            look="ghost"
                            size="small"
                            onClick={() => handleDeleteMember(member.user_id)}
                            disabled={readOnly || !formData.dataset_id}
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

      {/* 3. 标注重叠配置 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 标注重叠配置</div>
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
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.calculate_consistency || false}
              onChange={(e) => updateFormData("calculate_consistency", e.target.checked)}
              disabled={readOnly}
            />{" "}
            计算标注一致性
          </label>
          {formData.calculate_consistency && (
            <>
              <label style={{ marginTop: "8px", display: "block" }}>一致性阈值：</label>
              <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={formData.consistency_threshold ?? 70}
                  onChange={(e) =>
                    updateFormData("consistency_threshold", e.target.value ? Number.parseInt(e.target.value) : 70)
                  }
                  placeholder="0-100"
                  className={cn("task-config-wizard").elem("input-percent").toClassName()}
                  disabled={readOnly}
                />
                <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
              </div>
              <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                低于该值标记为"低一致性任务"
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4. 任务排序方法 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>4. 任务排序方法</div>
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
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="radio"
              name="task_sort_method"
              value="prediction_score"
              checked={(formData.task_sort_method || "id_asc") === "prediction_score"}
              onChange={(e) => updateFormData("task_sort_method", "prediction_score")}
              disabled={readOnly}
            />{" "}
            预测得分
          </label>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
            任务按模型预测得分排序（得分最低的排在最前面）
          </div>
        </div>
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
            <strong>审核员</strong>：执行审核任务，可查看质量报告
          </li>
          <li>
            <strong>质检员</strong>：执行质量检查，可查看所有任务数据
          </li>
        </ul>
      </div>

      {/* 数据集选择弹窗 */}
      {datasetModalOpen && (
        <DatasetSelectModal
          open={datasetModalOpen}
          onClose={() => setDatasetModalOpen(false)}
          datasets={datasetList}
          allGroups={allGroups}
          selectedDatasetId={selectedDatasetId}
          onSelect={(dataset) => {
            setSelectedDatasetId(dataset.id);
          }}
          searchName={datasetSearchName}
          onSearchNameChange={setDatasetSearchName}
          groupFilter={datasetGroupFilter}
          onGroupFilterChange={setDatasetGroupFilter}
          categoryFilter={datasetCategoryFilter}
          onCategoryFilterChange={setDatasetCategoryFilter}
          getQualityDisplay={getQualityDisplay}
          onConfirm={() => {
            if (selectedDatasetId) {
              const selected = datasetList.find((d) => d.id === selectedDatasetId);
              if (selected) {
                handleSelectDataset(selected);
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
          canSmartRecommend={!!selectedDataset}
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
  datasets,
  selectedCategory,
  onCategoryChange,
  readOnly = false,
  taskId = null,
}) => {
  const api = React.useContext(ApiContext);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState(null);
  const [templateConfigModalOpen, setTemplateConfigModalOpen] = useState(false);
  const [selectedTemplateForConfig, setSelectedTemplateForConfig] = useState(null);
  const [templateConfig, setTemplateConfig] = useState("");

  // 数据源分类到模板类型的映射（根据需求更新）
  const categoryToTemplateGroups = {
    image: ["Computer Vision"],
    text: ["Natural Language Processing", "Conversational AI"],
    audio: ["Audio/Speech Processing", "Conversational AI"],
    video: ["Videos"],
    table: ["Structured Data Parsing"],
    point_cloud: ["Custom Template"], // 点云使用自定义模板（需要特殊处理）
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

  // 获取当前选中的数据集
  const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);

  // 根据数据源分类获取可用的模板类型
  const getAvailableTemplateGroups = () => {
    if (!selectedDataset || !selectedDataset.data_source_category) {
      return []; // 没有选择数据集时，不显示任何可用类型
    }

    // 将中文分类转换为英文key
    const categoryMap = {
      图像: "image",
      文本: "text",
      音频: "audio",
      视频: "video",
      表格: "table",
      点云: "point_cloud",
    };

    const categoryKey = categoryMap[selectedDataset.data_source_category] || "image";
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
    { value: "Custom Template", label: "自定义模板", group: "Custom Template" },
  ];

  // 获取所有模板类型，推荐的排在前面，其他类型也可见可以选择
  const getSortedTemplateCategories = () => {
    // 分离推荐的和其他类型
    const recommended = [];
    const others = [];

    allTemplateCategories.forEach((cat) => {
      // 对于"自定义模板"（点云），如果数据源分类是点云，则作为推荐
      if (cat.value === "Custom Template") {
        const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);
        if (selectedDataset?.data_source_category === "点云") {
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
      } else if (categoryToFilter === "Custom Template") {
        // 自定义模板：返回空数组，因为没有对应的模板
        return false;
      }
      return t.group === categoryToFilter;
    });
  };

  // 获取模板的中文名称
  const getTemplateChineseName = (template) => {
    const title = template.title || template.name || "";
    return templateTitleToChinese[title] || title;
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
    // 先保存选中的模板ID
    updateFormData("template_id", templateKey);
    // 优先使用已保存的配置，如果没有则使用模板的原始配置
    const savedConfig = formData.label_config || "";
    const templateConfigXML = savedConfig || template.config || "";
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
    const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);
    const availableGroups = getAvailableTemplateGroups();

    // 如果选择了数据集且有推荐的模板类型，且还没有选择模板
    if (selectedDataset && availableGroups.length > 0 && !formData.template_id) {
      // 获取推荐的第一个模板类型（可选范围第1个）
      const firstRecommended = availableGroups[0];

      // 如果当前选中的分类不在推荐列表中，或者还没有选择分类，则选择推荐的第一个
      const currentCategory = formData.template_category;
      if (!currentCategory || !availableGroups.includes(currentCategory)) {
        if (firstRecommended) {
          onCategoryChange(firstRecommended);
          updateFormData("template_category", firstRecommended);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDataset?.id, selectedDataset?.data_source_category]);

  // 获取下拉选项
  const categoryOptions = availableTemplateCategories.map((cat) => ({
    value: cat.value,
    label: cat.label,
    disabled: false,
  }));

  // 获取当前选中的模板类型中文名称
  const getCurrentCategoryLabel = () => {
    const category = formData.template_category || selectedCategory;
    const cat = allTemplateCategories.find((c) => c.value === category);
    return cat ? cat.label : category;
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

          {/* 已选择模板的展示 */}
          {selectedTemplate && (
            <div className={cn("task-config-wizard").elem("template-form-row").toClassName()}>
              <label>
                已选择模板 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
              </label>
              <div className={cn("task-config-wizard").elem("template-selected-container").toClassName()}>
                <button
                  type="button"
                  className={cn("task-config-wizard").elem("template-selected-tag").toClassName()}
                  onClick={handleOpenTemplateModal}
                  disabled={readOnly}
                >
                  {getTemplateChineseName(selectedTemplate)}
                </button>
              </div>
            </div>
          )}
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
                预标注模型 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
              </label>
              <Select
                value={formData.preannotation_model_id}
                onChange={(value) => updateFormData("preannotation_model_id", value)}
                options={[]} // TODO: 加载预标注模型列表
                placeholder="请选择预标注模型"
                disabled={readOnly}
              />
            </div>
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                置信度阈值 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={formData.confidence_threshold || ""}
                onChange={(e) => updateFormData("confidence_threshold", Number.parseInt(e.target.value) || null)}
                placeholder="0-100"
                disabled={readOnly}
              />
              <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
                置信度≥阈值的预标注结果可一键确认
              </div>
            </div>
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
          initialConfig={templateConfig}
          onUpdate={handleTemplateConfigUpdate}
          onSave={handleTemplateConfigSave}
          datasets={datasets}
          formData={formData}
          api={api}
          taskId={taskId}
        />
      )}

    </div>
  );
};

// 步骤4: 质检配置
// 需求变更：专家质检相关操作和展示先隐藏，后续可恢复
const EXPERT_QUALITY_VISIBLE = false;
// 临时设计：为 false 时隐藏「3. 质量权重配置」「4. 低质量任务处理」，并将「5. 标注员任务量限制」改为第 3 项。恢复展示时改为 true 即可。
const QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE = false;
const Step4QualityCheck = ({ formData, updateFormData, datasets, api, readOnly = false }) => {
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
      alert("所选专家均已添加，请勿重复添加");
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
              低于此分数的任务将被标记为不合格
            </div>
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>抽样检查比例</label>
            <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
              <Input
                type="number"
                min={0}
                max={100}
                value={formData.manual_check_percentage ?? 25}
                onChange={(e) =>
                  updateFormData("manual_check_percentage", e.target.value ? Number.parseInt(e.target.value) : 25)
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

      {/* 2. 标注员基准评估 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 标注员基准评估</div>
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
                <Select
                  value={formData.benchmark_fail_action || ""}
                  onChange={(value) => updateFormData("benchmark_fail_action", value)}
                  options={[
                    { value: "suspend", label: "暂停标注权限" },
                    { value: "reduce_task", label: "减少任务分配量" },
                  ]}
                  placeholder="请选择处理方式"
                  className={cn("task-config-wizard").elem("select-standard").toClassName()}
                  disabled={readOnly}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* 3. 质量权重配置 - 临时隐藏，QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE 为 true 时展示 */}
      {QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 质量权重配置</div>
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

      {/* 4. 低质量任务处理 - 临时隐藏，QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE 为 true 时展示 */}
      {QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE && (
        <div className={cn("task-config-wizard").elem("section").toClassName()}>
          <div className={cn("task-config-wizard").elem("section-title").toClassName()}>4. 低质量任务处理</div>
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
            针对"低一致性/低于最低分数"的任务：
          </div>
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
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              <input
                type="radio"
                name="low_quality_action"
                value="return"
                checked={formData.low_quality_action === "return"}
                onChange={(e) => updateFormData("low_quality_action", "return")}
                disabled={readOnly}
              />{" "}
              打回原标注员整改
            </label>
            {formData.low_quality_action === "return" && (
              <div style={{ marginTop: "8px", marginLeft: "24px" }}>
                <Select
                  value={formData.return_correction_count || 1}
                  onChange={(value) => updateFormData("return_correction_count", Number.parseInt(value))}
                  options={[
                    { value: 1, label: "1次" },
                    { value: 2, label: "2次" },
                  ]}
                  placeholder="请选择整改次数"
                  className={cn("task-config-wizard").elem("select-standard").toClassName()}
                  disabled={readOnly}
                />
              </div>
            )}
          </div>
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
              标记为"待人工复核"
            </label>
          </div>
        </div>
      )}

      {/* 标注员任务量限制：临时设计下为第 3 项，恢复 3/4 后为第 5 项 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          {QUALITY_WEIGHT_AND_LOW_QUALITY_VISIBLE ? "5. 标注员任务量限制" : "3. 标注员任务量限制"}
        </div>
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
                  value={formData.max_daily_tasks ?? ""}
                  onChange={(e) =>
                    updateFormData("max_daily_tasks", e.target.value ? Number.parseInt(e.target.value) : null)
                  }
                  placeholder="请输入整数"
                  className={cn("task-config-wizard").elem("input-standard").toClassName()}
                  disabled={readOnly}
                />
              </div>
            </div>
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                <input
                  type="checkbox"
                  checked={formData.auto_suspend_on_limit || false}
                  onChange={(e) => updateFormData("auto_suspend_on_limit", e.target.checked)}
                  disabled={readOnly}
                />{" "}
                达限后自动暂停分配新任务
              </label>
            </div>
          </>
        )}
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

// 步骤5: 审核配置
const Step5Review = ({ formData, updateFormData, reviewers, annotators, onSave, readOnly = false }) => {
  // 重置到默认值
  const handleReset = () => {
    updateFormData("review_mode", "sequential");
    updateFormData("min_reviewers", 2);
    updateFormData("require_manager_approval", true);
    updateFormData("auto_assign_reviewers", true);
    updateFormData("review_completion_condition", "at_least_one");
    updateFormData("sampling_review_percentage", 20);
    updateFormData("reject_action", "remove_from_queue");
    updateFormData("correction_limit", "2");
    updateFormData("require_reject_reason", true);
    updateFormData("review_manual_only", false);
    updateFormData("review_completed_only", true);
    updateFormData("review_sort_mode", "random");
    updateFormData("show_consistency_diff", true);
    updateFormData("show_standard_ref", true);
  };

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      {/* 任务名称备注 */}
      <div className={cn("task-config-wizard").elem("task-name-note").toClassName()}>
        {formData.task_name || "任务名称"}
      </div>
      {/* 1. 审核基础规则 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>1. 审核基础规则</div>
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>审核模式</label>
            <Select
              value={formData.review_mode || "sequential"}
              onChange={(value) => updateFormData("review_mode", value)}
              options={[
                { value: "sequential", label: "顺序审核" },
                { value: "parallel", label: "并行审核" },
              ]}
              className={cn("task-config-wizard").elem("select-standard").toClassName()}
              disabled={readOnly}
            />
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>最少审核人数</label>
            <div className={cn("task-config-wizard").elem("number-input-group").toClassName()}>
              <button
                type="button"
                className={cn("task-config-wizard").elem("number-btn").toClassName()}
                onClick={() => {
                  const current = formData.min_reviewers || 2;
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
                value={formData.min_reviewers || 2}
                onChange={(e) => {
                  const value = Number.parseInt(e.target.value) || 1;
                  updateFormData("min_reviewers", value);
                }}
                className={cn("task-config-wizard").elem("number-input").toClassName()}
                disabled={readOnly}
              />
              <button
                type="button"
                className={cn("task-config-wizard").elem("number-btn").toClassName()}
                onClick={() => {
                  const current = formData.min_reviewers || 2;
                  updateFormData("min_reviewers", current + 1);
                }}
                disabled={readOnly}
              >
                +
              </button>
            </div>
          </div>
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.require_manager_approval ?? true}
              onChange={(e) => updateFormData("require_manager_approval", e.target.checked)}
              disabled={readOnly}
            />{" "}
            需要项目负责人最终批准
          </label>
          <label style={{ marginTop: "8px" }}>
            <input
              type="checkbox"
              checked={formData.auto_assign_reviewers ?? true}
              onChange={(e) => updateFormData("auto_assign_reviewers", e.target.checked)}
              disabled={readOnly}
            />{" "}
            自动分配审核员
          </label>
        </div>
      </div>

      {/* 2. 审核完成条件 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>2. 审核完成条件</div>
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
            满足最少审核人数且至少1个标注通过即完成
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
            所有标注均通过审核才完成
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
            按比例抽检审核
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

      {/* 3. 拒绝/整改策略 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>3. 拒绝/整改策略</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>审核不通过后处理</label>
          <div style={{ marginTop: "8px" }}>
            <label>
              <input
                type="radio"
                name="reject_action"
                value="return_to_annotator"
                checked={formData.reject_action === "return_to_annotator"}
                onChange={(e) => updateFormData("reject_action", e.target.value)}
                disabled={readOnly}
              />{" "}
              打回原标注人员整改
            </label>
            <label style={{ marginTop: "8px", display: "block" }}>
              <input
                type="radio"
                name="reject_action"
                value="remove_from_queue"
                checked={formData.reject_action === "remove_from_queue"}
                onChange={(e) => updateFormData("reject_action", e.target.value)}
                disabled={readOnly}
              />{" "}
              从标注队列删除
            </label>
            <label style={{ marginTop: "8px", display: "block" }}>
              <input
                type="radio"
                name="reject_action"
                value="reviewer_choice"
                checked={formData.reject_action === "reviewer_choice"}
                onChange={(e) => updateFormData("reject_action", e.target.value)}
                disabled={readOnly}
              />{" "}
              审核员自主选择
            </label>
          </div>
          {formData.reject_action === "return_to_annotator" && (
            <div style={{ marginTop: "12px", marginLeft: "24px" }}>
              <label>整改次数限制：</label>
              <Select
                value={formData.correction_limit || "2"}
                onChange={(value) => updateFormData("correction_limit", value)}
                options={[
                  { value: "1", label: "1次" },
                  { value: "2", label: "2次" },
                  { value: "unlimited", label: "不限" },
                ]}
                className={cn("task-config-wizard").elem("select-standard").toClassName()}
                style={{ width: "120px", display: "inline-block", marginLeft: "8px" }}
                disabled={readOnly}
              />
            </div>
          )}
          <label style={{ marginTop: "12px" }}>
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

      {/* 4. 审核任务范围与排序 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>4. 审核任务范围与排序</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>审核任务范围：</label>
          <label style={{ marginTop: "8px" }}>
            <input
              type="checkbox"
              checked={formData.review_manual_only ?? false}
              onChange={(e) => updateFormData("review_manual_only", e.target.checked)}
              disabled={readOnly}
            />{" "}
            仅审核手动分配的任务
          </label>
          <label style={{ marginTop: "8px" }}>
            <input
              type="checkbox"
              checked={formData.review_completed_only ?? true}
              onChange={(e) => updateFormData("review_completed_only", e.target.checked)}
              disabled={readOnly}
            />{" "}
            仅审核已完成标注的任务
          </label>
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>审核任务排序：</label>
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

      {/* 5. 审核辅助参考 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>5. 审核辅助参考</div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.show_consistency_diff ?? true}
              onChange={(e) => updateFormData("show_consistency_diff", e.target.checked)}
              disabled={readOnly}
            />{" "}
            显示多标注员的一致性差异
          </label>
          <label style={{ marginTop: "8px" }}>
            <input
              type="checkbox"
              checked={formData.show_standard_ref ?? true}
              onChange={(e) => updateFormData("show_standard_ref", e.target.checked)}
              disabled={readOnly}
            />{" "}
            显示数据标准参考示例
          </label>
        </div>
      </div>
      {/* 配置建议 */}
      <div className={cn("task-config-wizard").elem("config-suggestion").toClassName()}>
        <div className={cn("task-config-wizard").elem("config-suggestion-title").toClassName()}>💡 配置建议</div>
        <ul className={cn("task-config-wizard").elem("config-suggestion-list").toClassName()}>
          <li>顺序审核适合需要多轮严格把关的场景</li>
          <li>建议搭配"所有标注均通过审核"条件使用，确保每一轮质量</li>
        </ul>
      </div>
    </div>
  );
};

// 数据集选择弹窗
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
const AddMemberModal = ({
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
          {/* 搜索栏：用户名/姓名搜索、角色过滤、搜索按钮、智能推荐 */}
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
            <Button
              onClick={handleSmartRecommendClick}
              disabled={!canSmartRecommend || recommendLoading}
              look="outlined"
              size="small"
              style={{ marginLeft: 8 }}
            >
              {recommendLoading ? "推荐中…" : "智能推荐"}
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

// 模板选择弹窗
const TemplateSelectModal = ({
  open,
  onClose,
  templates,
  category,
  selectedTemplateId,
  onSelect,
  templateGroupToChinese,
  templateTitleToChinese,
  getFilteredTemplates,
}) => {
  if (!open) return null;

  const filteredTemplates = getFilteredTemplates(category);
  const categoryLabel = templateGroupToChinese[category] || category;

  // 获取模板的中文名称
  const getTemplateChineseName = (template) => {
    const title = template.title || template.name || "";
    return templateTitleToChinese[title] || title;
  };

  return (
    <div className={cn("task-config-wizard").elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={cn("task-config-wizard").elem("template-modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>选择模板 - {categoryLabel}</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={cn("task-config-wizard").elem("modal-content").toClassName()}>
          {category === "Custom Template" ? (
            <div className={cn("task-config-wizard").elem("template-empty").toClassName()}>
              自定义模板需要手动配置标注模板
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className={cn("task-config-wizard").elem("template-empty").toClassName()}>当前分类暂无可用模板</div>
          ) : (
            <div className={cn("task-config-wizard").elem("template-cards").toClassName()}>
              {filteredTemplates.map((template) => {
                const isSelected = selectedTemplateId === template.title || selectedTemplateId === template.name;
                const chineseName = getTemplateChineseName(template);
                const templateKey = template.title || template.name;

                return (
                  <div
                    key={templateKey}
                    data-template-key={templateKey}
                    className={cn("task-config-wizard")
                      .elem("template-card")
                      .mod({ selected: isSelected })
                      .toClassName()}
                    onClick={() => {
                      onSelect(template);
                    }}
                  >
                    <div className={cn("task-config-wizard").elem("template-card-content").toClassName()}>
                      <div className={cn("task-config-wizard").elem("template-card-image").toClassName()}>
                        {template.image ? (
                          <img
                            src={template.image}
                            alt={chineseName}
                            onError={(e) => {
                              // 图片加载失败时隐藏img，显示占位符
                              e.target.style.display = "none";
                            }}
                          />
                        ) : null}
                      </div>
                      <div className={cn("task-config-wizard").elem("template-card-name").toClassName()}>
                        {chineseName}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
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
  initialConfig,
  onUpdate,
  onSave,
  datasets,
  formData,
  api,
  taskId,
}) => {
  const [config, setConfig] = useState(initialConfig || "");
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  // 当initialConfig变化时，更新config
  useEffect(() => {
    if (initialConfig) {
      setConfig(initialConfig);
    }
  }, [initialConfig]);

  // 获取模板的中文名称
  const getTemplateChineseName = () => {
    if (!template) return "";
    const title = template.title || template.name || "";
    // 这里可以根据需要添加中文映射
    return title;
  };

  // 处理配置更新：仅当新配置与当前配置真正不同时才标记为有更改，避免
  // ConfigPage 初次加载或内部同步触发的 onUpdate 造成“未修改也提示未保存”的误报
  const handleConfigUpdate = (newConfig) => {
    const isChange = (newConfig || "").trim() !== (config || "").trim();
    setConfig(newConfig);
    if (isChange) setHasChanges(true);
    if (onUpdate) {
      onUpdate(newConfig);
    }
  };

  // 处理保存
  const handleSave = async () => {
    setSaving(true);
    try {
      // 确保最新的配置已经同步到父组件
      if (onUpdate) {
        onUpdate(config);
      }
      // 调用保存逻辑，传入最新的配置值
      const result = await onSave(config);
      if (result === true) {
        setHasChanges(false);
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
    if (hasChanges) {
      // 可以添加确认对话框
      if (window.confirm("您有未保存的更改，确定要关闭吗？")) {
        setHasChanges(false);
        setConfig(initialConfig || "");
        onClose();
      }
    } else {
      onClose();
    }
  };

  // 获取数据集列信息
  const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);
  const columns = selectedDataset?.data_columns || [];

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
            配置模板 - {getTemplateChineseName()}
            {hasChanges && <span style={{ color: "#ff4d4f", marginLeft: "8px" }}>*</span>}
          </div>
          <Button onClick={handleClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div
          className={cn("task-config-wizard").elem("modal-content").toClassName()}
          style={{ height: "calc(90vh - 120px)", overflow: "auto" }}
        >
          <ConfigPage
            config={config}
            columns={columns}
            project={virtualProject}
            onUpdate={handleConfigUpdate}
            onSaveClick={handleSave}
            disableSaveButton={true}
            show={true}
            hasChanges={hasChanges}
            api={api}
            hideDataSeriesButton={true}
          />
        </div>

        <div className={cn("task-config-wizard").elem("modal-footer").toClassName()}>
          <Button onClick={handleClose} look="outlined">
            取消
          </Button>
          <Button onClick={handleSave} look="primary" waiting={saving}>
            {saving ? "保存中..." : "确定"}
          </Button>
        </div>
      </div>
    </div>
  );
};
