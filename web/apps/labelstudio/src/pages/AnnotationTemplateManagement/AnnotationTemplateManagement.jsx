import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Select, ToastType, Typography, useToast } from "@humansignal/ui";
import { ConfigPage } from "../CreateProject/Config/Config";
import { ApiContext } from "../../providers/ApiProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { TemplateSelectModal } from "../../components/TemplateSelectModal/TemplateSelectModal";
import "./AnnotationTemplateManagement.scss";

const rootClass = cn("annotation-template-management");

const isAdminRole = (user) => {
  const roleCode = String(
    user?.role_code ??
      user?.role?.code ??
      user?.role ??
      user?.active_organization_role ??
      "",
  )
    .trim()
    .toLowerCase();
  return roleCode === "admin" || roleCode === "super_admin";
};

const getTemplateId = (template) => template?.title || template?.name || "";

export const AnnotationTemplateManagementPage = () => {
  const api = React.useContext(ApiContext);
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);
  const latestConfigRef = useRef("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupLabelMap, setGroupLabelMap] = useState({});
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [configSnapshot, setConfigSnapshot] = useState("");
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const canAccess = isAdminRole(user);
  const selectedTemplate = useMemo(
    () => templates.find((item) => getTemplateId(item) === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const groupOptions = useMemo(
    () =>
      groups.map((group) => ({
        value: group,
        label: groupLabelMap[group] || group,
      })),
    [groups, groupLabelMap],
  );

  const templateGroupToChinese = useMemo(() => ({ ...groupLabelMap }), [groupLabelMap]);
  const templateTitleToChinese = useMemo(
    () => ({
      // Generative AI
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
      // Time Series Analysis
      "Time Series Forecasting": "时间序列预测",
      "Signal Quality": "信号质量",
      "Activity Recognition": "活动识别",
      "Change Point Detection": "变化点检测",
      "Outliers & Anomaly Detection": "异常值与异常检测",
      // Ranking & Scoring
      "Pairwise classification": "成对分类",
      "ASR Hypotheses Selection": "ASR假设选择",
      "Text-to-Image Generation": "文本生成图像",
      "Pairwise regression": "成对回归",
      "Document Retrieval": "文档检索",
      "Content-based Image Retrieval": "基于内容的图像检索",
      "Search Page Ranking": "搜索页面排名",
      // Structured Data Parsing
      "HTML Entity Recognition": "HTML实体识别",
      "Tabular Data": "表格数据",
      "PDF Classification": "PDF分类",
      "Freeform Metadata": "自由元数据",
      // Community Contributions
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
        if (normalizedKey) {
          acc[normalizedKey] = value;
        }
        return acc;
      }, {}),
    [templateTitleToChinese],
  );

  const getTemplateDisplayName = (template) => {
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

    return getTemplateId(template);
  };
  const getFilteredTemplates = (category) =>
    (templates || []).filter((template) => !category || template.group === category);

  const fetchTemplates = async () => {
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
        selectedTemplateId && templatesInGroup.some((item) => getTemplateId(item) === selectedTemplateId)
          ? selectedTemplateId
          : getTemplateId(fallbackTemplate);

      setSelectedTemplateId(finalTemplateId);
      const finalTemplate = templatesInGroup.find((item) => getTemplateId(item) === finalTemplateId) || fallbackTemplate;
      const nextConfig = finalTemplate?.config || "";
      setConfigSnapshot(nextConfig);
      latestConfigRef.current = nextConfig;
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

  const handleGroupChange = (group) => {
    setSelectedGroup(group);
    setTemplateModalOpen(true);
  };

  const handleSelectTemplate = (template) => {
    const templateId = getTemplateId(template);
    setSelectedTemplateId(templateId);
    setSelectedGroup(template.group || selectedGroup);
    const nextConfig = template?.config || "";
    setConfigSnapshot(nextConfig);
    latestConfigRef.current = nextConfig;
    setTemplateModalOpen(false);
  };

  const handleConfigUpdate = (nextConfig) => {
    latestConfigRef.current = nextConfig || "";
  };

  const handleSaveTemplateConfig = async () => {
    if (!selectedTemplate) return;
    setSaving(true);
    try {
      const templateId = getTemplateId(selectedTemplate);
      const result = await api.callApi("tasks-center-system-templates-config-update", {
        body: {
          template_id: templateId,
          label_config: latestConfigRef.current || "",
        },
        suppressError: true,
      });
      const data = result?.response || result || {};
      if (result?.error || data?.error) {
        throw new Error(data?.error || result?.error || "保存失败");
      }
      toast?.show({ message: data?.message || "系统模板保存成功", type: ToastType.success });
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to save system template config:", error);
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
      toast?.show({ message: "系统模板导出成功", type: ToastType.success });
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
        message: data?.message || `系统模板导入成功（${data?.imported_files || 0} 个文件）`,
        type: ToastType.success,
      });
      await fetchTemplates();
    } catch (error) {
      console.error("Failed to import templates:", error);
      toast?.show({ message: error?.message || "系统模板导入失败", type: ToastType.error });
    } finally {
      event.target.value = "";
    }
  };

  if (!canAccess) {
    return (
      <div className={rootClass.toClassName()}>
        <Typography variant="body1">仅管理员和超级管理员可访问标注模板管理</Typography>
      </div>
    );
  }

  const virtualProject = {
    id: "temp-system-template-config",
    title: "系统模板配置",
  };

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("layout").toClassName()}>
        <div className={rootClass.elem("right-panel").toClassName()}>
          <div className={rootClass.elem("toolbar").toClassName()}>
            <Button look="outlined" onClick={handleImportClick}>
              导入系统模板
            </Button>
            <Button look="outlined" onClick={handleExportTemplates}>
              导出系统模板
            </Button>
            <div className={rootClass.elem("toolbar-divider").toClassName()} />
            <Select
              value={selectedGroup}
              onChange={handleGroupChange}
              options={groupOptions}
              placeholder="请选择模板分类"
              className={rootClass.elem("category-select").toClassName()}
            />
            <Button look="outlined" onClick={() => setTemplateModalOpen(true)} disabled={!selectedGroup || loading}>
              {selectedTemplate ? getTemplateDisplayName(selectedTemplate) : "请选择模板"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip"
              style={{ display: "none" }}
              onChange={handleImportTemplates}
            />
          </div>

          <div className={rootClass.elem("right-header").toClassName()}>
            <Typography variant="h4">
              配置系统模板{selectedTemplate ? `：${getTemplateDisplayName(selectedTemplate)}` : ""}
            </Typography>
            <Button
              variant="primary"
              onClick={handleSaveTemplateConfig}
              waiting={saving}
              disabled={!selectedTemplate}
            >
              {saving ? "保存中..." : "保存系统模板"}
            </Button>
          </div>

          {selectedTemplate ? (
            <div className={rootClass.elem("editor").toClassName()}>
              <ConfigPage
                key={selectedTemplateId || "system-template-empty"}
                config={configSnapshot}
                project={virtualProject}
                onUpdate={handleConfigUpdate}
                onSaveClick={undefined}
                disableSaveButton={true}
                show={true}
                hasChanges={false}
                api={api}
                hideDataSeriesButton={true}
                hideBrowseTemplatesButton={true}
                stableCodeEditor={true}
                sampleImage={selectedTemplate?.image || "/static/samples/sample.jpg"}
              />
            </div>
          ) : (
            <div className={rootClass.elem("empty").toClassName()}>
              {loading ? "模板加载中..." : "请先选择分类并选择模板"}
            </div>
          )}
        </div>
      </div>

      <TemplateSelectModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        templates={templates}
        category={selectedGroup}
        selectedTemplateId={selectedTemplateId}
        onSelect={handleSelectTemplate}
        templateGroupToChinese={templateGroupToChinese}
        templateTitleToChinese={templateTitleToChinese}
        getFilteredTemplates={getFilteredTemplates}
      />
    </div>
  );
};

AnnotationTemplateManagementPage.path = "/annotation-templates";
AnnotationTemplateManagementPage.exact = true;
AnnotationTemplateManagementPage.title = "标注模板管理";
