import React, { useEffect, useState } from "react";
import { Button, DataTable, Tooltip, Typography } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { confirm } from "../../components/Modal/Modal";
import {
  INFERENCE_TASK_LABELS,
  MODEL_TYPE_ALLOWED_DATA_TYPES,
  MODEL_TYPE_TASK_FALLBACK,
  pickDefaultModelName,
  resolveModelNameOptions,
  allowsManualModelNameInput,
  RUNTIME_MODE_OPTIONS,
} from "./modelServiceFormShared";
import { ModelServiceLogModal } from "./ModelServiceLogModal";
import "./ModelServices.scss";

const rootClass = cn("model-services");
const DEFAULT_MODEL_TYPE_OPTIONS = [
  { value: "huggingface", label: "Hugging Face Transformers" },
  { value: "yolo", label: "YOLO" },
  { value: "mmdetection-3", label: "MMDetection (Detectron2类场景)" },
  { value: "spacy", label: "spaCy" },
  { value: "stanfordnlp", label: "StanfordNLP" },
  { value: "opencv", label: "OpenCV" },
  { value: "pytorch", label: "PyTorch" },
  { value: "tensorflow", label: "TensorFlow" },
  { value: "custom", label: "自定义模型" },
];

// 复用数据源分类枚举（image/text/audio/video/table/point_cloud）
const DATA_TYPE_OPTIONS = [
  { value: "image", label: "图像" },
  { value: "text", label: "文本" },
  { value: "audio", label: "音频" },
  { value: "video", label: "视频" },
  { value: "table", label: "表格" },
  { value: "point_cloud", label: "点云" },
];
const SERVICE_STATUS_LABELS = {
  starting: "初始化中",
  running: "运行中",
  stopped: "已停止",
  error: "异常",
};

