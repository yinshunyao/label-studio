import React, { useCallback, useEffect, useState } from "react";
import { Button, DataTable, Typography } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { canAccessTemplateManagement } from "../../utils/rolePermissions";
import { confirm } from "../../components/Modal/Modal";
import { INFERENCE_TASK_LABELS } from "../ModelServices/modelServiceFormShared";
import "./ModelTemplateManagement.scss";

const rootClass = cn("model-template-management");

const isTemplateManagerRole = (user) => {
  const roleCode = String(user?.role_code ?? user?.role?.code ?? user?.role ?? "")
    .trim()
    .toLowerCase();
  return canAccessTemplateManagement(roleCode);
};

const formatBytes = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

/** 单元格长文本：单行省略，hover 看全文 */
const CellText = ({ value, mono = false, muted = false, title }) => {
  const text = value == null || value === "" ? "-" : String(value);
  return (
    <span
      className={rootClass.elem("cell-text").mod({ mono, muted }).toClassName()}
      title={title ?? (text !== "-" ? text : undefined)}
    >
      {text}
    </span>
  );
};

const formatDisplayName = (item) => {
  const id = item?.template_id || "";
  const name = (item?.display_name || "").trim();
  if (!name || name === id) return null;
  return name;
};

const formatApiErrorPayload = (payload, fallback = "操作失败") => {
  if (!payload || typeof payload !== "object") return fallback;
  if (payload.error) return String(payload.error);
  if (payload.message) return String(payload.message);
  if (payload.detail) return String(payload.detail);
  const parts = Object.entries(payload).flatMap(([key, value]) => {
    if (Array.isArray(value)) return value.map((item) => `${key}: ${item}`);
    if (typeof value === "string") return [`${key}: ${value}`];
    return [];
  });
  return parts.length > 0 ? parts.join("\n") : fallback;
};

const emptyForm = () => ({
  template_id: "",
  display_name: "",
  description: "",
  archive: null,
});

