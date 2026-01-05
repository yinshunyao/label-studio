import React, { useState, useEffect } from "react";
import { Button, Select } from "@humansignal/ui";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { cn } from "../../utils/bem";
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
  const [datasets, setDatasets] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState("computer-vision");
  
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
    template_category: "computer-vision",
    template_id: "",
    
    // 步骤4: 标注配置
    preannotation_enabled: false,
    preannotation_model_id: null,
    confidence_threshold: null,
    annotation_mode: "single",
    annotation_precision: "high",
    label_system_id: null,
    
    // 步骤5: 质检配置
    quality_check_items: [],
    manual_check_percentage: null,
    quality_checkers: [],
    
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

  const loadDatasets = async () => {
    try {
      // TODO: 实现数据集API
      const data = await api.callApi("datasets");
      setDatasets(data?.results || []);
    } catch (error) {
      console.error("Failed to load datasets:", error);
      setDatasets([]);
    }
  };

  const loadTemplates = async () => {
    try {
      const data = await api.callApi("templates");
      setTemplates(data?.results || []);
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
        template_category: data.template_category || "computer-vision",
        template_id: data.template_id || "",
        preannotation_enabled: data.preannotation_enabled || false,
        preannotation_model_id: data.preannotation_model_id || null,
        confidence_threshold: data.confidence_threshold || null,
        annotation_mode: data.annotation_mode || "single",
        annotation_precision: data.annotation_precision || "high",
        label_system_id: data.label_system_id || null,
        quality_check_items: data.quality_check_items || [],
        manual_check_percentage: data.manual_check_percentage || null,
        quality_checkers: data.quality_checkers || [],
        review_mode: data.review_mode || "single",
        first_reviewer_id: data.first_reviewer_id || null,
        second_reviewer_id: data.second_reviewer_id || null,
        annotators: data.annotators || [],
        dispute_judgment_standard: data.dispute_judgment_standard || "reviewer_only",
        correction_deadline: data.correction_deadline || 3,
        correction_limit: data.correction_limit || 1,
      };
      setFormData(loadedData);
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
    setFormData({ ...formData, [field]: value });
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return <Step1BasicInfo formData={formData} updateFormData={updateFormData} annotators={annotators} />;
      case 2:
        return <Step2Dataset formData={formData} updateFormData={updateFormData} datasets={datasets} />;
      case 3:
        return (
          <Step3Template
            formData={formData}
            updateFormData={updateFormData}
            templates={templates}
            selectedCategory={selectedTemplateCategory}
            onCategoryChange={setSelectedTemplateCategory}
          />
        );
      case 4:
        return <Step4Annotation formData={formData} updateFormData={updateFormData} />;
      case 5:
        return <Step5QualityCheck formData={formData} updateFormData={updateFormData} reviewers={reviewers} />;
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
      <div className={cn("task-config-wizard").elem("overlay").toClassName()} onClick={onClose} />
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
                  .mod({ active: isActive, completed: isCompleted })
                  .toClassName()}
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
const Step1BasicInfo = ({ formData, updateFormData, annotators }) => {
  // 根据任务名称自动生成任务编号
  const generateTaskNumber = (taskName) => {
    if (!taskName) return "";
    // 获取任务名称前10位字符串
    const prefix = taskName.substring(0, 10).replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, "") || "TASK";
    // 生成随机数字（4位）
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}${randomNum}`;
  };

  const handleTaskNameChange = (value) => {
    updateFormData("task_name", value);
    // 如果任务编号为空或者是自动生成的格式（以4位数字结尾），则自动生成新编号
    if (!formData.task_number_code || formData.task_number_code.match(/\d{4}$/)) {
      const newNumber = generateTaskNumber(value);
      updateFormData("task_number_code", newNumber);
    }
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
            <Input
              value={formData.task_name}
              onChange={(e) => handleTaskNameChange(e.target.value)}
              placeholder="请输入任务名称"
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
    </div>
  );
};

// 步骤3: 模板选择
const Step3Template = ({ formData, updateFormData, templates, selectedCategory, onCategoryChange }) => {
  const templateCategories = [
    { value: "computer-vision", label: "计算机视觉" },
    { value: "natural-language", label: "自然语言" },
    { value: "speech-dialog", label: "语音对话" },
    { value: "conversational-ai", label: "会话聊天" },
    { value: "structured-data", label: "结构化数据解析" },
  ];

  const filteredTemplates = templates.filter((t) => t.category === selectedCategory);

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("template-selector").toClassName()}>
        <div className={cn("task-config-wizard").elem("template-categories").toClassName()}>
          {templateCategories.map((cat) => (
            <div
              key={cat.value}
              className={cn("task-config-wizard")
                .elem("template-category")
                .mod({ active: selectedCategory === cat.value })
                .toClassName()}
              onClick={() => {
                onCategoryChange(cat.value);
                updateFormData("template_category", cat.value);
              }}
            >
              {cat.label}
            </div>
          ))}
        </div>
        <div className={cn("task-config-wizard").elem("template-list").toClassName()}>
          <label>
            模板选择 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            value={formData.template_id}
            onChange={(value) => updateFormData("template_id", value)}
            options={filteredTemplates.map((t) => ({ value: t.id, label: t.title || t.name }))}
            placeholder="请选择模板"
          />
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
const Step5QualityCheck = ({ formData, updateFormData, reviewers }) => {
  const qualityCheckItems = formData.quality_check_items || [
    { name: "标签准确性", requirement: "无错误标注", method: "AI+人工抽检", threshold: 100 },
    { name: "边界完整性", requirement: "边界贴合度", method: "人工质检", threshold: 95 },
    { name: "格式规范性", requirement: "符合JSON格式", method: "系统校验", threshold: null },
  ];

  return (
    <div className={cn("task-config-wizard").elem("step-form").toClassName()}>
      <div className={cn("task-config-wizard").elem("hint").toClassName()}>
        提示：当前质检规则基于您选择的数据标准自动生成，支持微调
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          核心质检项配置
        </div>
        <div className={cn("task-config-wizard").elem("table").toClassName()}>
          <table>
            <thead>
              <tr>
                <th>质检项名称</th>
                <th>标准要求</th>
                <th>质检方式</th>
                <th>配置阈值</th>
              </tr>
            </thead>
            <tbody>
              {qualityCheckItems.map((item, index) => (
                <tr key={index}>
                  <td>{item.name}</td>
                  <td>{item.requirement}</td>
                  <td>{item.method}</td>
                  <td>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={item.threshold || ""}
                      onChange={(e) => {
                        const newItems = [...qualityCheckItems];
                        newItems[index].threshold = e.target.value ? parseInt(e.target.value) : null;
                        updateFormData("quality_check_items", newItems);
                      }}
                      placeholder={item.threshold === null ? "-" : ""}
                      disabled={item.threshold === null}
                      style={{ width: "100px" }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={cn("task-config-wizard").elem("section").toClassName()}>
        <div className={cn("task-config-wizard").elem("section-title").toClassName()}>
          抽检配置
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            人工抽检比例 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Input
            type="number"
            min={0}
            max={100}
            value={formData.manual_check_percentage || ""}
            onChange={(e) => updateFormData("manual_check_percentage", parseInt(e.target.value) || null)}
            placeholder="0-100"
          />
        </div>
        <div className={cn("task-config-wizard").elem("form-row").toClassName()}>
          <label>
            抽检人员 <span className={cn("task-config-wizard").elem("required").toClassName()}>*</span>
          </label>
          <Select
            multiple={true}
            value={formData.quality_checkers}
            onChange={(value) => updateFormData("quality_checkers", value)}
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
            placeholder="请选择抽检人员"
          />
        </div>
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