export const ModelServicesPage = () => {
  const api = React.useContext(ApiContext);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [editingService, setEditingService] = useState(null);
  const [creating, setCreating] = useState(false);
  const [removeExistingModelFile, setRemoveExistingModelFile] = useState(false);
  const [manualModelName, setManualModelName] = useState(false);
  const [discoveredModelTypes, setDiscoveredModelTypes] = useState([]);
  const [logModalService, setLogModalService] = useState(null);
  const [createForm, setCreateForm] = useState({
    name: "",
    model_type: "yolo",
    inference_task: "object_detection",
    model_name: "yolov8n",
    data_type: "image",
    model_file: null,
    runtime_mode: "local",
  });

  useUpdatePageTitle("模型服务管理");

  const fetchServices = async () => {
    setLoading(true);
    try {
      const response = await api.callApi("model-services", { suppressError: true });
      const data = response?.response || response || [];
      setServices(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to fetch model services:", error);
      setServices([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
    fetchDiscoveredModelTypes();
  }, []);

  const fetchDiscoveredModelTypes = async () => {
    try {
      const response = await api.callApi("model-services-discover", { suppressError: true });
      const data = response?.response || response || {};
      const results = Array.isArray(data.results) ? data.results : [];
      const options = results.map((item) => ({
        value: item.id,
        label: item.name || item.id,
        inferenceTasks: Array.isArray(item.inference_tasks) ? item.inference_tasks : [],
        modelOptions: Array.isArray(item.model_options) ? item.model_options : [],
        envSchema: Array.isArray(item.env_schema) ? item.env_schema : [],
        modelNameHint: item.model_name_hint || "",
        modelNameAllowCustomInput: item.model_name_allow_custom_input !== false,
        supportsDocker: !!item.supports_docker,
        officialContainerPort: item.official_container_port || 9090,
      }));
      setDiscoveredModelTypes(options);
      if (options.length > 0) {
        const first = options.some((opt) => opt.value === createForm.model_type)
          ? options.find((opt) => opt.value === createForm.model_type)
          : options[0];
        const task = first?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[first?.value]?.[0] || "custom";
        const modelName = pickDefaultModelName(first?.value, task, first);
        setCreateForm((prev) => ({
          ...prev,
          model_type: first?.value || prev.model_type,
          inference_task: task,
          model_name: modelName,
        }));
      }
    } catch (error) {
      console.error("Failed to discover builtin models:", error);
      setDiscoveredModelTypes([]);
    }
  };

  const pollStartupStatus = async (serviceId, maxSec = 90) => {
    const deadline = Date.now() + maxSec * 1000;
    let last = null;
    while (Date.now() < deadline) {
      const response = await api.callApi("model-services-startup-status", {
        params: { pk: serviceId },
        suppressError: true,
      });
      last = response?.response || response || {};
      if (last.service_status === "error" || last.startup_phase === "failed") {
        return last;
      }
      if (last.service_status === "running" && last.health_ready) {
        return last;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    return last;
  };

  const handleStart = async (item) => {
    try {
      const response = await api.callApi("model-services-start", {
        params: { pk: item.id },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (data.error) {
        alert(data.error);
        await fetchServices();
        return;
      }
      const finalStatus = await pollStartupStatus(item.id);
      await fetchServices();
      if (finalStatus?.service_status === "error" || finalStatus?.startup_phase === "failed") {
        alert(finalStatus?.last_error || finalStatus?.startup_message || "模型服务启动失败，请查看日志");
      }
    } catch (error) {
      console.error("Failed to start model service:", error);
      alert(error?.message || "启动失败");
      await fetchServices();
    }
  };

  const handleStop = async (item) => {
    try {
      await api.callApi("model-services-stop", { params: { pk: item.id } });
      await fetchServices();
    } catch (error) {
      console.error("Failed to stop model service:", error);
      alert("停止失败");
    }
  };

  const handleDelete = async (item) => {
    confirm({
      title: "确认删除",
      body: `确认删除模型服务「${item.name}」吗？`,
      okText: "删除",
      cancelText: "取消",
      onOk: async () => {
        try {
          await api.callApi("model-services-delete", { params: { pk: item.id } });
          await fetchServices();
        } catch (error) {
          console.error("Failed to delete model service:", error);
          alert("删除失败");
        }
      },
    });
  };

  const handleCopyApiUrl = async (item) => {
    if (!item?.api_url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(item.api_url);
      alert("API地址已复制");
    } catch (error) {
      console.error("Failed to copy API url:", error);
    }
  };

  const handleCreate = async () => {
    if (!createForm.name.trim()) {
      alert("请输入模型名称");
      return;
    }
    if (createForm.model_type === "yolo" && createForm.model_name === "custom" && !createForm.model_file) {
      alert("YOLO 选择自定义模型时必须上传模型文件");
      return;
    }
    setCreating(true);
    try {
      const formData = new FormData();
      formData.append("name", createForm.name.trim());
      formData.append("model_type", createForm.model_type);
      formData.append("inference_task", createForm.inference_task);
      formData.append("model_name", createForm.model_name);
      formData.append("runtime_mode", createForm.runtime_mode || "local");
      formData.append("data_types", JSON.stringify([createForm.data_type]));
      if (createForm.model_file) {
        formData.append("model_file", createForm.model_file);
      }

      const base = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${base}/api/model-services/`, {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || "创建失败");
      }

      setShowFormModal(false);
      setEditingService(null);
      setRemoveExistingModelFile(false);
      const fallbackType = (discoveredModelTypes[0]?.value || "yolo");
      const fallbackTask = discoveredModelTypes[0]?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[fallbackType]?.[0] || "custom";
      const fallbackModelName = pickDefaultModelName(fallbackType, fallbackTask, discoveredModelTypes[0]);
      setCreateForm({
        name: "",
        model_type: fallbackType,
        inference_task: fallbackTask,
        model_name: fallbackModelName,
        data_type: "image",
        model_file: null,
      });
      await fetchServices();
    } catch (error) {
      console.error("Failed to create model service:", error);
      alert(error?.message || "创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleViewDetail = async (item) => {
    if (!item?.id) return;
    setShowDetailModal(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const response = await api.callApi("model-services-detail", { params: { pk: item.id }, suppressError: true });
      const data = response?.response || response || null;
      setDetailData(data);
    } catch (error) {
      console.error("Failed to fetch model service detail:", error);
      setDetailData({
        id: item.id,
        name: item.name,
        error: "获取详情失败",
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleEdit = (item) => {
    const currentDataType = Array.isArray(item?.data_types) && item.data_types.length > 0 ? item.data_types[0] : "image";
    setEditingService(item);
    setRemoveExistingModelFile(false);
    setCreateForm({
      name: item?.name || "",
      model_type: item?.model_type || "yolo",
      inference_task: item?.inference_task || "object_detection",
      model_name: item?.model_name || "yolov8n",
      data_type: currentDataType,
      model_file: null,
      runtime_mode: item?.runtime_mode || "local",
    });
    setManualModelName(false);
    setShowFormModal(true);
  };

  const handleUpdate = async () => {
    if (!editingService?.id) return;
    if (!createForm.name.trim()) {
      alert("请输入模型名称");
      return;
    }
    if (
      createForm.model_type === "yolo"
      && createForm.model_name === "custom"
      && !createForm.model_file
      && !(editingService?.model_file && !removeExistingModelFile)
    ) {
      alert("YOLO 选择自定义模型时必须上传模型文件");
      return;
    }
    setCreating(true);
    try {
      const formData = new FormData();
      formData.append("name", createForm.name.trim());
      formData.append("model_type", createForm.model_type);
      formData.append("inference_task", createForm.inference_task);
      formData.append("model_name", createForm.model_name);
      formData.append("runtime_mode", createForm.runtime_mode || "local");
      formData.append("data_types", JSON.stringify([createForm.data_type]));
      if (createForm.model_file) {
        formData.append("model_file", createForm.model_file);
      }
      if (removeExistingModelFile) {
        formData.append("remove_model_file", "true");
      }

      const base = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${base}/api/model-services/${editingService.id}/`, {
        method: "PATCH",
        credentials: "same-origin",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || "更新失败");
      }

      setShowFormModal(false);
      setEditingService(null);
      setRemoveExistingModelFile(false);
      const fallbackType = (discoveredModelTypes[0]?.value || "yolo");
      const fallbackTask = discoveredModelTypes[0]?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[fallbackType]?.[0] || "custom";
      const fallbackModelName = pickDefaultModelName(fallbackType, fallbackTask, discoveredModelTypes[0]);
      setCreateForm({
        name: "",
        model_type: fallbackType,
        inference_task: fallbackTask,
        model_name: fallbackModelName,
        data_type: "image",
        model_file: null,
      });
      await fetchServices();
    } catch (error) {
      console.error("Failed to update model service:", error);
      alert(error?.message || "更新失败");
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    { accessorKey: "name", header: "模型名称" },
    {
      accessorKey: "model_type",
      header: "模型类型",
      cell: ({ row }) => {
        const value = row.original?.model_type;
        const allOptions = discoveredModelTypes.length > 0 ? discoveredModelTypes : DEFAULT_MODEL_TYPE_OPTIONS;
        return <span>{allOptions.find((item) => item.value === value)?.label || value || "-"}</span>;
      },
    },
    {
      accessorKey: "inference_task",
      header: "推理任务",
      size: 170,
      cell: ({ row }) => <span>{INFERENCE_TASK_LABELS[row.original?.inference_task] || row.original?.inference_task || "-"}</span>,
    },
    {
      accessorKey: "model_name",
      header: "具体模型",
      size: 140,
      cell: ({ row }) => <span>{row.original?.model_name || "-"}</span>,
    },
    {
      accessorKey: "data_types",
      header: "数据类型",
      size: 110,
      cell: ({ row }) => {
        const values = row.original?.data_types || [];
        if (!Array.isArray(values) || values.length === 0) return <span>-</span>;
        const labelMap = Object.fromEntries(DATA_TYPE_OPTIONS.map((item) => [item.value, item.label]));
        return <span>{values.map((item) => labelMap[item] || item).join("、")}</span>;
      },
    },
    {
      accessorKey: "service_status",
      header: "服务状态",
      size: 100,
      cell: ({ row }) => <span>{SERVICE_STATUS_LABELS[row.original?.service_status] || row.original?.service_status || "-"}</span>,
    },
    {
      accessorKey: "api_url",
      header: "API地址",
      size: 260,
      cell: ({ row }) => <span>{row.original?.api_url || "-"}</span>,
    },
    {
      accessorKey: "actions",
      header: "操作",
      size: 460,
      cell: ({ row }) => {
        const item = row.original;
        const isRunning = item?.service_status === "running";
        const isActive = isRunning || item?.service_status === "starting";
        const canCopyApi = isRunning && Boolean(item?.api_url);
        const copyHint = canCopyApi
          ? "复制运行中服务的API地址"
          : (isRunning ? "当前服务暂无可复制的API地址" : "仅运行中的模型服务可复制API地址");
        return (
          <div className={rootClass.elem("actions").toClassName()}>
            <Button size="small" onClick={() => (isActive ? handleStop(item) : handleStart(item))}>
              {isActive ? "停止" : "启动"}
            </Button>
            <Tooltip title={copyHint}>
              <span
                className={rootClass.elem("action-wrap").mod({ disabled: !canCopyApi }).toClassName()}
              >
                <Button size="small" variant="secondary" onClick={() => handleCopyApiUrl(item)} disabled={!canCopyApi}>
                  复制API地址
                </Button>
              </span>
            </Tooltip>
            <Button size="small" variant="secondary" onClick={() => handleEdit(item)}>
              编辑
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => setLogModalService({ id: item.id, name: item.name })}
            >
              日志
            </Button>
            <Button size="small" variant="secondary" onClick={() => handleViewDetail(item)}>
              详情
            </Button>
            <Button size="small" variant="negative" onClick={() => handleDelete(item)}>
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  const modelTypeOptions = discoveredModelTypes.length > 0 ? discoveredModelTypes : DEFAULT_MODEL_TYPE_OPTIONS;
  const currentTypeOption = modelTypeOptions.find((item) => item.value === createForm.model_type);
  const inferenceTaskOptions = (currentTypeOption?.inferenceTasks?.length > 0
    ? currentTypeOption.inferenceTasks.map((item) => ({ value: item.value, label: item.label || INFERENCE_TASK_LABELS[item.value] || item.value }))
    : (MODEL_TYPE_TASK_FALLBACK[createForm.model_type] || ["custom"]).map((item) => ({ value: item, label: INFERENCE_TASK_LABELS[item] || item })));
  const selectedTask = createForm.inference_task || inferenceTaskOptions[0]?.value || "custom";
  const modelNameOptions = resolveModelNameOptions(createForm.model_type, selectedTask, currentTypeOption);
  const allowCustomModelInput = allowsManualModelNameInput(createForm.model_type, currentTypeOption);
  const allowedDataTypeValues = MODEL_TYPE_ALLOWED_DATA_TYPES[createForm.model_type] || DATA_TYPE_OPTIONS.map((item) => item.value);
  const allowedDataTypeOptions = DATA_TYPE_OPTIONS.filter((item) => allowedDataTypeValues.includes(item.value));
  const detailClassNames = Array.isArray(detailData?.capabilities?.class_names) ? detailData.capabilities.class_names : [];
  const detailClassMessage = detailData?.capabilities?.message || "暂无 class_name 信息";

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("header").toClassName()}>
        <Typography variant="h3">模型服务管理</Typography>
        <Button
          onClick={() => {
            setEditingService(null);
            setRemoveExistingModelFile(false);
            const fallbackType = (discoveredModelTypes[0]?.value || "yolo");
            const fallbackTask = discoveredModelTypes[0]?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[fallbackType]?.[0] || "custom";
            const fallbackModelName = pickDefaultModelName(fallbackType, fallbackTask, discoveredModelTypes[0]);
            setCreateForm({
              name: "",
              model_type: fallbackType,
              inference_task: fallbackTask,
              model_name: fallbackModelName,
              data_type: "image",
              model_file: null,
            });
            setManualModelName(false);
            setShowFormModal(true);
          }}
        >
          新增模型服务
        </Button>
      </div>

      <DataTable
        data={services}
        columns={columns}
        isLoading={loading}
        emptyState={{
          title: "暂无模型服务",
          description: "请先新增模型服务",
        }}
      />

      {showFormModal && (
        <div className={rootClass.elem("modal-overlay").toClassName()} onClick={() => setShowFormModal(false)}>
          <div className={rootClass.elem("modal").toClassName()} onClick={(e) => e.stopPropagation()}>
            <Typography variant="h3">{editingService ? "编辑模型服务" : "新增模型服务"}</Typography>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>模型名称</label>
              <input
                type="text"
                value={createForm.name}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>模型类型</label>
              <select
                value={createForm.model_type}
                onChange={(e) => {
                  const nextModelType = e.target.value;
                  const selectedType = modelTypeOptions.find((item) => item.value === nextModelType);
                  const nextTask = selectedType?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[nextModelType]?.[0] || "custom";
                  const nextModelName = pickDefaultModelName(nextModelType, nextTask, selectedType);
                  const nextAllowed = MODEL_TYPE_ALLOWED_DATA_TYPES[nextModelType] || DATA_TYPE_OPTIONS.map((item) => item.value);
                  setCreateForm((prev) => {
                    const nextRuntime = selectedType?.supportsDocker
                      ? (prev.runtime_mode === "docker" ? "docker" : "local")
                      : "local";
                    return {
                      ...prev,
                      model_type: nextModelType,
                      inference_task: nextTask,
                      model_name: nextModelName,
                      data_type: nextAllowed.includes(prev.data_type) ? prev.data_type : nextAllowed[0],
                      runtime_mode: nextRuntime,
                    };
                  });
                }}
              >
                {modelTypeOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>运行方式</label>
              <select
                value={createForm.runtime_mode || "local"}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, runtime_mode: e.target.value }))}
              >
                {RUNTIME_MODE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    disabled={opt.value === "docker" && !currentTypeOption?.supportsDocker}
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              {currentTypeOption?.supportsDocker && (
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>
                  官方容器端口 {currentTypeOption.officialContainerPort || 9090}，启动后 API 为
                  http://127.0.0.1:&lt;分配端口&gt;
                </div>
              )}
              {!currentTypeOption?.supportsDocker && createForm.runtime_mode === "docker" && (
                <div style={{ color: "#b45309", fontSize: 12, marginTop: 4 }}>
                  当前模型类型无 docker-compose.yml，请使用本地进程模式
                </div>
              )}
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>推理任务</label>
              <select
                value={createForm.inference_task}
                onChange={(e) => {
                  const nextTask = e.target.value;
                  const selectedType = modelTypeOptions.find((item) => item.value === createForm.model_type);
                  const nextModelName = pickDefaultModelName(createForm.model_type, nextTask, selectedType);
                  setCreateForm((prev) => ({ ...prev, inference_task: nextTask, model_name: nextModelName }));
                }}
              >
                {inferenceTaskOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>具体模型</label>
              {!manualModelName ? (
                <select
                  value={modelNameOptions.some((opt) => opt.value === createForm.model_name)
                    ? createForm.model_name
                    : (modelNameOptions[0]?.value || createForm.model_name)}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "__manual__") {
                      setManualModelName(true);
                      return;
                    }
                    setCreateForm((prev) => ({ ...prev, model_name: value }));
                  }}
                >
                  {(modelNameOptions.length > 0 ? modelNameOptions : [{ value: createForm.model_name || "default", label: createForm.model_name || "default" }]).map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                  {allowCustomModelInput && createForm.model_type !== "yolo" && (
                    <option value="__manual__">其他模型名（手动输入）</option>
                  )}
                </select>
              ) : (
                <>
                  <input
                    type="text"
                    value={createForm.model_name}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, model_name: e.target.value.trim() }))}
                    placeholder="如 bert-base-chinese 或 Hugging Face 模型 ID"
                  />
                  <button
                    type="button"
                    style={{ marginTop: 6, fontSize: 12, color: "#1677ff", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    onClick={() => {
                      setManualModelName(false);
                      setCreateForm((prev) => ({
                        ...prev,
                        model_name: pickDefaultModelName(prev.model_type, prev.inference_task, currentTypeOption),
                      }));
                    }}
                  >
                    返回下拉列表
                  </button>
                </>
              )}
              {currentTypeOption?.modelNameHint && (
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>{currentTypeOption.modelNameHint}</div>
              )}
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>数据类型</label>
              <select
                value={createForm.data_type}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, data_type: e.target.value }))}
              >
                {allowedDataTypeOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>
                {createForm.model_type === "yolo" && createForm.model_name === "custom"
                  ? "模型文件（必传，选择自定义模型时）"
                  : (editingService ? "模型文件（可选，上传后替换）" : "模型文件（支持 zip / pt / onnx 等）")}
              </label>
              {editingService?.model_file && !removeExistingModelFile && (
                <div className={rootClass.elem("existing-file").toClassName()}>
                  <span className={rootClass.elem("existing-file-name").toClassName()}>
                    {String(editingService.model_file).split("/").pop()}
                  </span>
                  <button
                    type="button"
                    className={rootClass.elem("existing-file-delete").toClassName()}
                    onClick={() => setRemoveExistingModelFile(true)}
                    title="删除已有模型文件"
                  >
                    ×
                  </button>
                </div>
              )}
              {editingService?.model_file && removeExistingModelFile && (
                <div className={rootClass.elem("existing-file-removed").toClassName()}>
                  已标记删除已有模型文件，保存后生效
                </div>
              )}
              <input
                type="file"
                onChange={(e) => setCreateForm((prev) => ({ ...prev, model_file: e.target.files?.[0] || null }))}
              />
            </div>
            <div className={rootClass.elem("modal-actions").toClassName()}>
              <Button variant="secondary" onClick={() => setShowFormModal(false)}>
                取消
              </Button>
              <Button onClick={editingService ? handleUpdate : handleCreate} disabled={creating}>
                {creating ? (editingService ? "保存中..." : "创建中...") : (editingService ? "保存" : "创建")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showDetailModal && (
        <div className={rootClass.elem("modal-overlay").toClassName()} onClick={() => setShowDetailModal(false)}>
          <div className={rootClass.elem("modal").mod({ detail: true }).toClassName()} onClick={(e) => e.stopPropagation()}>
            <div className={rootClass.elem("detail-header").toClassName()}>
              <Typography variant="h3">模型服务详情</Typography>
            </div>
            {detailLoading ? (
              <Typography>加载中...</Typography>
            ) : (
              <div className={rootClass.elem("detail").toClassName()}>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>模型名称</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.name || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>模型类型</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.model_type || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>推理任务</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>
                    {INFERENCE_TASK_LABELS[detailData?.inference_task] || detailData?.inference_task || "-"}
                  </div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>具体模型</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.model_name || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>数据类型</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>
                    {Array.isArray(detailData?.data_types) && detailData.data_types.length > 0
                      ? detailData.data_types.map((item) => DATA_TYPE_OPTIONS.find((x) => x.value === item)?.label || item).join("、")
                      : "-"}
                  </div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>服务状态</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>
                    <span className={rootClass.elem("status-chip").toClassName()}>
                      {SERVICE_STATUS_LABELS[detailData?.service_status] || detailData?.service_status || "-"}
                    </span>
                  </div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>API地址</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.api_url || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>进程PID</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.process_pid || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>最近错误</div>
                  <div className={rootClass.elem("detail-value").toClassName()}>{detailData?.last_error || detailData?.error || "-"}</div>
                </div>
                <div className={rootClass.elem("detail-row").mod({ block: true }).toClassName()}>
                  <div className={rootClass.elem("detail-label").toClassName()}>
                    class_name（模型能力）
                    {detailClassNames.length > 0 ? `（${detailClassNames.length}）` : ""}
                  </div>
                  <div className={rootClass.elem("detail-value").toClassName()}>
                    {detailClassNames.length > 0 ? (
                      <div className={rootClass.elem("class-list").toClassName()}>
                        {detailClassNames.map((name) => (
                          <span key={name} className={rootClass.elem("class-chip").toClassName()}>
                            {name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className={rootClass.elem("detail-muted").toClassName()}>{detailClassMessage}</span>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div className={rootClass.elem("modal-actions").toClassName()}>
              {detailData?.id && (
                <Button
                  variant="secondary"
                  onClick={() => setLogModalService({ id: detailData.id, name: detailData.name })}
                >
                  查看日志
                </Button>
              )}
              <Button variant="secondary" onClick={() => setShowDetailModal(false)}>
                关闭
              </Button>
            </div>
          </div>
        </div>
      )}

      <ModelServiceLogModal
        open={Boolean(logModalService?.id)}
        onClose={() => setLogModalService(null)}
        serviceId={logModalService?.id}
        serviceName={logModalService?.name}
      />
    </div>
  );
};

ModelServicesPage.title = "模型服务管理";
ModelServicesPage.path = "/model-services";
ModelServicesPage.exact = true;
