import React, { useEffect, useMemo, useState } from "react";
import { Button, Typography } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import {
  DATA_TYPE_OPTIONS,
  INFERENCE_TASK_LABELS,
  MODEL_TYPE_ALLOWED_DATA_TYPES,
  MODEL_TYPE_TASK_FALLBACK,
  SERVICE_STATUS_LABELS,
  buildDefaultWizardForm,
  pickDefaultModelName,
  resolveModelNameOptions,
  RUNTIME_MODE_OPTIONS,
} from "../ModelServices/modelServiceFormShared";
import { ModelServiceLogModal } from "../ModelServices/ModelServiceLogModal";

const overlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.45)",
  zIndex: 1200,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 24,
};

const panelStyle = {
  background: "#fff",
  borderRadius: 8,
  width: "min(640px, 100%)",
  maxHeight: "90vh",
  overflow: "auto",
  padding: 24,
  boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
};

const rowStyle = { marginBottom: 16 };
const labelStyle = { display: "block", marginBottom: 6, fontWeight: 500 };
const inputStyle = { width: "100%", padding: "8px 10px", border: "1px solid #d9d9d9", borderRadius: 4 };

function serviceFormFromDetail(data) {
  const dataTypes = Array.isArray(data?.data_types) ? data.data_types : [];
  const runtimeEnv = data?.runtime_env && typeof data.runtime_env === "object" ? data.runtime_env : {};
  return {
    name: data?.name || "",
    model_type: data?.model_type || "yolo",
    inference_task: data?.inference_task || "object_detection",
    model_name: data?.model_name || "yolov8n",
    data_type: dataTypes[0] || "image",
    model_file: null,
    is_shared: !!data?.is_shared,
    device: runtimeEnv.DEVICE || "cpu",
    existing_model_file: data?.model_file ? String(data.model_file).split("/").pop() : "",
    remove_model_file: false,
    service_status: data?.service_status || "stopped",
    runtime_mode: data?.runtime_mode || "local",
  };
}

