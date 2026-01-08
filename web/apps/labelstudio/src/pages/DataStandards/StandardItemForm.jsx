import React, { useState, useEffect } from "react";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input, TextArea } from "../../components/Form";
import "./StandardItemForm.scss";

const rootClass = cn("standard-item-form");

export const StandardItemForm = ({ item, seriesId, onClose, onSave }) => {
  const isEditMode = !!item;
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (item) {
      setFormData({
        name: item.name || "",
        code: item.code || "",
        description: item.description || "",
      });
    }
  }, [item]);

  // 验证表单
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "标准名称不能为空";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 处理保存
  const handleSave = () => {
    if (!validateForm()) {
      return;
    }
    onSave({
      ...formData,
      seriesId,
    });
  };

  // 处理字段变化
  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">
            {isEditMode ? "修改标准条目" : "新增标准条目"}
          </Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>
              标准名称<span className={rootClass.elem("required")}>*</span>
            </label>
            <Input
              value={formData.name}
              onChange={(e) => handleFieldChange("name", e.target.value)}
              placeholder="请输入标准名称"
              className={errors.name ? rootClass.elem("form-input-error") : ""}
            />
            {errors.name && (
              <div className={rootClass.elem("error-message")}>{errors.name}</div>
            )}
          </div>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>标准编码</label>
            <Input
              value={formData.code}
              onChange={(e) => handleFieldChange("code", e.target.value)}
              placeholder="请输入标准编码"
            />
          </div>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>标准描述</label>
            <TextArea
              value={formData.description}
              onChange={(e) => handleFieldChange("description", e.target.value)}
              placeholder="请输入标准描述（多行文本）"
              rows={3}
            />
          </div>
        </div>

        <div className={rootClass.elem("footer")}>
          <Button variant="primary" onClick={handleSave}>
            保存
          </Button>
        </div>
      </div>
    </div>
  );
};

