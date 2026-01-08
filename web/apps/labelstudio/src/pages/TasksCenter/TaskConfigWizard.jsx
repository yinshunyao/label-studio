import React, { useState, useEffect, useRef } from "react";
import { Button, Select } from "@humansignal/ui";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { cn } from "../../utils/bem";
import "../../components/Form/Elements/Input/Input.scss";
import "./TaskConfigWizard.scss";

const STEPS = [
  { id: 1, title: "基本信息", description: "完成任务基础信息录入，明确任务定位（*为必填项）" },
  { id: 2, title: "数据集选择", description: "选择任务所需的数据集(*为必填项)" },
  { id: 3, title: "模板选择", description: "选择任务所需的模板(*为必填项)" },
  { id: 4, title: "标注配置", description: "配置标注操作规则与AI预标注辅助功能，提升标注效率（*为必填项）" },
  { id: 5, title: "质检配置", description: "复用平台数据标准，配置项目级质检规则，确保标注成果合规（*为必填项）" },
  { id: 6, title: "审核配置", description: "配置项目标注成果的审核流程、人员分工与异议处理规则（*为必填项）" },
];

export const TaskConfigWizard = ({ open, onClose, taskId = null, onSuccess }) => {
  const api = React.useContext(ApiContext);
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [annotators, setAnnotators] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [qualityCheckers, setQualityCheckers] = useState([]);
  const [datasets, setDatasets] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState("Computer Vision");
  
  // 表单数据
  const [formData, setFormData] = useState({
    // 步骤1: 基本信息
    task_name: "",
    task_number_code: "",
    task_description: "",
    planned_start_time: null,
    planned_end_time: null,
    task_managers: [],
    
    // 步骤2: 数据集选择
    dataset_id: null,
    
    // 步骤3: 模板选择
    template_category: "Computer Vision",
    template_id: "",
    
    // 步骤4: 标注配置
    preannotation_enabled: false,
    preannotation_model_id: null,
    confidence_threshold: null,
    annotation_mode: "single",
    annotation_precision: "high",
    label_system_id: null,
    
    // 步骤5: 质检配置
    // 1. 基础质量规则
    min_quality_score: 80,
    sampling_check_percentage: 20,
    // 2. 标注重叠配置
    annotator_count_per_task: 2,
    calculate_consistency: false,
    consistency_threshold: 70,
    // 3. 标注员基准评估
    enable_benchmark_assessment: false,
    benchmark_threshold: null,
    benchmark_fail_action: null, // 'suspend' or 'reduce_task'
    // 4. 质量权重配置
    quality_weights: {}, // { series_id: weight }
    // 5. 低质量任务处理
    low_quality_action: null, // 'reassign' or 'return' or 'manual_review'
    return_correction_count: 1, // 当low_quality_action为'return'时使用
    // 6. 标注员任务量限制
    limit_annotator_workload: false,
    max_daily_tasks: null,
    auto_suspend_on_limit: false,
    
    // 步骤6: 审核配置
    review_mode: "single",
    first_reviewer_id: null,
    second_reviewer_id: null,
    annotators: [],
    dispute_judgment_standard: "reviewer_only",
    correction_deadline: 3,
    correction_limit: 1,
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
        const response = await fetch(`${window.APP_SETTINGS?.hostname || ''}/api/tasks-center/quality-checkers/`, {
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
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
      if (data && typeof data === 'object') {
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
        dataset_id: data.dataset_id || null,
        template_category: data.template_category || "Computer Vision",
        template_id: data.template_id || "",
        preannotation_enabled: data.preannotation_enabled || false,
        preannotation_model_id: data.preannotation_model_id || null,
        confidence_threshold: data.confidence_threshold || null,
        annotation_mode: data.annotation_mode || "single",
        annotation_precision: data.annotation_precision || "high",
        label_system_id: data.label_system_id || null,
        // 步骤5: 质检配置
        min_quality_score: data.min_quality_score ?? 80,
        sampling_check_percentage: data.sampling_check_percentage ?? 20,
        annotator_count_per_task: data.annotator_count_per_task ?? 2,
        calculate_consistency: data.calculate_consistency ?? false,
        consistency_threshold: data.consistency_threshold ?? 70,
        enable_benchmark_assessment: data.enable_benchmark_assessment ?? false,
        benchmark_threshold: data.benchmark_threshold ?? null,
        benchmark_fail_action: data.benchmark_fail_action ?? null,
        quality_weights: data.quality_weights || {},
        low_quality_action: data.low_quality_action ?? null,
        return_correction_count: data.return_correction_count ?? 1,
        limit_annotator_workload: data.limit_annotator_workload ?? false,
        max_daily_tasks: data.max_daily_tasks ?? null,
        auto_suspend_on_limit: data.auto_suspend_on_limit ?? false,
        review_mode: data.review_mode || "single",
        first_reviewer_id: data.first_reviewer_id || null,
        second_reviewer_id: data.second_reviewer_id || null,
        annotators: data.annotators || [],
        dispute_judgment_standard: data.dispute_judgment_standard || "reviewer_only",
        correction_deadline: data.correction_deadline || 3,
        correction_limit: data.correction_limit || 1,
      };
      setFormData(loadedData);
      // 同步更新模板分类状态
      if (loadedData.template_category) {
        setSelectedTemplateCategory(loadedData.template_category);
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
    } else if (step === 3) {
      if (!formData.template_id) {
        alert("请选择模板");
        return false;
      }
    } else if (step === 4) {
      if (!formData.annotation_mode || !formData.annotation_precision) {
        alert("请完成标注配置");
        return false;
      }
      if (formData.preannotation_enabled) {
        if (!formData.preannotation_model_id || formData.confidence_threshold === null) {
          alert("开启预标注时，必须选择预标注模型和设置置信度阈值");
          return false;
        }
      }
    } else if (step === 5) {
      // 质检配置验证
    } else if (step === 6) {
      if (!formData.first_reviewer_id || !formData.annotators?.length) {
        alert("请完成审核配置");
        return false;
      }
      if (formData.review_mode === "double" && !formData.second_reviewer_id) {
        alert("二审模式必须选择二审审核员");
        return false;
      }
    }
    
    return true;
  };

  const updateFormData = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return <Step1BasicInfo formData={formData} updateFormData={updateFormData} setFormData={setFormData} annotators={annotators} />;
      case 2:
        return <Step2Dataset formData={formData} updateFormData={updateFormData} datasets={datasets} />;
      case 3:
        return (
          <Step3Template
            formData={formData}
            updateFormData={updateFormData}
            templates={templates}
            datasets={datasets}
            selectedCategory={selectedTemplateCategory}
            onCategoryChange={setSelectedTemplateCategory}
          />
        );
      case 4:
        return <Step4Annotation formData={formData} updateFormData={updateFormData} />;
      case 5:
        return <Step5QualityCheck formData={formData} updateFormData={updateFormData} datasets={datasets} api={api} />;
      case 6:
        return (
          <Step6Review
            formData={formData}
            updateFormData={updateFormData}
            reviewers={reviewers}
            annotators={annotators}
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
    <div className={cn("task-config-wizard").mod({ open }).toClassName()}>
      <div className={cn("task-config-wizard").elem("overlay").toClassName()} />
      <div className={cn("task-config-wizard").elem("modal").toClassName()}>
        <div className={cn("task-config-wizard").elem("modal-header").toClassName()}>
          <div className={cn("task-config-wizard").elem("modal-title").toClassName()}>
            {taskId ? "配置任务" : "创建任务"}
          </div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>
      <div className={cn("task-config-wizard").elem("content").toClassName()}>
        {/* 步骤指示器 */}
        <div className={cn("task-config-wizard").elem("steps").toClassName()}>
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
                style={{ cursor: 'pointer' }}
              >
                <div className={cn("task-config-wizard").elem("step-content-wrapper").toClassName()}>
                  <div className={cn("task-config-wizard").elem("step-number").toClassName()}>
                    {isCompleted ? "✓" : step.id}
                  </div>
                  <div className={cn("task-config-wizard").elem("step-info").toClassName()}>
                    <div className={cn("task-config-wizard").elem("step-title").toClassName()}>
                      {step.title}
                    </div>
                    <div className={cn("task-config-wizard").elem("step-index").toClassName()}>
                      {step.id}/6
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 步骤内容 */}
        <div className={cn("task-config-wizard").elem("step-content").toClassName()}>
          <div className={cn("task-config-wizard").elem("step-header").toClassName()}>
            <div className={cn("task-config-wizard").elem("step-header-title").toClassName()}>
              步骤{currentStep}/6：{STEPS[currentStep - 1].title}
            </div>
            <div className={cn("task-config-wizard").elem("step-description").toClassName()}>
              {STEPS[currentStep - 1].description}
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
          <Button onClick={handleSaveDraft} disabled={loading} look="outlined" className={cn("task-config-wizard").elem("save-draft-btn").toClassName()}>
            保存草稿
          </Button>
          {currentStep < STEPS.length ? (
            <Button onClick={handleNext} disabled={loading}>
              下一步
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={loading}>
              完成
            </Button>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

// 步骤1: 基本信息
const Step1BasicInfo = ({ formData, updateFormData, setFormData, annotators }) => {
  const taskNameInputRef = useRef(null);
  
  // 根据任务名称自动生成任务编号
  const generateTaskNumber = (taskName) => {
    if (!taskName) return "";
    // 获取任务名称前10位字符串
    const prefix = taskName.substring(0, 10).replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, "") || "TASK";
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
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          1. 任务核心信息
        </div>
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
            />
          </div>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>任务编号</label>
            <Input
              value={formData.task_number_code}
              onChange={(e) => updateFormData("task_number_code", e.target.value)}
              placeholder="自动生成"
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
          />
        </div>
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          2. 任务时间配置
        </div>
        {/* 两个时间在一行，各占50% */}
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>计划启动时间</label>
            <Input
              type="date"
              value={formData.planned_start_time ? (formData.planned_start_time.includes('T') ? formData.planned_start_time.split('T')[0] : formData.planned_start_time.substring(0, 10)) : ""}
              onChange={(e) => {
                const dateValue = e.target.value;
                if (dateValue) {
                  // 设置为当天的开始时间（00:00:00），使用本地时区
                  const [year, month, day] = dateValue.split('-').map(Number);
                  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
                  // 获取本地时间的 ISO 字符串（YYYY-MM-DDTHH:mm:ss格式）
                  const isoString = date.getFullYear() + '-' +
                    String(date.getMonth() + 1).padStart(2, '0') + '-' +
                    String(date.getDate()).padStart(2, '0') + 'T00:00:00';
                  
                  // 如果已设置的完成时间早于新的启动时间，清空完成时间
                  let shouldClearEndTime = false;
                  if (formData.planned_end_time) {
                    const endDateStr = formData.planned_end_time.includes('T') ? formData.planned_end_time.split('T')[0] : formData.planned_end_time.substring(0, 10);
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
              min={formData.planned_start_time ? (formData.planned_start_time.includes('T') ? formData.planned_start_time.split('T')[0] : formData.planned_start_time.substring(0, 10)) : undefined}
              value={formData.planned_end_time ? (formData.planned_end_time.includes('T') ? formData.planned_end_time.split('T')[0] : formData.planned_end_time.substring(0, 10)) : ""}
              onChange={(e) => {
                const dateValue = e.target.value;
                if (dateValue) {
                  // 检查是否早于计划启动时间
                  if (formData.planned_start_time) {
                    const startDateStr = formData.planned_start_time.includes('T') ? formData.planned_start_time.split('T')[0] : formData.planned_start_time.substring(0, 10);
                    if (dateValue < startDateStr) {
                      alert("计划完成时间不能早于计划启动时间");
                      return; // 阻止设置
                    }
                  }
                  
                  // 设置为当天的开始时间（00:00:00），使用本地时区
                  const [year, month, day] = dateValue.split('-').map(Number);
                  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
                  // 获取本地时间的 ISO 字符串（YYYY-MM-DDTHH:mm:ss格式）
                  const isoString = date.getFullYear() + '-' +
                    String(date.getMonth() + 1).padStart(2, '0') + '-' +
                    String(date.getDate()).padStart(2, '0') + 'T00:00:00';
                  updateFormData("planned_end_time", isoString);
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
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          3. 任务负责人
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>请选择负责人（支持多选，从标注员选择）</label>
          <Select
            multiple={true}
            value={formData.task_managers}
            onChange={(value) => updateFormData("task_managers", value)}
            options={annotators.map((a) => {
              // 显示用户名和姓名，姓名括号抱起来（一般姓名是中文，用户名是英文id）
              const name = `${a.first_name || ""} ${a.last_name || ""}`.trim();
              const username = a.username || `user_${a.id}`;
              const label = name ? `${username} (${name})` : username;
              return {
                value: a.id,
                label: label,
              };
            })}
            placeholder="请选择负责人"
          />
        </div>
      </div>
    </div>
  );
};

// 步骤2: 数据集选择
const Step2Dataset = ({ formData, updateFormData, datasets }) => {
  // 找到选中的数据集
  const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
        <label>
          数据集 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
        </label>
        <Select
          value={formData.dataset_id}
          onChange={(value) => updateFormData("dataset_id", value)}
          options={datasets.map((d) => ({ value: d.id, label: d.name || d.title }))}
          placeholder="请选择数据集"
        />
      </div>

      {/* 选中数据集的详细信息展示 */}
      {selectedDataset && (
        <div className={cn("task-config-wizard").elem("dataset-info").toClassName()}>
          <div className={cn("task-config-wizard").elem("dataset-info-title").toClassName()}>
            已选数据集信息
          </div>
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
                  数据量：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_count || 0}
                </span>
              </div>
            </div>
            <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  数据源名称：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_source_name || "-"}
                </span>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  数据源分类：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_source_category || "-"}
                </span>
              </div>
            </div>
            <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  存储类型：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_source_storage_type || "-"}
                </span>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  存储地址：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_source_connection_url || "-"}
                </span>
              </div>
            </div>
            <div className={cn("task-config-wizard").elem("dataset-info-row").toClassName()}>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  关联分组：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.group_display || selectedDataset.group || "-"}
                </span>
              </div>
              <div className={cn("task-config-wizard").elem("dataset-info-item").toClassName()}>
                <span className={cn("task-config-wizard").elem("dataset-info-label").toClassName()}>
                  关联数据标准：
                </span>
                <span className={cn("task-config-wizard").elem("dataset-info-tag").toClassName()}>
                  {selectedDataset.data_standard_name || "-"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// 步骤3: 模板选择
const Step3Template = ({ formData, updateFormData, templates, datasets, selectedCategory, onCategoryChange }) => {
  // 数据源分类到模板类型的映射
  const categoryToTemplateGroups = {
    'image': ['Computer Vision'],
    'text': ['Natural Language Processing', 'Conversational AI', 'Chat'],
    'audio': ['Audio/Speech Processing'],
    'video': [],
    'table': [],
    'point_cloud': [],
  };

  // 模板类型的中文名称映射
  const templateGroupToChinese = {
    'Computer Vision': '计算机视觉',
    'Natural Language Processing': '自然语言',
    'Conversational AI': '会话聊天',
    'Chat': '会话聊天',
    'Audio/Speech Processing': '语音对话',
    'Structured Data Parsing': '结构化数据解析',
    'Videos': '视频',
    'Ranking & Scoring': '排序评分',
    'Time Series Analysis': '时间序列分析',
    'Generative AI': '生成式AI',
  };

  // 模板标题的中文映射（常用模板）
  const templateTitleToChinese = {
    'Image Classification': '图像分类',
    'Object Detection with Bounding Boxes': '目标检测（边界框）',
    'Semantic Segmentation with Polygons': '语义分割（多边形）',
    'Semantic Segmentation with Masks': '语义分割（掩码）',
    'Keypoints': '关键点标注',
    'Visual Question Answering': '视觉问答',
    'Optical Character Recognition': '光学字符识别',
    'Text Classification': '文本分类',
    'Named Entity Recognition': '命名实体识别',
    'Question Answering': '问答',
    'Relation Extraction': '关系抽取',
    'Text Summarization': '文本摘要',
    'Machine Translation': '机器翻译',
    'Content Moderation': '内容审核',
    'Taxonomy': '分类体系',
    'Intent Classification and Slot Filling': '意图分类与槽填充',
    'Response Generation': '回复生成',
    'Response Selection': '回复选择',
    'Coreference Resolution and Entity Linking': '共指消解与实体链接',
    'Speech Recognition': '语音识别',
    'Speaker Segmentation': '说话人分割',
    'Audio Classification': '音频分类',
    'Video Classification': '视频分类',
    'Video Object Tracking': '视频目标跟踪',
    'Video Timeline Segmentation': '视频时间线分割',
    'Video Frame Classification': '视频帧分类',
    'Tabular Data': '表格数据',
    'PDF Classification': 'PDF分类',
    'HTML Entity Recognition': 'HTML实体识别',
    'Freeform Metadata': '自由格式元数据',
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
      '图像': 'image',
      '文本': 'text',
      '音频': 'audio',
      '视频': 'video',
      '表格': 'table',
      '点云': 'point_cloud',
    };
    
    const categoryKey = categoryMap[selectedDataset.data_source_category] || 'image';
    return categoryToTemplateGroups[categoryKey] || [];
  };

  // 获取可用的模板类型列表
  const availableGroups = getAvailableTemplateGroups();
  
  // 模板类型配置（包含所有类型，但根据可用性启用/禁用）
  const templateCategories = [
    { value: "Computer Vision", label: "计算机视觉", group: "Computer Vision" },
    { value: "Natural Language Processing", label: "自然语言", group: "Natural Language Processing" },
    { value: "Audio/Speech Processing", label: "语音对话", group: "Audio/Speech Processing" },
    { value: "Conversational AI", label: "会话聊天", group: "Conversational AI" },
    { value: "Chat", label: "会话聊天", group: "Chat" },
  ];

  // 根据当前选中的模板类型过滤模板
  const getFilteredTemplates = () => {
    if (!selectedCategory) return [];
    return templates.filter((t) => {
      // 支持多种group名称匹配
      if (selectedCategory === "Computer Vision") {
        return t.group === "Computer Vision";
      } else if (selectedCategory === "Natural Language Processing") {
        return t.group === "Natural Language Processing";
      } else if (selectedCategory === "Audio/Speech Processing") {
        return t.group === "Audio/Speech Processing";
      } else if (selectedCategory === "Conversational AI") {
        return t.group === "Conversational AI" || t.group === "Chat";
      } else if (selectedCategory === "Chat") {
        return t.group === "Chat" || t.group === "Conversational AI";
      }
      return t.group === selectedCategory;
    });
  };

  const filteredTemplates = getFilteredTemplates();

  // 获取模板的中文名称
  const getTemplateChineseName = (template) => {
    const title = template.title || template.name || '';
    return templateTitleToChinese[title] || title;
  };

  // 检查模板类型是否可用
  const isCategoryAvailable = (category) => {
    return availableGroups.includes(category.group);
  };

  // 同步formData中的template_category到selectedCategory
  React.useEffect(() => {
    if (formData.template_category && formData.template_category !== selectedCategory) {
      onCategoryChange(formData.template_category);
    }
  }, [formData.template_category]);

  // 初始化：如果当前选中的类型不可用，自动选择第一个可用的类型
  React.useEffect(() => {
    if (availableGroups.length > 0) {
      // 优先使用formData中的template_category（如果可用）
      const formDataCategory = formData.template_category;
      const formDataCategoryAvailable = formDataCategory && templateCategories.find(cat => cat.value === formDataCategory && isCategoryAvailable(cat));
      
      if (formDataCategoryAvailable) {
        // 如果formData中的分类可用，使用它
        if (selectedCategory !== formDataCategory) {
          onCategoryChange(formDataCategory);
        }
      } else {
        // 如果formData中的分类不可用，检查当前选中的分类是否可用
        const currentCategoryAvailable = templateCategories.find(cat => cat.value === selectedCategory && isCategoryAvailable(cat));
        if (!currentCategoryAvailable) {
          // 如果当前分类也不可用，选择第一个可用的分类
          const firstAvailable = templateCategories.find(cat => isCategoryAvailable(cat));
          if (firstAvailable) {
            onCategoryChange(firstAvailable.value);
            updateFormData("template_category", firstAvailable.value);
            // 切换分类时清空已选模板
            updateFormData("template_id", "");
          }
        }
      }
    } else if (!selectedDataset) {
      // 如果没有选择数据集，清空模板选择
      updateFormData("template_id", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDataset?.id, selectedDataset?.data_source_category]);

  // 当有选中的模板时，滚动到该模板位置
  React.useEffect(() => {
    if (formData.template_id && filteredTemplates.length > 0) {
      // 延迟执行，确保DOM已渲染
      setTimeout(() => {
        const selectedTemplate = filteredTemplates.find(
          (t) => formData.template_id === t.title || formData.template_id === t.name
        );
        if (selectedTemplate) {
          const templateKey = selectedTemplate.title || selectedTemplate.name;
          const templateElement = document.querySelector(
            `[data-template-key="${templateKey}"]`
          );
          if (templateElement) {
            templateElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }, 100);
    }
  }, [formData.template_id, filteredTemplates, selectedCategory]);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("template-selector").toClassName()}>
        <div className={cn("task-config-wizard").elem("template-categories").toClassName()}>
          {templateCategories.map((cat) => {
            const isAvailable = isCategoryAvailable(cat);
            const isActive = selectedCategory === cat.value;
            
            return (
              <div
                key={cat.value}
                className={cn("task-config-wizard")
                  .elem("template-category")
                  .mod({ 
                    active: isActive,
                    disabled: !isAvailable
                  })
                  .toClassName()}
                onClick={() => {
                  if (isAvailable) {
                    onCategoryChange(cat.value);
                    updateFormData("template_category", cat.value);
                    // 切换分类时清空已选模板
                    updateFormData("template_id", "");
                  }
                }}
                style={!isAvailable ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
              >
                {cat.label}
              </div>
            );
          })}
        </div>
        <div className={cn("task-config-wizard").elem("template-cards-container").toClassName()}>
          <label>
            模板选择 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <div className={cn("task-config-wizard").elem("template-cards").toClassName()}>
            {filteredTemplates.length === 0 ? (
              <div className={cn("task-config-wizard").elem("template-empty").toClassName()}>
                当前分类暂无可用模板
              </div>
            ) : (
              filteredTemplates.map((template) => {
                const isSelected = formData.template_id === template.title || formData.template_id === template.name;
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
                      updateFormData("template_id", templateKey);
                    }}
                  >
                    <div className={cn("task-config-wizard").elem("template-card-content").toClassName()}>
                      <div className={cn("task-config-wizard").elem("template-card-image").toClassName()}>
                        {template.image ? (
                          <img src={template.image} alt={chineseName} onError={(e) => {
                            // 图片加载失败时隐藏img，显示占位符
                            e.target.style.display = 'none';
                          }} />
                        ) : null}
                      </div>
                      <div className={cn("task-config-wizard").elem("template-card-name").toClassName()}>
                        {chineseName}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// 步骤4: 标注配置
const Step4Annotation = ({ formData, updateFormData }) => {
  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          1. 预标注配置（AI辅助）
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.preannotation_enabled}
              onChange={(e) => updateFormData("preannotation_enabled", e.target.checked)}
            />
            {" "}开启预标注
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
                onChange={(e) => updateFormData("confidence_threshold", parseInt(e.target.value) || null)}
                placeholder="0-100"
              />
            </div>
          </>
        )}
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          2. 标注规则配置
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            标注操作模式 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.annotation_mode}
            onChange={(value) => updateFormData("annotation_mode", value)}
            options={[
              { value: "single", label: "单标签标注" },
              { value: "multiple", label: "多标签标注" },
            ]}
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            标注精度要求 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.annotation_precision}
            onChange={(value) => updateFormData("annotation_precision", value)}
            options={[
              { value: "high", label: "高精度（像素级）" },
              { value: "medium", label: "中精度（字符级）" },
              { value: "low", label: "低精度（字符级）" },
            ]}
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>标签体系</label>
          <div className={cn("task-config-wizard").elem("readonly-field").toClassName()}>
            {formData.label_system_id ? "已加载标签体系" : "自动加载所选数据标准关联的标签集"}
          </div>
        </div>
      </div>
    </div>
  );
};

// 步骤5: 质检配置
const Step5QualityCheck = ({ formData, updateFormData, datasets, api }) => {
  const [standardSeries, setStandardSeries] = useState([]);
  const [dataStandardId, setDataStandardId] = useState(null);

  // 获取选中的数据集
  const selectedDataset = datasets.find((d) => d.id === formData.dataset_id);

  // 加载数据标准的标注序列
  useEffect(() => {
    const loadStandardSeries = async () => {
      if (!selectedDataset) {
        setStandardSeries([]);
        setDataStandardId(null);
        return;
      }

      // 获取数据标准ID（可能来自data_standard_id或data_standard对象）
      let standardId = null;
      if (selectedDataset.data_standard_id) {
        standardId = selectedDataset.data_standard_id;
      } else if (selectedDataset.data_standard && typeof selectedDataset.data_standard === 'object') {
        standardId = selectedDataset.data_standard.id;
      }

      if (!standardId) {
        setStandardSeries([]);
        setDataStandardId(null);
        return;
      }

      try {
        setDataStandardId(standardId);
        const response = await api.callApi("standardSeriesList", {
          params: { standardId },
        });
        const data = response?.response || response || [];
        setStandardSeries(Array.isArray(data) ? data : []);
        
        // 初始化质量权重（如果还没有设置）
        if (Object.keys(formData.quality_weights || {}).length === 0 && data.length > 0) {
          const initialWeights = {};
          data.forEach((series) => {
            initialWeights[series.id] = formData.quality_weights?.[series.id] || 80;
          });
          updateFormData("quality_weights", initialWeights);
        }
      } catch (error) {
        console.error("Failed to load standard series:", error);
        setStandardSeries([]);
      }
    };

    loadStandardSeries();
  }, [selectedDataset?.id, selectedDataset?.data_standard_id, selectedDataset?.data_standard]);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("hint").toClassName()}>
        提示：当前质检规则基于您选择的数据标准自动生成，支持微调
      </div>

      {/* 1. 基础质量规则 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          1. 基础质量规则
        </div>
        <div className={cn("task-config-wizard").elem("form-row-inline").toClassName()}>
          <div className={cn("task-config-wizard").elem("form-col").toClassName()}>
            <label>最低质量分数</label>
            <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
              <Input
                type="number"
                min={0}
                max={100}
                value={formData.min_quality_score ?? 80}
                onChange={(e) => updateFormData("min_quality_score", e.target.value ? parseInt(e.target.value) : 80)}
                placeholder="0-100"
                className={cn("task-config-wizard").elem("input-percent").toClassName()}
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
                value={formData.sampling_check_percentage ?? 20}
                onChange={(e) => updateFormData("sampling_check_percentage", e.target.value ? parseInt(e.target.value) : 20)}
                placeholder="0-100"
                className={cn("task-config-wizard").elem("input-percent").toClassName()}
              />
              <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
            </div>
            <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
              随机抽取的任务比例进行质量检查
            </div>
          </div>
        </div>
      </div>

      {/* 2. 标注重叠配置 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          2. 标注重叠配置
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>单个任务分配标注员数量</label>
          <Select
            value={formData.annotator_count_per_task || 2}
            onChange={(value) => updateFormData("annotator_count_per_task", parseInt(value))}
            options={[
              { value: 1, label: "1人" },
              { value: 2, label: "2人" },
              { value: 3, label: "3人" },
            ]}
            className={cn("task-config-wizard").elem("select-narrow").toClassName()}
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.calculate_consistency || false}
              onChange={(e) => updateFormData("calculate_consistency", e.target.checked)}
            />
            {" "}计算标注一致性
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
                  onChange={(e) => updateFormData("consistency_threshold", e.target.value ? parseInt(e.target.value) : 70)}
                  placeholder="0-100"
                  className={cn("task-config-wizard").elem("input-percent").toClassName()}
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

      {/* 3. 标注员基准评估 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          3. 标注员基准评估
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.enable_benchmark_assessment || false}
              onChange={(e) => updateFormData("enable_benchmark_assessment", e.target.checked)}
            />
            {" "}启用基准评估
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
                    onChange={(e) => updateFormData("benchmark_threshold", e.target.value ? parseInt(e.target.value) : null)}
                    placeholder="0-100"
                    className={cn("task-config-wizard").elem("input-percent").toClassName()}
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
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. 质量权重配置 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          4. 质量权重配置
        </div>
        <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
          设置各标注维度的质量评分权重
        </div>
        {standardSeries.length > 0 ? (
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <div className={cn("task-config-wizard").elem("weights-grid").toClassName()}>
              {standardSeries.map((series) => (
                <div key={series.id} className={cn("task-config-wizard").elem("form-col").toClassName()}>
                  <label>{series.chinese_name || series.english_name}</label>
                  <div className={cn("task-config-wizard").elem("input-with-suffix").toClassName()}>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={formData.quality_weights?.[series.id] ?? 80}
                      onChange={(e) => {
                        const weights = { ...(formData.quality_weights || {}) };
                        weights[series.id] = e.target.value ? parseInt(e.target.value) : 80;
                        updateFormData("quality_weights", weights);
                      }}
                      placeholder="0-100"
                      className={cn("task-config-wizard").elem("input-percent").toClassName()}
                    />
                    <span className={cn("task-config-wizard").elem("input-suffix").toClassName()}>%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className={cn("task-config-wizard").elem("field-note").toClassName()}>
            请先选择数据集，系统将自动加载关联的数据标准标注序列
          </div>
        )}
      </div>

      {/* 5. 低质量任务处理 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          5. 低质量任务处理
        </div>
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
            />
            {" "}自动分配额外标注员重新标注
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
            />
            {" "}打回原标注员整改
          </label>
          {formData.low_quality_action === "return" && (
            <div style={{ marginTop: "8px", marginLeft: "24px" }}>
              <Select
                value={formData.return_correction_count || 1}
                onChange={(value) => updateFormData("return_correction_count", parseInt(value))}
                options={[
                  { value: 1, label: "1次" },
                  { value: 2, label: "2次" },
                ]}
                placeholder="请选择整改次数"
                className={cn("task-config-wizard").elem("select-standard").toClassName()}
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
            />
            {" "}标记为"待人工复核"
          </label>
        </div>
      </div>

      {/* 6. 标注员任务量限制 */}
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          6. 标注员任务量限制
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            <input
              type="checkbox"
              checked={formData.limit_annotator_workload || false}
              onChange={(e) => updateFormData("limit_annotator_workload", e.target.checked)}
            />
            {" "}限制单个标注员的任务量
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
                  onChange={(e) => updateFormData("max_daily_tasks", e.target.value ? parseInt(e.target.value) : null)}
                  placeholder="请输入整数"
                  className={cn("task-config-wizard").elem("input-standard").toClassName()}
                />
              </div>
            </div>
            <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
              <label>
                <input
                  type="checkbox"
                  checked={formData.auto_suspend_on_limit || false}
                  onChange={(e) => updateFormData("auto_suspend_on_limit", e.target.checked)}
                />
                {" "}达限后自动暂停分配新任务
              </label>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// 步骤6: 审核配置
const Step6Review = ({ formData, updateFormData, reviewers, annotators }) => {
  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          1. 审核流程配置
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            审核模式 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.review_mode}
            onChange={(value) => {
              updateFormData("review_mode", value);
              if (value === "single") {
                updateFormData("second_reviewer_id", null);
              }
            }}
            options={[
              { value: "single", label: "一审模式" },
              { value: "double", label: "一审+二审模式" },
            ]}
            className={cn("task-config-wizard").elem("select-standard").toClassName()}
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            一审审核员 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.first_reviewer_id}
            onChange={(value) => updateFormData("first_reviewer_id", value)}
            options={reviewers.map((r) => {
              // 显示用户名和姓名，姓名括号抱起来（一般姓名是中文，用户名是英文id）
              const name = `${r.first_name || ""} ${r.last_name || ""}`.trim();
              const username = r.username || `user_${r.id}`;
              const label = name ? `${username} (${name})` : username;
              return {
                value: r.id,
                label: label,
              };
            })}
            placeholder="请选择一审审核员"
            className={cn("task-config-wizard").elem("select-standard").toClassName()}
          />
        </div>
        {formData.review_mode === "double" && (
          <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
            <label>
              二审审核员 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
            </label>
            <Select
              value={formData.second_reviewer_id}
              onChange={(value) => updateFormData("second_reviewer_id", value)}
              options={reviewers.map((r) => {
                // 显示用户名和姓名，姓名括号抱起来（一般姓名是中文，用户名是英文id）
                const name = `${r.first_name || ""} ${r.last_name || ""}`.trim();
                const username = r.username || `user_${r.id}`;
                const label = name ? `${username} (${name})` : username;
                return {
                  value: r.id,
                  label: label,
                };
              })}
              placeholder="请选择二审审核员"
              className={cn("task-config-wizard").elem("select-standard").toClassName()}
            />
          </div>
        )}
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          2. 标注人员分配
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            标注人员 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            multiple={true}
            value={formData.annotators}
            onChange={(value) => updateFormData("annotators", value)}
            options={annotators.map((a) => {
              // 显示用户名和姓名，姓名括号抱起来（一般姓名是中文，用户名是英文id）
              const name = `${a.first_name || ""} ${a.last_name || ""}`.trim();
              const username = a.username || `user_${a.id}`;
              const label = name ? `${username} (${name})` : username;
              return {
                value: a.id,
                label: label,
              };
            })}
            placeholder="请选择标注人员"
          />
        </div>
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          3. 异议处理规则
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            异议判定标准 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.dispute_judgment_standard}
            onChange={(value) => updateFormData("dispute_judgment_standard", value)}
            options={[{ value: "reviewer_only", label: "审核员单方判定" }]}
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            整改期限 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Input
            type="number"
            min={1}
            value={formData.correction_deadline}
            onChange={(e) => updateFormData("correction_deadline", parseInt(e.target.value) || 3)}
            placeholder="单位工作日，默认3天"
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            整改次数限制 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Input
            type="number"
            min={1}
            value={formData.correction_limit}
            onChange={(e) => updateFormData("correction_limit", parseInt(e.target.value) || 1)}
            placeholder="默认1次"
          />
        </div>
      </div>
    </div>
  );
};

