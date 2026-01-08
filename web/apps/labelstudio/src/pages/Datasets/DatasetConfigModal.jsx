import React, { useState, useEffect } from "react";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { DataSourceSelectModal } from "./DataSourceSelectModal";
import { DataStandardSelectModal } from "./DataStandardSelectModal";
import "./DatasetConfigModal.scss";

const rootClass = cn("dataset-config-modal");

export const DatasetConfigModal = ({ dataset, onClose, onSave }) => {
  const api = React.useContext(ApiContext);
  const isEditMode = !!dataset;
  const [formData, setFormData] = useState({
    name: "",
    quality_score: 0,
    data_source_id: null,
    data_source: null,
    data_standard_id: null,
    data_standard: null,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [showDataSourceModal, setShowDataSourceModal] = useState(false);
  const [showDataStandardModal, setShowDataStandardModal] = useState(false);

  useEffect(() => {
    if (dataset) {
      // 处理数据源
      let dataSource = null;
      if (dataset.data_source) {
        if (typeof dataset.data_source === 'object') {
          dataSource = dataset.data_source;
        } else {
          dataSource = { name: dataset.data_source, id: dataset.data_source_id };
        }
      } else if (dataset.data_source_name) {
        dataSource = { name: dataset.data_source_name, id: dataset.data_source_id };
      } else if (dataset.data_source_id) {
        dataSource = { name: `数据源 #${dataset.data_source_id}`, id: dataset.data_source_id };
      }
      
      // 处理数据标准
      let dataStandard = null;
      if (dataset.data_standard) {
        if (typeof dataset.data_standard === 'object') {
          dataStandard = dataset.data_standard;
        } else {
          dataStandard = { name: dataset.data_standard, id: dataset.data_standard_id };
        }
      } else if (dataset.data_standard_name) {
        dataStandard = { name: dataset.data_standard_name, id: dataset.data_standard_id };
      } else if (dataset.data_standard_id) {
        dataStandard = { name: `数据标准 #${dataset.data_standard_id}`, id: dataset.data_standard_id };
      }
      
      setFormData({
        name: dataset.name || "",
        quality_score: dataset.quality_score || 0,
        data_source_id: dataset.data_source_id || null,
        data_source: dataSource,
        data_standard_id: dataset.data_standard_id || null,
        data_standard: dataStandard,
      });
    } else {
      // 新建模式，重置表单
      setFormData({
        name: "",
        quality_score: 0,
        data_source_id: null,
        data_source: null,
        data_standard_id: null,
        data_standard: null,
      });
    }
  }, [dataset]);

  // 验证表单
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "数据集名称不能为空";
    }
    if (formData.quality_score === null || formData.quality_score < 0 || formData.quality_score > 100) {
      newErrors.quality_score = "质量评分必须是0-100之间的整数";
    }
    if (!formData.data_source_id) {
      newErrors.data_source = "请选择数据源";
    }
    if (!formData.data_standard_id) {
      newErrors.data_standard = "请选择数据标准";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 处理保存
  const handleSave = async () => {
    if (!validateForm()) {
      return;
    }

    setSaving(true);
    try {
      const dataToSave = {
        name: formData.name,
        quality_score: parseInt(formData.quality_score),
        data_source_id: formData.data_source_id,
        data_source: formData.data_source, // 保存完整的数据源对象
        data_standard_id: formData.data_standard_id,
        data_standard: formData.data_standard, // 保存完整的数据标准对象
      };
      await onSave(dataToSave);
    } catch (error) {
      console.error("Failed to save dataset:", error);
    } finally {
      setSaving(false);
    }
  };

  // 处理字段变化
  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  // 处理数据源选择
  const handleDataSourceSelect = (dataSource) => {
    if (dataSource) {
      setFormData((prev) => ({
        ...prev,
        data_source_id: dataSource.id,
        data_source: {
          id: dataSource.id,
          name: dataSource.name || dataSource.name_display || "-",
        },
      }));
      setShowDataSourceModal(false);
      if (errors.data_source) {
        setErrors((prev) => ({ ...prev, data_source: null }));
      }
    }
  };

  // 处理数据标准选择
  const handleDataStandardSelect = (dataStandard) => {
    if (dataStandard) {
      setFormData((prev) => ({
        ...prev,
        data_standard_id: dataStandard.id,
        data_standard: {
          id: dataStandard.id,
          name: dataStandard.name || dataStandard.name_display || "-",
        },
      }));
      setShowDataStandardModal(false);
      if (errors.data_standard) {
        setErrors((prev) => ({ ...prev, data_standard: null }));
      }
    }
  };

  return (
    <>
      <div className={rootClass.elem("overlay")}>
        <div className={rootClass.elem("modal")}>
          {/* 头部 */}
          <div className={rootClass.elem("header")}>
            <Typography variant="h3">
              {isEditMode ? "数据集配置" : "数据集创建"}
            </Typography>
            <Button variant="ghost" size="small" onClick={onClose}>
              ×
            </Button>
          </div>

          {/* 备注 */}
          <div className={rootClass.elem("note")}>
            <Typography variant="body2">
              填写数据集信息（*为必填项）
            </Typography>
          </div>

          {/* 内容 */}
          <div className={rootClass.elem("content")}>
            {/* 1. 基本信息 */}
            <div className={rootClass.elem("section")}>
              <Typography variant="h4" className={rootClass.elem("section-title")}>
                1. 基本信息
              </Typography>
              <div className={rootClass.elem("form-row")}>
                <div className={rootClass.elem("form-group")}>
                  <label className={rootClass.elem("form-label")}>
                    数据集名称<span className={rootClass.elem("required")}>*</span>
                  </label>
                  <Input
                    value={formData.name}
                    onChange={(e) => handleFieldChange("name", e.target.value)}
                    placeholder="请输入数据集名称"
                    className={errors.name ? rootClass.elem("form-input-error") : ""}
                  />
                  {errors.name && (
                    <div className={rootClass.elem("error-message")}>{errors.name}</div>
                  )}
                </div>
                <div className={rootClass.elem("form-group")}>
                  <label className={rootClass.elem("form-label")}>
                    质量评分<span className={rootClass.elem("required")}>*</span>
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.quality_score}
                    onChange={(e) => handleFieldChange("quality_score", parseInt(e.target.value) || 0)}
                    placeholder="请输入质量评分（0-100）"
                    className={errors.quality_score ? rootClass.elem("form-input-error") : ""}
                  />
                  {errors.quality_score && (
                    <div className={rootClass.elem("error-message")}>{errors.quality_score}</div>
                  )}
                </div>
              </div>
            </div>

            {/* 2. 数据源选择 */}
            <div className={rootClass.elem("section")}>
              <Typography variant="h4" className={rootClass.elem("section-title")}>
                2. 数据源选择
              </Typography>
              <div className={rootClass.elem("form-group")}>
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => setShowDataSourceModal(true)}
                  className={rootClass.elem("select-btn")}
                >
                  数据源选择
                </Button>
                {formData.data_source && (
                  <div className={rootClass.elem("selected-item")}>
                    已选择：{typeof formData.data_source === 'object' ? (formData.data_source.name || "-") : formData.data_source}
                  </div>
                )}
                {errors.data_source && (
                  <div className={rootClass.elem("error-message")}>{errors.data_source}</div>
                )}
              </div>
            </div>

            {/* 3. 数据标准选择 */}
            <div className={rootClass.elem("section")}>
              <Typography variant="h4" className={rootClass.elem("section-title")}>
                3. 数据标准选择
              </Typography>
              <div className={rootClass.elem("form-group")}>
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => setShowDataStandardModal(true)}
                  className={rootClass.elem("select-btn")}
                >
                  数据标准选择
                </Button>
                {formData.data_standard && (
                  <div className={rootClass.elem("selected-item")}>
                    已选择：{typeof formData.data_standard === 'object' ? (formData.data_standard.name || "-") : formData.data_standard}
                  </div>
                )}
                {errors.data_standard && (
                  <div className={rootClass.elem("error-message")}>{errors.data_standard}</div>
                )}
              </div>
            </div>
          </div>

          {/* 底部 */}
          <div className={rootClass.elem("footer")}>
            <div className={rootClass.elem("footer-right")}>
              <Button variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button variant="primary" onClick={handleSave} disabled={saving}>
                {saving ? "保存中..." : "保存"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 数据源选择弹窗 */}
      {showDataSourceModal && (
        <DataSourceSelectModal
          onClose={() => setShowDataSourceModal(false)}
          onSelect={handleDataSourceSelect}
        />
      )}

      {/* 数据标准选择弹窗 */}
      {showDataStandardModal && (
        <DataStandardSelectModal
          onClose={() => setShowDataStandardModal(false)}
          onSelect={handleDataStandardSelect}
        />
      )}
    </>
  );
};

