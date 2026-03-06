import React from "react";
import { Button } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "../../pages/TasksCenter/TaskConfigWizard.scss";

const wizardClass = cn("task-config-wizard");

export const TemplateSelectModal = ({
  open,
  onClose,
  templates,
  category,
  selectedTemplateId,
  onSelect,
  templateGroupToChinese = {},
  templateTitleToChinese = {},
  getFilteredTemplates,
}) => {
  if (!open) return null;

  const normalizeTemplateKey = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  const normalizedTitleMap = Object.entries(templateTitleToChinese).reduce((acc, [key, value]) => {
    const normalizedKey = normalizeTemplateKey(key);
    if (normalizedKey) {
      acc[normalizedKey] = value;
    }
    return acc;
  }, {});

  const filteredTemplates =
    typeof getFilteredTemplates === "function"
      ? getFilteredTemplates(category)
      : (templates || []).filter((template) => !category || template.group === category);
  const categoryLabel = templateGroupToChinese[category] || category;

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
      const normalizedMatch = normalizedTitleMap[normalizeTemplateKey(key)];
      if (normalizedMatch) return normalizedMatch;
    }

    return template?.title || template?.name || "";
  };

  return (
    <div className={wizardClass.elem("modal-overlay").toClassName()} onClick={onClose}>
      <div className={wizardClass.elem("template-modal").toClassName()} onClick={(e) => e.stopPropagation()}>
        <div className={wizardClass.elem("modal-header").toClassName()}>
          <div className={wizardClass.elem("modal-title").toClassName()}>选择模板 - {categoryLabel}</div>
          <Button onClick={onClose} look="ghost" size="small">
            ×
          </Button>
        </div>

        <div className={wizardClass.elem("modal-content").toClassName()}>
          {category === "Custom Template" ? (
            <div className={wizardClass.elem("template-empty").toClassName()}>自定义模板需要手动配置标注模板</div>
          ) : filteredTemplates.length === 0 ? (
            <div className={wizardClass.elem("template-empty").toClassName()}>当前分类暂无可用模板</div>
          ) : (
            <div className={wizardClass.elem("template-cards").toClassName()}>
              {filteredTemplates.map((template) => {
                const isSelected = selectedTemplateId === template.title || selectedTemplateId === template.name;
                const chineseName = getTemplateChineseName(template);
                const templateKey = template.title || template.name;

                return (
                  <div
                    key={templateKey}
                    data-template-key={templateKey}
                    className={wizardClass.elem("template-card").mod({ selected: isSelected }).toClassName()}
                    onClick={() => onSelect(template)}
                  >
                    <div className={wizardClass.elem("template-card-content").toClassName()}>
                      <div className={wizardClass.elem("template-card-image").toClassName()}>
                        {template.image ? (
                          <img
                            src={template.image}
                            alt={chineseName}
                            onError={(e) => {
                              e.target.style.display = "none";
                            }}
                          />
                        ) : null}
                      </div>
                      <div className={wizardClass.elem("template-card-name").toClassName()}>{chineseName}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={wizardClass.elem("modal-footer").toClassName()}>
          <Button onClick={onClose} look="outlined">
            取消
          </Button>
        </div>
      </div>
    </div>
  );
};
