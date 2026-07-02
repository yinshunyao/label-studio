import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, ToastType, Typography, useToast } from "@humansignal/ui";
import { ConfigPage } from "../CreateProject/Config/Config";
import { TemplatesList } from "../CreateProject/Config/TemplatesList";
import { TemplatePromptEditorPanel } from "./TemplatePromptEditor";
import { ApiContext } from "../../providers/ApiProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { confirm } from "../../components/Modal/Modal";
import { cn } from "../../utils/bem";
import { canAccessTemplateManagement, canEditLabelConfigCode } from "../../utils/rolePermissions";
import "./AnnotationTemplateManagement.scss";

const rootClass = cn("annotation-template-management");

const isTemplateManagerRole = (user) => {
  const roleCode = String(
    user?.role_code ??
      user?.role?.code ??
      user?.role ??
      user?.active_organization_role ??
      "",
  )
    .trim()
    .toLowerCase();
  return canAccessTemplateManagement(roleCode);
};

const getTemplateId = (template) =>
  template?.template_key || template?.title || template?.name || "";

const resolvePreviewImageUrl = (image, previewImageUrl) => {
  const apiPreview = String(previewImageUrl || "").trim();
  if (apiPreview) {
    if (apiPreview.startsWith("http://") || apiPreview.startsWith("https://")) return apiPreview;
    const host = window.APP_SETTINGS?.hostname || "";
    return `${host}${apiPreview.startsWith("/") ? apiPreview : `/${apiPreview}`}`;
  }
  const raw = String(image || "").trim();
  if (!raw) return "/static/samples/sample.jpg";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("/")) return raw;
  return `/${raw.replace(/^\/+/, "")}`;
};

