import React, { useCallback, useEffect, useState } from "react";
import { Button, ToastType, Typography, useToast } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "./TemplatePromptEditor.scss";

const rootClass = cn("template-prompt-editor");

const SMART_PLACEHOLDERS = [
  "template_category",
  "template_name",
  "template_description",
  "label_config",
  "labels",
  "media_type",
  "interface_schema",
  "sample_items",
];

const PRE_PLACEHOLDERS = [
  "role_definition",
  "task_goal",
  "template_name",
  "template_description",
  "label_config",
  "label_descriptions",
  "format_instructions",
];

const PlaceholderTags = ({ names }) => (
  <ul className={rootClass.elem("placeholders").toClassName()}>
    {names.map((name) => (
      <li key={name}>
        <code className={rootClass.elem("placeholder-tag").toClassName()}>{`{${name}}`}</code>
      </li>
    ))}
  </ul>
);

const PromptSection = ({
  title,
  placeholders,
  customized,
  value,
  onChange,
  onReset,
}) => (
  <section className={rootClass.elem("section").toClassName()}>
    <div className={rootClass.elem("section-head").toClassName()}>
      <div className={rootClass.elem("section-meta").toClassName()}>
        <div className={rootClass.elem("section-title-row").toClassName()}>
          <Typography variant="h5" className={rootClass.elem("section-title").toClassName()}>
            {title}
          </Typography>
          <span
            className={rootClass
              .elem("badge")
              .mod({ custom: customized, default: !customized })
              .toClassName()}
          >
            {customized ? "已自定义" : "系统默认"}
          </span>
        </div>
        <Typography variant="body2" className={rootClass.elem("hint-label").toClassName()}>
          可用占位变量
        </Typography>
        <PlaceholderTags names={placeholders} />
      </div>
      <Button look="outlined" size="small" onClick={onReset}>
        恢复默认
      </Button>
    </div>
    <textarea
      className={rootClass.elem("textarea").toClassName()}
      value={value}
      onChange={onChange}
      spellCheck={false}
    />
  </section>
);

export const TemplatePromptEditorPanel = ({
  api,
  templateId,
  templateDisplayName = "",
  compact = false,
  embedded = false,
  hideSaveButton = false,
  onDraftChange,
  onSaved,
}) => {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [smartPrompt, setSmartPrompt] = useState("");
  const [prePrompt, setPrePrompt] = useState("");
  const [defaults, setDefaults] = useState({ smart: "", pre: "" });
  const [customized, setCustomized] = useState({ smart: false, pre: false });

  const loadPrompts = useCallback(async () => {
    if (!templateId || !api) return;
    setLoading(true);
    try {
      const response = await api.callApi("tasks-center-system-templates-prompts", {
        params: { template_id: templateId },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (response?.error || data?.error) {
        throw new Error(data?.error || response?.error || "加载失败");
      }
      setSmartPrompt(data.smart_generate_prompt_template || data.default_smart_generate_prompt_template || "");
      setPrePrompt(data.pre_annotate_prompt_template || data.default_pre_annotate_prompt_template || "");
      setDefaults({
        smart: data.default_smart_generate_prompt_template || "",
        pre: data.default_pre_annotate_prompt_template || "",
      });
      setCustomized({
        smart: !!data.smart_generate_customized,
        pre: !!data.pre_annotate_customized,
      });
    } catch (error) {
      console.error("Failed to load template prompts:", error);
      toast?.show({ message: error?.message || "加载提示词模板失败", type: ToastType.error });
    } finally {
      setLoading(false);
    }
  }, [api, templateId, toast]);

  useEffect(() => {
    loadPrompts();
  }, [loadPrompts]);

  const handleSave = async () => {
    if (!templateId) return;
    setSaving(true);
    try {
      const response = await api.callApi("tasks-center-system-templates-prompts-update", {
        body: {
          template_id: templateId,
          smart_generate_prompt_template: smartPrompt,
          pre_annotate_prompt_template: prePrompt,
        },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (response?.error || data?.error) {
        throw new Error(data?.error || response?.error || "保存失败");
      }
      toast?.show({ message: data?.message || "提示词模板保存成功", type: ToastType.success });
      setCustomized({
        smart: !!data.smart_generate_customized,
        pre: !!data.pre_annotate_customized,
      });
      onSaved?.(data);
    } catch (error) {
      console.error("Failed to save template prompts:", error);
      toast?.show({ message: error?.message || "保存提示词模板失败", type: ToastType.error });
    } finally {
      setSaving(false);
    }
  };

  const handleResetSmart = () => {
    const next = defaults.smart || "";
    setSmartPrompt(next);
    onDraftChange?.({ smart: next, pre: prePrompt });
  };
  const handleResetPre = () => {
    const next = defaults.pre || "";
    setPrePrompt(next);
    onDraftChange?.({ smart: smartPrompt, pre: next });
  };

  useEffect(() => {
    if (!loading && templateId) {
      onDraftChange?.({ smart: smartPrompt, pre: prePrompt });
    }
  }, [loading, templateId, smartPrompt, prePrompt, onDraftChange]);

  if (!templateId) {
    return (
      <div className={rootClass.elem("empty").toClassName()}>
        <Typography variant="body1">请先选择标注模板</Typography>
      </div>
    );
  }

  return (
    <div className={rootClass.mod({ compact, embedded }).toClassName()}>
      {!compact && !embedded && (
        <div className={rootClass.elem("header").toClassName()}>
          <Typography variant="h4">
            提示词配置{templateDisplayName ? `：${templateDisplayName}` : ""}
          </Typography>
          {!hideSaveButton && (
            <Button variant="primary" onClick={handleSave} waiting={saving} disabled={loading}>
              {saving ? "保存中..." : "保存提示词"}
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className={rootClass.elem("loading").toClassName()}>加载中...</div>
      ) : (
        <div className={rootClass.elem("sections").toClassName()}>
          <PromptSection
            title="代码智能生成提示词"
            placeholders={SMART_PLACEHOLDERS}
            customized={customized.smart}
            value={smartPrompt}
            onChange={(e) => {
              setSmartPrompt(e.target.value);
              onDraftChange?.({ smart: e.target.value, pre: prePrompt });
            }}
            onReset={handleResetSmart}
          />
          <PromptSection
            title="预标注系统提示词模板"
            placeholders={PRE_PLACEHOLDERS}
            customized={customized.pre}
            value={prePrompt}
            onChange={(e) => {
              setPrePrompt(e.target.value);
              onDraftChange?.({ smart: smartPrompt, pre: e.target.value });
            }}
            onReset={handleResetPre}
          />
        </div>
      )}

      {compact && (
        <div className={rootClass.elem("footer").toClassName()}>
          <Button variant="primary" onClick={handleSave} waiting={saving} disabled={loading}>
            保存
          </Button>
        </div>
      )}
    </div>
  );
};

export const TemplatePromptEditorModal = ({ open, onClose, api, templateId, templateDisplayName }) => {
  if (!open) return null;

  return (
    <div className={rootClass.elem("modal-overlay").toClassName()} onClick={onClose}>
      <div
        className={rootClass.elem("modal").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={rootClass.elem("modal-head").toClassName()}>
          <Typography variant="h4">提示词配置</Typography>
          <button type="button" className={rootClass.elem("modal-close").toClassName()} onClick={onClose}>
            ×
          </button>
        </div>
        <TemplatePromptEditorPanel
          api={api}
          templateId={templateId}
          templateDisplayName={templateDisplayName}
          compact
        />
      </div>
    </div>
  );
};
