import React, { useState, useEffect } from "react";
import { Button, Typography, Select } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input, TextArea } from "../../components/Form";
import "./StandardSeriesForm.scss";

const rootClass = cn("standard-series-form");

const DATA_TYPES = [
  { value: "string", label: "字符串" },
  { value: "integer", label: "整数" },
  { value: "float", label: "浮点数" },
  { value: "date", label: "日期" },
  { value: "boolean", label: "布尔" },
  { value: "enum", label: "枚举" },
  { value: "json", label: "JSON" },
];

export const StandardSeriesForm = ({ series, onClose, onSave }) => {
  const isEditMode = !!series;
  const [formData, setFormData] = useState({
    englishName: "",
    chineseName: "",
    seriesType: "standard",
    dataType: "string",
    length: "255",
    precision: "2",
    allowNull: false,
    description: "",
    enumValues: "",
  });
  const [errors, setErrors] = useState({});
  const [showEnumInput, setShowEnumInput] = useState(false);

  useEffect(() => {
    if (series) {
      setFormData({
        englishName: series.englishName || series.english_name || "",
        chineseName: series.chineseName || series.chinese_name || "",
        seriesType: series.seriesType || series.series_type || "standard",
        dataType: series.dataType || series.data_type || "string",
        length: series.length ? String(series.length) : "255",
        precision: series.precision ? String(series.precision) : "2",
        allowNull: series.allowNull !== undefined ? series.allowNull : (series.allow_null !== undefined ? series.allow_null : false),
        description: series.description || "",
        enumValues: series.enumValues || series.enum_values || "",
      });
      setShowEnumInput((series.dataType || series.data_type) === "enum");
    }
  }, [series]);

  useEffect(() => {
    setShowEnumInput(formData.dataType === "enum");
  }, [formData.dataType]);

  // 验证表单
  const validateForm = () => {
    const newErrors = {};
    if (!formData.englishName.trim()) {
      newErrors.englishName = "英文名称不能为空";
    }
    if (!formData.chineseName.trim()) {
      newErrors.chineseName = "中文名称不能为空";
    }
    if (!formData.seriesType) {
      newErrors.seriesType = "请选择系列类型";
    }
    if (!formData.dataType) {
      newErrors.dataType = "请选择数据类型";
    }
    if (formData.dataType === "enum" && !formData.enumValues.trim()) {
      newErrors.enumValues = "枚举值不能为空";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 处理保存
  const handleSave = () => {
    if (!validateForm()) {
      return;
    }
    onSave(formData);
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
            {isEditMode ? "修改标准系列" : "新增标准系列"}
          </Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          <div className={rootClass.elem("form-row")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                英文名称<span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                value={formData.englishName}
                onChange={(e) => handleFieldChange("englishName", e.target.value)}
                placeholder="请输入英文名称"
                className={errors.englishName ? rootClass.elem("form-input-error") : ""}
              />
              {errors.englishName && (
                <div className={rootClass.elem("error-message")}>{errors.englishName}</div>
              )}
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                中文名称<span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                value={formData.chineseName}
                onChange={(e) => handleFieldChange("chineseName", e.target.value)}
                placeholder="请输入中文名称"
                className={errors.chineseName ? rootClass.elem("form-input-error") : ""}
              />
              {errors.chineseName && (
                <div className={rootClass.elem("error-message")}>{errors.chineseName}</div>
              )}
            </div>
          </div>

          <div className={rootClass.elem("form-row")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                系列类型<span className={rootClass.elem("required")}>*</span>
              </label>
              <Select
                value={formData.seriesType}
                onChange={(value) => handleFieldChange("seriesType", value)}
                options={[{ value: "standard", label: "标准类型" }]}
              />
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                数据类型<span className={rootClass.elem("required")}>*</span>
              </label>
              <Select
                value={formData.dataType}
                onChange={(value) => handleFieldChange("dataType", value)}
                options={DATA_TYPES}
              />
            </div>
          </div>

          <div className={rootClass.elem("form-row")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>长度</label>
              <Input
                type="number"
                value={formData.length}
                onChange={(e) => handleFieldChange("length", e.target.value)}
                placeholder="请输入长度"
              />
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>精度（小数位数）</label>
              <Input
                type="number"
                value={formData.precision}
                onChange={(e) => handleFieldChange("precision", e.target.value)}
                placeholder="请输入精度"
              />
            </div>
          </div>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>
              允许为空<span className={rootClass.elem("required")}>*</span>
            </label>
            <Select
              value={formData.allowNull ? "true" : "false"}
              onChange={(value) => handleFieldChange("allowNull", value === "true")}
              options={[
                { value: "false", label: "不允许" },
                { value: "true", label: "允许" },
              ]}
            />
          </div>

          {showEnumInput && (
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                枚举值<span className={rootClass.elem("required")}>*</span>
              </label>
              <TextArea
                value={formData.enumValues}
                onChange={(e) => handleFieldChange("enumValues", e.target.value)}
                placeholder="请输入枚举值，每行一个值，如：&#10;A&#10;B&#10;C"
                rows={6}
                className={errors.enumValues ? rootClass.elem("form-input-error") : ""}
              />
              {errors.enumValues && (
                <div className={rootClass.elem("error-message")}>{errors.enumValues}</div>
              )}
            </div>
          )}

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>描述</label>
            <TextArea
              value={formData.description}
              onChange={(e) => handleFieldChange("description", e.target.value)}
              placeholder="请输入描述（多行文本）"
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