export const AnnotationTemplateManagementPage = () => {
  const api = React.useContext(ApiContext);
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);
  const previewFileInputRef = useRef(null);
  const latestConfigRef = useRef("");
  const promptDraftRef = useRef({ smart: "", pre: "" });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupLabelMap, setGroupLabelMap] = useState({});
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [configSnapshot, setConfigSnapshot] = useState("");
  const [activePanel, setActivePanel] = useState("config");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [pickerGroup, setPickerGroup] = useState(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneSourceTemplate, setCloneSourceTemplate] = useState(null);
  const [cloneName, setCloneName] = useState("");

  const canAccess = isTemplateManagerRole(user);
  const hideCodeMode = !canEditLabelConfigCode(user?.role_code ?? user?.role?.code);
  const selectedTemplate = useMemo(
    () => templates.find((item) => getTemplateId(item) === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const previewImageUrl = useMemo(() => {
    const base = resolvePreviewImageUrl(selectedTemplate?.image, selectedTemplate?.preview_image_url);
    return previewVersion ? `${base}${base.includes("?") ? "&" : "?"}v=${previewVersion}` : base;
  }, [selectedTemplate?.image, selectedTemplate?.preview_image_url, previewVersion]);

  const templateTitleToChinese = useMemo(
    () => ({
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
      "Time Series Forecasting": "时间序列预测",
      "Signal Quality": "信号质量",
      "Activity Recognition": "活动识别",
      "Change Point Detection": "变化点检测",
      "Outliers & Anomaly Detection": "异常值与异常检测",
      "Pairwise classification": "成对分类",
      "ASR Hypotheses Selection": "ASR假设选择",
      "Text-to-Image Generation": "文本生成图像",
      "Pairwise regression": "成对回归",
      "Document Retrieval": "文档检索",
      "Content-based Image Retrieval": "基于内容的图像检索",
      "Search Page Ranking": "搜索页面排名",
      "HTML Entity Recognition": "HTML实体识别",
      "Tabular Data": "表格数据",
      "PDF Classification": "PDF分类",
      "Freeform Metadata": "自由元数据",
      "HTML NER Tagging": "HTML NER标注",
      "Two-Level Sentiment Analysis of X / Twitter posts": "X/Twitter帖子两级情感分析",
      "OCR Invoices Pre-NER BIO Format": "发票OCR预NER BIO格式",
      "NER Tagging for Invoices (BIO Format)": "发票NER标注（BIO格式）",
      "Breast Cancer Mammogram Classification": "乳腺癌乳腺X光片分类",
      "html-ner-tagging": "HTML NER标注",
      "x-twitter-two-level-sentiment-analysis": "X/Twitter帖子两级情感分析",
      "ocr-invoices-pre-ner-bio-format": "发票OCR预NER BIO格式",
      "ner-tagging-for-invoices-bio-format": "发票NER标注（BIO格式）",
      "breast-cancer-mammogram-classification": "乳腺癌乳腺X光片分类",
    }),
    [],
  );

  const normalizeTemplateKey = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  const normalizedTemplateTitleMap = useMemo(
    () =>
      Object.entries(templateTitleToChinese).reduce((acc, [key, value]) => {
        const normalizedKey = normalizeTemplateKey(key);
        if (normalizedKey) acc[normalizedKey] = value;
        return acc;
      }, {}),
    [templateTitleToChinese],
  );

  const getTemplateDisplayName = (template) => {
    const candidates = [
      template?.title,
      template?.name,
      template?.template_key,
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
    // 与任务配置向导一致：优先展示 config.yml 中的 title/name，勿回退到 template_key（英文目录名）
    return template?.title || template?.name || template?.template_key || "";
  };

  const loadPromptDraft = async (templateId) => {
    if (!templateId || !api) {
      promptDraftRef.current = { smart: "", pre: "" };
      return;
    }
    try {
      const response = await api.callApi("tasks-center-system-templates-prompts", {
        params: { template_id: templateId },
        suppressError: true,
      });
      const data = response?.response || response || {};
      promptDraftRef.current = {
        smart: data.smart_generate_prompt_template || data.default_smart_generate_prompt_template || "",
        pre: data.pre_annotate_prompt_template || data.default_pre_annotate_prompt_template || "",
      };
    } catch (error) {
      console.error("Failed to load template prompt draft:", error);
    }
  };

  const fetchTemplates = async (options = {}) => {
    const preferTemplateId = options.preferTemplateId || "";
    setLoading(true);
    try {
      const result = await api.callApi("tasks-center-system-templates-list", { suppressError: true });
      const data = result?.response || result || {};
      const nextTemplates = data.templates || [];
      const nextGroups = data.groups || [];
      const nextGroupLabels = data.groups_labels || [];
      const labelsMap = {};
      nextGroups.forEach((group, index) => {
        labelsMap[group] = nextGroupLabels[index] || group;
      });

      setTemplates(nextTemplates);
      setGroups(nextGroups);
      setGroupLabelMap(labelsMap);

      const fallbackGroup = nextGroups[0] || "";
      const finalGroup = selectedGroup && nextGroups.includes(selectedGroup) ? selectedGroup : fallbackGroup;
      setSelectedGroup(finalGroup);

      const templatesInGroup = nextTemplates.filter((item) => !finalGroup || item.group === finalGroup);
      const fallbackTemplate = templatesInGroup[0] || null;
      const finalTemplateId =
        preferTemplateId && nextTemplates.some((item) => getTemplateId(item) === preferTemplateId)
          ? preferTemplateId
          : selectedTemplateId && nextTemplates.some((item) => getTemplateId(item) === selectedTemplateId)
            ? selectedTemplateId
            : getTemplateId(fallbackTemplate);

      setSelectedTemplateId(finalTemplateId);
      const finalTemplate = nextTemplates.find((item) => getTemplateId(item) === finalTemplateId) || fallbackTemplate;
      const nextConfig = finalTemplate?.config || "";
      setConfigSnapshot(nextConfig);
      latestConfigRef.current = nextConfig;
      if (!pickerGroup && finalTemplate?.group) {
        setPickerGroup(finalTemplate.group);
      }
      await loadPromptDraft(finalTemplateId);
    } catch (error) {
      console.error("Failed to load system templates:", error);
      toast?.show({ message: "加载系统模板失败", type: ToastType.error });
      setTemplates([]);
      setGroups([]);
      setGroupLabelMap({});
      setSelectedGroup("");
      setSelectedTemplateId("");
      setConfigSnapshot("");
      latestConfigRef.current = "";
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canAccess) return;
    fetchTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAccess]);

  const handleSelectTemplate = (template) => {
    if (!template) return;
    const templateId = getTemplateId(template);
    setSelectedTemplateId(templateId);
    setSelectedGroup(template.group || selectedGroup);
    setPickerGroup(template.group || pickerGroup);
    const nextConfig = template?.config || "";
    setConfigSnapshot(nextConfig);
    latestConfigRef.current = nextConfig;
    loadPromptDraft(templateId);
    setTemplatePickerOpen(false);
  };

  const handleConfigUpdate = (nextConfig) => {
    latestConfigRef.current = nextConfig || "";
  };

  const handlePromptDraftChange = (draft) => {
    promptDraftRef.current = draft || { smart: "", pre: "" };
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate) return;
    setSaving(true);
    try {
      const templateId = getTemplateId(selectedTemplate);
      const draft = promptDraftRef.current || {};
      const result = await api.callApi("tasks-center-system-templates-config-update", {
        body: {
          template_id: templateId,
          label_config: latestConfigRef.current || "",
          smart_generate_prompt_template: draft.smart ?? "",
          pre_annotate_prompt_template: draft.pre ?? "",
        },
        suppressError: true,
      });
      const data = result?.response || result || {};
      if (result?.error || data?.error) {
        throw new Error(data?.error || result?.error || "保存失败");
      }
      toast?.show({ message: data?.message || "系统模板已保存", type: ToastType.success });
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to save system template:", error);
      toast?.show({ message: error?.message || "系统模板保存失败", type: ToastType.error });
    } finally {
      setSaving(false);
    }
  };

  const handleExportTemplates = async () => {
    try {
      const base = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${base}/api/tasks-center/system-templates/export/`, {
        method: "GET",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || `导出失败 (${response.status})`);
      }
      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const disposition = response.headers.get("content-disposition") || "";
      const matched = disposition.match(/filename="(.+)"/);
      const filename = matched?.[1] || "system-annotation-templates.zip";
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(downloadUrl);
      toast?.show({ message: "系统模板导出成功（含标注界面、提示词与预览图）", type: ToastType.success });
    } catch (error) {
      console.error("Failed to export templates:", error);
      toast?.show({ message: error?.message || "系统模板导出失败", type: ToastType.error });
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportTemplates = async (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append("file", file);
      const base = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${base}/api/tasks-center/system-templates/import/`, {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `导入失败 (${response.status})`);
      }
      toast?.show({
        message:
          data?.message ||
          `系统模板导入成功（${data?.imported_files || 0} 个模板文件，${data?.static_files_copied || 0} 个静态资源）`,
        type: ToastType.success,
      });
      setPreviewVersion(Date.now());
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to import templates:", error);
      toast?.show({ message: error?.message || "系统模板导入失败", type: ToastType.error });
    } finally {
      event.target.value = "";
    }
  };

  const handlePreviewReplaceClick = () => {
    previewFileInputRef.current?.click();
  };

  const openCloneModal = (template) => {
    const target = template || selectedTemplate;
    if (!target) return;
    setCloneSourceTemplate(target);
    setCloneName(`${getTemplateDisplayName(target)} 副本`);
    setCloneModalOpen(true);
  };

  const handleCloneTemplate = async () => {
    const target = cloneSourceTemplate || selectedTemplate;
    if (!target) return;
    const trimmedName = String(cloneName || "").trim();
    if (!trimmedName) {
      toast?.show({ message: "请输入新模板名称", type: ToastType.error });
      return;
    }

    setCloning(true);
    try {
      const result = await api.callApi("tasks-center-system-templates-clone", {
        body: {
          source_template_id: getTemplateId(target),
          new_name: trimmedName,
        },
        suppressError: true,
      });
      const data = result?.response || result || {};
      if (result?.error || data?.error) {
        throw new Error(data?.error || result?.error || "克隆失败");
      }
      toast?.show({ message: data?.message || "系统模板克隆成功", type: ToastType.success });
      setCloneModalOpen(false);
      setCloneSourceTemplate(null);
      setCloneName("");
      setTemplatePickerOpen(false);
      const newTemplateId = data?.template_key || data?.template_id || "";
      await fetchTemplates({ preferTemplateId: newTemplateId });
    } catch (error) {
      console.error("Failed to clone system template:", error);
      toast?.show({ message: error?.message || "系统模板克隆失败", type: ToastType.error });
    } finally {
      setCloning(false);
    }
  };

  const handleDeleteTemplate = async (template) => {
    const target = template || selectedTemplate;
    if (!target) return;

    const templateId = getTemplateId(target);
    setDeleting(true);
    try {
      const result = await api.callApi("tasks-center-system-templates-delete", {
        params: { template_id: templateId },
        suppressError: true,
      });
      const data = result?.response || result || {};
      if (result?.error || data?.error) {
        throw new Error(data?.error || result?.error || "删除失败");
      }
      toast?.show({ message: data?.message || "系统模板已删除", type: ToastType.success });
      setSelectedTemplateId("");
      setConfigSnapshot("");
      latestConfigRef.current = "";
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to delete system template:", error);
      toast?.show({ message: error?.message || "系统模板删除失败", type: ToastType.error });
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteTemplate = (template) => {
    const target = template || selectedTemplate;
    if (!target) return;
    const displayName = getTemplateDisplayName(target);
    confirm({
      title: "删除系统模板",
      body: `确定删除「${displayName}」吗？将移除模板目录、配置与预览图，删除后新建标注任务将不再显示该模板。`,
      okText: "删除",
      cancelText: "取消",
      buttonLook: "destructive",
      onOk: () => handleDeleteTemplate(target),
    });
  };

  const handlePreviewUpload = async (event) => {
    const file = event?.target?.files?.[0];
    if (!file || !selectedTemplate) return;

    setUploadingPreview(true);
    try {
      const formData = new FormData();
      formData.append("template_id", getTemplateId(selectedTemplate));
      formData.append("file", file);
      const base = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${base}/api/tasks-center/system-templates/preview/`, {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `预览图替换失败 (${response.status})`);
      }
      toast?.show({ message: data?.message || "预览图已替换", type: ToastType.success });
      if (data?.image || data?.preview_image_url) {
        const templateId = getTemplateId(selectedTemplate);
        setTemplates((prev) =>
          prev.map((item) =>
            getTemplateId(item) === templateId
              ? {
                  ...item,
                  ...(data.image ? { image: data.image } : {}),
                  ...(data.preview_image_url ? { preview_image_url: data.preview_image_url } : {}),
                }
              : item,
          ),
        );
      }
      setPreviewVersion(Date.now());
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to replace template preview:", error);
      toast?.show({ message: error?.message || "预览图替换失败", type: ToastType.error });
    } finally {
      setUploadingPreview(false);
      event.target.value = "";
    }
  };

  if (!canAccess) {
    return (
      <div className={rootClass.toClassName()}>
        <Typography variant="body1">仅管理员、项目管理员和超级管理员可访问标注模板管理</Typography>
      </div>
    );
  }

  const virtualProject = {
    id: "temp-system-template-config",
    title: "系统模板配置",
  };

  const templatesData = {
    templates,
    groups,
    groups_labels: groups.map((group) => groupLabelMap[group] || group),
  };

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("layout").toClassName()}>
        <div className={rootClass.elem("right-panel").toClassName()}>
          <div className={rootClass.elem("page-header").toClassName()}>
            <div className={rootClass.elem("page-header-left").toClassName()}>
              <Typography variant="h5" className={rootClass.elem("template-title").toClassName()}>
                {selectedTemplate ? getTemplateDisplayName(selectedTemplate) : "未选择模板"}
              </Typography>
              <Button
                look="outlined"
                size="small"
                onClick={() => setTemplatePickerOpen(true)}
                disabled={loading}
              >
                切换模板
              </Button>
            </div>
            <div className={rootClass.elem("page-header-actions").toClassName()}>
              <Button look="outlined" size="small" onClick={handleImportClick}>
                导入系统模板
              </Button>
              <Button look="outlined" size="small" onClick={handleExportTemplates}>
                导出系统模板
              </Button>
              <Button
                look="outlined"
                size="small"
                onClick={() => openCloneModal(selectedTemplate)}
                disabled={!selectedTemplate || loading || cloning}
              >
                克隆模板
              </Button>
              <Button
                look="outlined"
                size="small"
                variant="negative"
                onClick={() => confirmDeleteTemplate(selectedTemplate)}
                disabled={!selectedTemplate || loading || deleting}
                waiting={deleting}
              >
                删除模板
              </Button>
              <Button
                variant="primary"
                size="small"
                onClick={handleSaveTemplate}
                waiting={saving}
                disabled={!selectedTemplate}
              >
                {saving ? "保存中..." : "保存系统模板"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                style={{ display: "none" }}
                onChange={handleImportTemplates}
              />
              <input
                ref={previewFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: "none" }}
                onChange={handlePreviewUpload}
              />
            </div>
          </div>

          <div className={rootClass.elem("panel-tabs").toClassName()}>
            <button
              type="button"
              className={rootClass.elem("panel-tab").mod({ active: activePanel === "config" }).toClassName()}
              onClick={() => setActivePanel("config")}
            >
              标注界面
            </button>
            <button
              type="button"
              className={rootClass.elem("panel-tab").mod({ active: activePanel === "prompts" }).toClassName()}
              onClick={() => setActivePanel("prompts")}
              disabled={!selectedTemplate}
            >
              提示词配置
            </button>
          </div>

          <div
            className={rootClass
              .elem("editor")
              .mod({ prompts: activePanel === "prompts" })
              .toClassName()}
          >
            {activePanel === "config" ? loading ? (
              <div className={rootClass.elem("loading").toClassName()}>加载中...</div>
            ) : (
              <ConfigPage
                key={selectedTemplateId || "system-template-empty"}
                config={configSnapshot}
                defaultMode="view"
                project={virtualProject}
                onUpdate={handleConfigUpdate}
                onSelectTemplate={handleSelectTemplate}
                onSaveClick={undefined}
                disableSaveButton={true}
                show={true}
                hasChanges={false}
                api={api}
                hideDataSeriesButton={true}
                hideBrowseTemplatesButton={true}
                stableCodeEditor={true}
                useNativeCodeEditor={true}
                sampleImage={previewImageUrl}
                templatesData={templatesData}
                hideCodeMode={hideCodeMode}
                previewFooter={
                  activePanel === "config" ? (
                    <Button
                      look="outlined"
                      size="small"
                      onClick={handlePreviewReplaceClick}
                      disabled={!selectedTemplate || loading || uploadingPreview}
                      waiting={uploadingPreview}
                    >
                      替换预览图
                    </Button>
                  ) : null
                }
              />
            ) : (
              <TemplatePromptEditorPanel
                key={`prompts-${selectedTemplateId || "empty"}`}
                api={api}
                templateId={selectedTemplateId}
                templateDisplayName={selectedTemplate ? getTemplateDisplayName(selectedTemplate) : ""}
                embedded
                hideSaveButton
                onDraftChange={handlePromptDraftChange}
              />
            )}
          </div>
        </div>
      </div>

      {templatePickerOpen && (
        <div className={rootClass.elem("modal-mask").toClassName()} onClick={() => setTemplatePickerOpen(false)}>
          <div className={rootClass.elem("modal").mod({ wide: true }).toClassName()} onClick={(e) => e.stopPropagation()}>
            <div className={rootClass.elem("modal-header").toClassName()}>
              <Typography variant="h4">切换标注模板</Typography>
              <button type="button" className={rootClass.elem("modal-close").toClassName()} onClick={() => setTemplatePickerOpen(false)}>
                ×
              </button>
            </div>
            <div className={rootClass.elem("modal-body").mod({ list: true }).toClassName()}>
              <TemplatesList
                case="list"
                selectedGroup={pickerGroup || selectedGroup}
                selectedRecipe={selectedTemplate}
                onSelectGroup={setPickerGroup}
                onSelectRecipe={handleSelectTemplate}
                onDeleteRecipe={confirmDeleteTemplate}
                onCloneRecipe={openCloneModal}
                templates={templates}
                groups={groups}
                groupsLabels={groups.map((group) => groupLabelMap[group] || group)}
              />
            </div>
          </div>
        </div>
      )}

      {cloneModalOpen && (
        <div className={rootClass.elem("modal-mask").toClassName()} onClick={() => !cloning && setCloneModalOpen(false)}>
          <div className={rootClass.elem("modal").toClassName()} onClick={(e) => e.stopPropagation()}>
            <div className={rootClass.elem("modal-header").toClassName()}>
              <Typography variant="h4">克隆模板</Typography>
              <button
                type="button"
                className={rootClass.elem("modal-close").toClassName()}
                onClick={() => !cloning && setCloneModalOpen(false)}
                disabled={cloning}
              >
                ×
              </button>
            </div>
            <div className={rootClass.elem("modal-body").toClassName()}>
              <Typography variant="body2" className={rootClass.elem("clone-hint").toClassName()}>
                将复制当前模板的标注界面、提示词与预览图；克隆后可在新模板中继续修改。
              </Typography>
              <label className={rootClass.elem("clone-label").toClassName()} htmlFor="clone-template-name">
                新模板名称
              </label>
              <input
                id="clone-template-name"
                className={rootClass.elem("clone-input").toClassName()}
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                disabled={cloning}
                autoFocus
              />
            </div>
            <div className={rootClass.elem("modal-footer").toClassName()}>
              <Button look="outlined" size="small" onClick={() => setCloneModalOpen(false)} disabled={cloning}>
                取消
              </Button>
              <Button variant="primary" size="small" onClick={handleCloneTemplate} waiting={cloning} disabled={cloning}>
                {cloning ? "克隆中..." : "确认克隆"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

AnnotationTemplateManagementPage.path = "/annotation-templates";
AnnotationTemplateManagementPage.exact = true;
AnnotationTemplateManagementPage.title = "标注模板管理";