export const TaskInlineModelServiceWizard = ({
  open,
  onClose,
  taskId,
  serviceId = null,
  templateCategory,
  labelConfig,
  onCreated,
  onUpdated,
}) => {
  const api = React.useContext(ApiContext);
  const isEditMode = Boolean(serviceId);
  const [discoveredModelTypes, setDiscoveredModelTypes] = useState([]);
  const [form, setForm] = useState(() => buildDefaultWizardForm([], templateCategory));
  const [saving, setSaving] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [labelHint, setLabelHint] = useState("");
  const [manualModelName, setManualModelName] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const loadDiscover = async () => {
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
      } catch (error) {
        console.error("discover model types failed:", error);
      }
    };
    loadDiscover();
    return undefined;
  }, [open, api]);

  useEffect(() => {
    if (!open) return;
    setManualModelName(false);
    setLabelHint("");

    if (!isEditMode) {
      setForm((prev) => ({
        ...buildDefaultWizardForm(discoveredModelTypes, templateCategory),
        name: prev.name || (taskId ? `任务${taskId}-预标注` : "预标注模型服务"),
      }));
      return undefined;
    }

    let cancelled = false;
    setLoadingDetail(true);
    (async () => {
      try {
        const response = await api.callApi("model-services-detail", {
          params: { pk: serviceId },
          suppressError: true,
        });
        const data = response?.response || response || {};
        if (cancelled) return;
        setForm(serviceFormFromDetail(data));
      } catch (error) {
        console.error("load model service detail failed:", error);
        if (!cancelled) {
          setLabelHint("加载模型服务失败，请关闭后重试");
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, isEditMode, serviceId, taskId, templateCategory, discoveredModelTypes, api]);

  const selectedTypeMeta = useMemo(
    () => discoveredModelTypes.find((item) => item.value === form.model_type),
    [discoveredModelTypes, form.model_type],
  );

  const inferenceTaskOptions = useMemo(() => {
    const tasks = selectedTypeMeta?.inferenceTasks?.length
      ? selectedTypeMeta.inferenceTasks
      : (MODEL_TYPE_TASK_FALLBACK[form.model_type] || ["custom"]).map((value) => ({
          value,
          label: INFERENCE_TASK_LABELS[value] || value,
        }));
    return tasks;
  }, [selectedTypeMeta, form.model_type]);

  const modelNameOptions = useMemo(
    () => resolveModelNameOptions(form.model_type, form.inference_task, selectedTypeMeta),
    [selectedTypeMeta, form.model_type, form.inference_task],
  );

  useEffect(() => {
    if (!open || !form.model_name) return;
    const inList = modelNameOptions.some((opt) => opt.value === form.model_name);
    if (!inList && form.model_name !== "custom" && form.model_name !== "all") {
      setManualModelName(true);
    }
  }, [open, form.model_name, modelNameOptions]);

  const allowCustomModelInput = selectedTypeMeta?.modelNameAllowCustomInput !== false;

  const allowedDataTypes = MODEL_TYPE_ALLOWED_DATA_TYPES[form.model_type] || DATA_TYPE_OPTIONS.map((d) => d.value);

  const showDeviceField = (selectedTypeMeta?.envSchema || []).some((item) => item.key === "DEVICE")
    || form.model_type === "yolo";

  const formDisabled = loadingDetail;

  const buildFormData = () => {
    const runtimeEnv = {};
    if (showDeviceField && (form.device || "").trim()) {
      runtimeEnv.DEVICE = form.device.trim();
    }

    const formData = new FormData();
    formData.append("name", form.name.trim());
    formData.append("model_type", form.model_type);
    formData.append("inference_task", form.inference_task);
    formData.append("model_name", form.model_name);
    formData.append("runtime_mode", form.runtime_mode || "local");
    formData.append("data_types", JSON.stringify([form.data_type]));
    if (!isEditMode) {
      formData.append("source_project_id", String(taskId));
      formData.append("is_shared", form.is_shared ? "true" : "false");
      formData.append("auto_stop_enabled", "true");
    }
    if (Object.keys(runtimeEnv).length > 0) {
      formData.append("runtime_env", JSON.stringify(runtimeEnv));
    }
    if (form.model_file) {
      formData.append("model_file", form.model_file);
    }
    if (isEditMode && form.remove_model_file) {
      formData.append("remove_model_file", "true");
    }
    return formData;
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      alert("请输入模型名称");
      return;
    }
    if (form.model_type === "yolo" && form.model_name === "custom" && !form.model_file && !form.existing_model_file) {
      alert("YOLO 自定义模型须上传权重文件");
      return;
    }
    if (!isEditMode && !taskId) {
      alert("请先保存任务草稿后再创建模型服务");
      return;
    }

    setSaving(true);
    try {
      const base = window.APP_SETTINGS?.hostname || "";
      const formData = buildFormData();
      const url = isEditMode ? `${base}/api/model-services/${serviceId}/` : `${base}/api/model-services/`;
      const method = isEditMode ? "PATCH" : "POST";
      const resp = await fetch(url, {
        method,
        credentials: "same-origin",
        body: formData,
      });
      const result = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const detail = result?.model_file?.[0] || result?.detail || result?.error || JSON.stringify(result);
        throw new Error(detail || (isEditMode ? "更新失败" : "创建失败"));
      }

      const payload = {
        id: result.id,
        api_url: result.api_url || "",
        is_shared: !!result.is_shared,
        service_status: result.service_status || "stopped",
        name: result.name,
        source_project_id: result.source_project_id,
      };
      if (isEditMode) {
        onUpdated?.(payload);
      } else {
        onCreated?.(payload);
      }
      onClose?.();
    } catch (error) {
      console.error("save model service failed:", error);
      alert(error?.message || (isEditMode ? "更新失败" : "创建失败"));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div style={overlayStyle} onClick={() => !saving && onClose?.()}>
      <div style={panelStyle} onClick={(e) => e.stopPropagation()}>
        <Typography variant="headline" size="small" style={{ marginBottom: 16 }}>
          {isEditMode ? "编辑预标注模型服务" : "新建预标注模型服务"}
        </Typography>

        {isEditMode && form.service_status === "running" && (
          <div style={{ color: "#666", fontSize: 13, marginBottom: 12 }}>
            服务运行中也可保存配置；部分项需停止后重新启动才会生效。
          </div>
        )}

        {loadingDetail ? (
          <div style={{ color: "#666", marginBottom: 16 }}>加载服务配置…</div>
        ) : (
          <>
            <div style={rowStyle}>
              <label style={labelStyle}>模型名称</label>
              <input
                style={inputStyle}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                disabled={formDisabled}
              />
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>模型类型</label>
              <select
                style={inputStyle}
                value={form.model_type}
                disabled={formDisabled}
                onChange={(e) => {
                  const model_type = e.target.value;
                  const meta = discoveredModelTypes.find((item) => item.value === model_type);
                  const inference_task = meta?.inferenceTasks?.[0]?.value
                    || MODEL_TYPE_TASK_FALLBACK[model_type]?.[0]
                    || "custom";
                  const model_name = pickDefaultModelName(model_type, inference_task, meta);
                  setForm((p) => ({
                    ...p,
                    model_type,
                    inference_task,
                    model_name,
                    runtime_mode: meta?.supportsDocker && p.runtime_mode === "docker" ? "docker" : "local",
                  }));
                  setManualModelName(false);
                }}
              >
                {discoveredModelTypes.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>运行方式</label>
              <select
                style={inputStyle}
                value={form.runtime_mode || "local"}
                disabled={formDisabled}
                onChange={(e) => setForm((p) => ({ ...p, runtime_mode: e.target.value }))}
              >
                {RUNTIME_MODE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    disabled={opt.value === "docker" && !selectedTypeMeta?.supportsDocker}
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              {selectedTypeMeta?.supportsDocker && (
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>
                  Docker 模式使用官方 compose，容器内端口 {selectedTypeMeta.officialContainerPort || 9090}
                </div>
              )}
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>推理任务</label>
              <select
                style={inputStyle}
                value={form.inference_task}
                disabled={formDisabled}
                onChange={(e) => {
                  const inference_task = e.target.value;
                  const model_name = pickDefaultModelName(form.model_type, inference_task, selectedTypeMeta);
                  setForm((p) => ({ ...p, inference_task, model_name }));
                  setManualModelName(false);
                }}
              >
                {inferenceTaskOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label || INFERENCE_TASK_LABELS[opt.value] || opt.value}</option>
                ))}
              </select>
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>具体模型</label>
              {!manualModelName ? (
                <select
                  style={inputStyle}
                  disabled={formDisabled}
                  value={modelNameOptions.some((opt) => opt.value === form.model_name) ? form.model_name : modelNameOptions[0]?.value}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "__manual__") {
                      setManualModelName(true);
                      return;
                    }
                    setForm((p) => ({ ...p, model_name: value }));
                  }}
                >
                  {modelNameOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                  {allowCustomModelInput && (
                    <option value="__manual__">其他 Ultralytics 模型名（手动输入）</option>
                  )}
                </select>
              ) : (
                <>
                  <input
                    style={inputStyle}
                    value={form.model_name}
                    disabled={formDisabled}
                    onChange={(e) => setForm((p) => ({ ...p, model_name: e.target.value.trim() }))}
                    placeholder="如 yolo11m-cls（无需本地已有，启动任务时自动下载）"
                  />
                  <button
                    type="button"
                    style={{ marginTop: 6, fontSize: 12, color: "#1677ff", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    disabled={formDisabled}
                    onClick={() => {
                      setManualModelName(false);
                      setForm((p) => ({
                        ...p,
                        model_name: pickDefaultModelName(p.model_type, p.inference_task, selectedTypeMeta),
                      }));
                    }}
                  >
                    返回下拉列表
                  </button>
                </>
              )}
              {selectedTypeMeta?.modelNameHint && (
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>{selectedTypeMeta.modelNameHint}</div>
              )}
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>数据类型</label>
              <select
                style={inputStyle}
                value={form.data_type}
                disabled={formDisabled}
                onChange={(e) => setForm((p) => ({ ...p, data_type: e.target.value }))}
              >
                {DATA_TYPE_OPTIONS.filter((d) => allowedDataTypes.includes(d.value)).map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div style={rowStyle}>
              <label style={labelStyle}>模型权重文件</label>
              {form.existing_model_file && !form.remove_model_file && (
                <div style={{ fontSize: 13, marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
                  <span>当前：{form.existing_model_file}</span>
                  {!formDisabled && (
                    <button
                      type="button"
                      style={{ fontSize: 12, color: "#cf1322", background: "none", border: "none", cursor: "pointer" }}
                      onClick={() => setForm((p) => ({ ...p, remove_model_file: true }))}
                    >
                      移除
                    </button>
                  )}
                </div>
              )}
              {form.remove_model_file && (
                <div style={{ fontSize: 12, color: "#666", marginBottom: 8 }}>保存后将删除已有权重文件</div>
              )}
              <input
                type="file"
                disabled={formDisabled}
                onChange={(e) => setForm((p) => ({ ...p, model_file: e.target.files?.[0] || null }))}
              />
              <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>
                建议上传与当前数据集标签匹配的自训练权重（如 .pt）
              </div>
            </div>

            {showDeviceField && (
              <div style={rowStyle}>
                <label style={labelStyle}>运行设备 (DEVICE)</label>
                <input
                  style={inputStyle}
                  value={form.device}
                  disabled={formDisabled}
                  onChange={(e) => setForm((p) => ({ ...p, device: e.target.value }))}
                  placeholder="cpu 或 cuda:0"
                />
              </div>
            )}

            <div style={rowStyle}>
              <label style={{ color: isEditMode ? "#666" : undefined }}>
                <input
                  type="checkbox"
                  checked={!!form.is_shared}
                  disabled={isEditMode || formDisabled}
                  onChange={(e) => setForm((p) => ({ ...p, is_shared: e.target.checked }))}
                />
                {" "}
                共享给其他标注任务使用（默认关闭；关闭时本任务预标注结束后自动停服）
              </label>
              {isEditMode && form.is_shared && (
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>共享属性创建后不可修改</div>
              )}
            </div>
          </>
        )}

        {labelHint && (
          <div style={{ color: "#b45309", fontSize: 12, marginBottom: 12 }}>{labelHint}</div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          {isEditMode && serviceId ? (
            <Button look="outlined" onClick={() => setLogModalOpen(true)} disabled={saving}>
              查看启动日志
            </Button>
          ) : (
            <span />
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <Button look="outlined" onClick={onClose} disabled={saving}>取消</Button>
            <Button
              look="primary"
              onClick={handleSave}
              disabled={saving || loadingDetail}
            >
              {saving ? (isEditMode ? "保存中…" : "创建中…") : (isEditMode ? "保存" : "创建")}
            </Button>
          </div>
        </div>
      </div>

      {isEditMode && serviceId && (
        <ModelServiceLogModal
          open={logModalOpen}
          onClose={() => setLogModalOpen(false)}
          serviceId={serviceId}
          serviceName={form.name}
        />
      )}
    </div>
  );
};