export const ModelTemplateManagementPage = () => {
  const api = React.useContext(ApiContext);
  const { user } = useAuth();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [form, setForm] = useState(emptyForm());
  const [detailData, setDetailData] = useState(null);

  const canAccess = isTemplateManagerRole(user);
  useUpdatePageTitle("模型模板管理");

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.callApi("model-templates", { suppressError: true });
      const data = response?.response || response || {};
      setTemplates(Array.isArray(data.results) ? data.results : []);
    } catch (error) {
      console.error("Failed to fetch model templates:", error);
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (canAccess) fetchTemplates();
  }, [canAccess, fetchTemplates]);

  const openCreate = () => {
    setFormMode("create");
    setForm(emptyForm());
    setShowFormModal(true);
  };

  const openEdit = (item) => {
    setFormMode("edit");
    setForm({
      template_id: item.template_id,
      display_name: item.display_name || item.template_id,
      description: item.description || "",
      archive: null,
    });
    setShowFormModal(true);
  };

  const openDetail = async (item) => {
    setShowDetailModal(true);
    setDetailData({ loading: true });
    try {
      const response = await api.callApi("model-templates-detail", {
        params: { template_id: item.template_id },
        suppressError: true,
      });
      setDetailData(response?.response || response || item);
    } catch (error) {
      setDetailData({ ...item, error: error?.message || "加载失败" });
    }
  };

  const handleSubmit = async () => {
    const templateId = form.template_id.trim().toLowerCase();
    if (formMode === "create") {
      if (!templateId) {
        alert("请填写模板标识");
        return;
      }
      if (!/^[a-z][a-z0-9_-]{0,63}$/.test(templateId)) {
        alert("模板标识须以小写字母开头，仅可包含小写字母、数字、下划线与连字符");
        return;
      }
      if (!form.archive) {
        alert("请上传压缩包");
        return;
      }
    }

    setSaving(true);
    try {
      const formData = new FormData();
      if (formMode === "create") {
        formData.append("template_id", templateId);
      }
      if (form.display_name.trim()) formData.append("display_name", form.display_name.trim());
      if (form.description.trim()) formData.append("description", form.description.trim());
      if (form.archive) formData.append("archive", form.archive);

      const base = window.APP_SETTINGS?.hostname || "";
      const url =
        formMode === "create"
          ? `${base}/api/model-templates/`
          : `${base}/api/model-templates/${encodeURIComponent(form.template_id)}/`;
      const response = await fetch(url, {
        method: formMode === "create" ? "POST" : "PATCH",
        credentials: "same-origin",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(formatApiErrorPayload(result, formMode === "create" ? "上传失败" : "更新失败"));
      }
      alert(result?.message || "操作成功");
      setShowFormModal(false);
      setForm(emptyForm());
      await fetchTemplates();
    } catch (error) {
      alert(error?.message || "操作失败");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item) => {
    confirm({
      title: "确认删除",
      body: `确认删除模型模板「${item.display_name || item.template_id}」吗？删除后不可恢复。`,
      okText: "删除",
      cancelText: "取消",
      onOk: async () => {
        try {
          await api.callApi("model-templates-delete", {
            params: { template_id: item.template_id },
          });
          await fetchTemplates();
        } catch (error) {
          alert(error?.message || "删除失败");
        }
      },
    });
  };

  if (!canAccess) {
    return (
      <div className={rootClass.toClassName()}>
        <Typography variant="h3">模型模板管理</Typography>
        <Typography>仅组织管理员可访问此页面。</Typography>
      </div>
    );
  }

  const columns = [
    {
      accessorKey: "template_id",
      header: "模板标识",
      size: 220,
      minSize: 160,
      cell: ({ row }) => (
        <CellText value={row.original?.template_id} mono />
      ),
    },
    {
      accessorKey: "display_name",
      header: "显示名称",
      size: 160,
      minSize: 120,
      cell: ({ row }) => {
        const label = formatDisplayName(row.original);
        if (!label) {
          return <CellText value="同标识" muted />;
        }
        return <CellText value={label} />;
      },
    },
    {
      accessorKey: "source",
      header: "来源",
      size: 72,
      minSize: 64,
      maxSize: 88,
      cell: ({ row }) => (
        <CellText
          value={row.original?.source_label || (row.original?.source === "upload" ? "上传" : "内置")}
        />
      ),
    },
    {
      accessorKey: "inference_tasks",
      header: "推理任务",
      size: 200,
      minSize: 140,
      cell: ({ row }) => {
        const tasks = Array.isArray(row.original?.inference_tasks) ? row.original.inference_tasks : [];
        if (tasks.length === 0) return <CellText value="-" />;
        const text = tasks
          .map((t) => INFERENCE_TASK_LABELS[t.value || t] || t.label || t.value || t)
          .join("、");
        return <CellText value={text} title={text} />;
      },
    },
    {
      accessorKey: "file_count",
      header: "文件数",
      size: 72,
      minSize: 64,
      maxSize: 88,
      cell: ({ row }) => <CellText value={row.original?.file_count ?? "-"} />,
    },
    {
      accessorKey: "updated_at",
      header: "更新时间",
      size: 150,
      minSize: 130,
      cell: ({ row }) => {
        const value = row.original?.updated_at;
        if (!value) return <CellText value="-" />;
        const text = String(value).replace("T", " ").replace("+00:00", "");
        return <CellText value={text} mono />;
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      size: 240,
      minSize: 220,
      meta: { noDivider: true },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={rootClass.elem("actions").toClassName()}>
            <Button size="small" variant="secondary" onClick={() => openDetail(item)}>
              详情
            </Button>
            <Button size="small" variant="secondary" onClick={() => openEdit(item)}>
              编辑
            </Button>
            <Button
              size="small"
              variant="negative"
              disabled={!item?.deletable}
              onClick={() => item?.deletable && handleDelete(item)}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  const detailTasks = Array.isArray(detailData?.inference_tasks) ? detailData.inference_tasks : [];
  const discover = detailData?.discover;

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("header").toClassName()}>
        <div>
          <Typography variant="h3">模型模板管理</Typography>
        </div>
        <Button onClick={openCreate}>上传模型模板</Button>
      </div>

      <div className={rootClass.elem("table-wrap").toClassName()}>
        <DataTable
          data={templates}
          columns={columns}
          isLoading={loading}
          className={rootClass.elem("table").toClassName()}
          pinColumns={["actions"]}
          emptyState={{
            title: "暂无模型模板",
            description: "点击「上传模型模板」添加",
          }}
        />
      </div>

      {showFormModal && (
        <div className={rootClass.elem("modal-overlay").toClassName()} onClick={() => setShowFormModal(false)}>
          <div className={rootClass.elem("modal").toClassName()} onClick={(e) => e.stopPropagation()}>
            <Typography variant="h3">{formMode === "create" ? "上传模型模板" : "编辑模型模板"}</Typography>
            {formMode === "create" && (
              <div className={rootClass.elem("form-item").toClassName()}>
                <label>模板标识</label>
                <input
                  type="text"
                  placeholder="如 pdf2md_opendataloader"
                  value={form.template_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, template_id: e.target.value }))}
                />
                <div className={rootClass.elem("hint").toClassName()}>
                  英文字母开头，仅含字母、数字、下划线与连字符；不可与已有模板重复。
                </div>
              </div>
            )}
            {formMode === "edit" && (
              <div className={rootClass.elem("form-item").toClassName()}>
                <label>模板标识</label>
                <input type="text" value={form.template_id} disabled />
              </div>
            )}
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>显示名称</label>
              <input
                type="text"
                value={form.display_name}
                onChange={(e) => setForm((prev) => ({ ...prev, display_name: e.target.value }))}
              />
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>描述</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </div>
            <div className={rootClass.elem("form-item").toClassName()}>
              <label>{formMode === "create" ? "压缩包" : "替换压缩包（可选）"}</label>
              <input
                type="file"
                accept=".zip,.tar.gz,.tgz,application/zip,application/gzip"
                onChange={(e) => setForm((prev) => ({ ...prev, archive: e.target.files?.[0] || null }))}
              />
              <div className={rootClass.elem("hint").toClassName()}>
                支持 zip、tar.gz 格式。编辑时不上传压缩包则仅更新名称与描述。
              </div>
            </div>
            <div className={rootClass.elem("modal-actions").toClassName()}>
              <Button variant="secondary" onClick={() => setShowFormModal(false)}>
                取消
              </Button>
              <Button onClick={handleSubmit} disabled={saving}>
                {saving ? "提交中..." : formMode === "create" ? "安装" : "保存"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showDetailModal && detailData && (
        <div className={rootClass.elem("modal-overlay").toClassName()} onClick={() => setShowDetailModal(false)}>
          <div className={rootClass.elem("modal").mod({ detail: true }).toClassName()} onClick={(e) => e.stopPropagation()}>
            <Typography variant="h3">模板详情</Typography>
            {detailData.loading ? (
              <Typography>加载中...</Typography>
            ) : (
              <div className={rootClass.elem("detail").toClassName()}>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>模板标识</span>
                  <span>{detailData.template_id}</span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>显示名称</span>
                  <span>{detailData.display_name || "-"}</span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>来源</span>
                  <span>{detailData.source_label || detailData.source || "-"}</span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>目录路径</span>
                  <span>{detailData.path || "-"}</span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>文件数 / 大小</span>
                  <span>
                    {detailData.file_count ?? "-"} / {formatBytes(detailData.total_bytes)}
                  </span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>推理任务</span>
                  <span>
                    {detailTasks.length > 0
                      ? detailTasks.map((t) => INFERENCE_TASK_LABELS[t.value] || t.label || t.value).join("、")
                      : "-"}
                  </span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>Docker 支持</span>
                  <span>{detailData.supports_docker || discover?.supports_docker ? "是" : "否"}</span>
                </div>
                <div className={rootClass.elem("detail-row").toClassName()}>
                  <span>描述</span>
                  <span>{detailData.description || "-"}</span>
                </div>
                {detailData.error && (
                  <div className={rootClass.elem("detail-error").toClassName()}>{detailData.error}</div>
                )}
              </div>
            )}
            <div className={rootClass.elem("modal-actions").toClassName()}>
              <Button variant="secondary" onClick={() => setShowDetailModal(false)}>
                关闭
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

ModelTemplateManagementPage.title = "模型模板管理";
ModelTemplateManagementPage.path = "/model-templates";
ModelTemplateManagementPage.exact = true;
