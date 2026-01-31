import React, { useState, useEffect } from "react";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { DataSourceSelectModal } from "./DataSourceSelectModal";
import { DataSourcePreviewSelect } from "./DataSourcePreviewSelect";
// v1版本：暂时隐藏数据标准选择
// import { DataStandardSelectModal } from "./DataStandardSelectModal";
import "./DatasetConfigModal.scss";

const rootClass = cn("dataset-config-modal");

export const DatasetConfigModal = ({ dataset, onClose, onSave, open = true }) => {
  const api = React.useContext(ApiContext);
  const isEditMode = !!dataset;
  const [scenarioList, setScenarioList] = useState([]); // 业务场景列表，用于展示数据源关联的场景标签
  const [formData, setFormData] = useState({
    name: "",
    quality_score: 60, // 设计：初始质量评分默认值为 60
    data_source_id: null,
    data_source: null,
    // v1版本：暂时隐藏数据标准选择
    // data_standard_id: null,
    // data_standard: null,
    selected_data_items: [], // 选中的数据条目
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [showDataSourceModal, setShowDataSourceModal] = useState(false);
  const [showFilePreviewModal, setShowFilePreviewModal] = useState(false); // 查看/管理已选文件（可新增）
  // v1版本：暂时隐藏数据标准选择
  // const [showDataStandardModal, setShowDataStandardModal] = useState(false);

  useEffect(() => {
    if (dataset) {
      // 处理数据源：优先从 data_source 对象中获取 ID，因为后端 serializer 中 data_source_id 是 write_only
      let dataSource = null;
      let dataSourceId = null;

      if (dataset.data_source) {
        if (typeof dataset.data_source === "object" && dataset.data_source !== null) {
          dataSource = {
            ...dataset.data_source,
            business_scenario_ids: Array.isArray(dataset.data_source.business_scenario_ids)
              ? dataset.data_source.business_scenario_ids
              : [],
          };
          // 从对象中提取 ID（后端 serializer 返回的对象应该包含 id 字段）
          dataSourceId =
            dataset.data_source.id !== undefined && dataset.data_source.id !== null ? dataset.data_source.id : null;
          // 如果对象没有 id，但存在 data_source_id 字段（虽然详情 API 中通常没有），尝试使用它
          if (dataSourceId === null && dataset.data_source_id !== undefined && dataset.data_source_id !== null) {
            dataSourceId = dataset.data_source_id;
            dataSource = { ...dataSource, id: dataSourceId };
          }
        } else {
          // 如果 data_source 是字符串，尝试从 data_source_id 获取
          dataSourceId =
            dataset.data_source_id !== undefined && dataset.data_source_id !== null ? dataset.data_source_id : null;
          dataSource = { name: dataset.data_source, id: dataSourceId };
        }
      } else if (dataset.data_source_name) {
        // 如果只有 data_source_name，尝试从 data_source_id 获取，或者设置为 null
        dataSourceId =
          dataset.data_source_id !== undefined && dataset.data_source_id !== null ? dataset.data_source_id : null;
        dataSource = dataSourceId !== null ? { name: dataset.data_source_name, id: dataSourceId } : null;
      } else {
        // 尝试从 data_source_id 字段获取（如果存在，虽然详情 API 中这个字段通常是 write_only）
        dataSourceId =
          dataset.data_source_id !== undefined && dataset.data_source_id !== null ? dataset.data_source_id : null;
        if (dataSourceId !== null && dataSourceId !== undefined) {
          dataSource = { name: `数据源 #${dataSourceId}`, id: dataSourceId };
        }
      }

      // v1版本：暂时隐藏数据标准选择
      // 处理数据标准：优先从 data_standard 对象中获取 ID，因为后端 serializer 中 data_standard_id 是 write_only
      // let dataStandard = null;
      // let dataStandardId = null;

      // if (dataset.data_standard) {
      //   if (typeof dataset.data_standard === 'object' && dataset.data_standard !== null) {
      //     dataStandard = dataset.data_standard;
      //     // 从对象中提取 ID（后端 serializer 返回的对象应该包含 id 字段）
      //     dataStandardId = (dataset.data_standard.id !== undefined && dataset.data_standard.id !== null)
      //       ? dataset.data_standard.id
      //       : null;
      //     // 如果对象没有 id，但存在 data_standard_id 字段（虽然详情 API 中通常没有），尝试使用它
      //     if (dataStandardId === null && dataset.data_standard_id !== undefined && dataset.data_standard_id !== null) {
      //       dataStandardId = dataset.data_standard_id;
      //       dataStandard = { ...dataStandard, id: dataStandardId };
      //     }
      //   } else {
      //     // 如果 data_standard 是字符串，尝试从 data_standard_id 获取
      //     dataStandardId = dataset.data_standard_id !== undefined && dataset.data_standard_id !== null
      //       ? dataset.data_standard_id
      //       : null;
      //     dataStandard = { name: dataset.data_standard, id: dataStandardId };
      //   }
      // } else if (dataset.data_standard_name) {
      //   // 如果只有 data_standard_name，尝试从 data_standard_id 获取，或者设置为 null
      //   dataStandardId = dataset.data_standard_id !== undefined && dataset.data_standard_id !== null
      //     ? dataset.data_standard_id
      //     : null;
      //   dataStandard = dataStandardId !== null ? { name: dataset.data_standard_name, id: dataStandardId } : null;
      // } else {
      //   // 尝试从 data_standard_id 字段获取（如果存在，虽然详情 API 中这个字段通常是 write_only）
      //   dataStandardId = dataset.data_standard_id !== undefined && dataset.data_standard_id !== null
      //     ? dataset.data_standard_id
      //     : null;
      //   if (dataStandardId !== null && dataStandardId !== undefined) {
      //     dataStandard = { name: `数据标准 #${dataStandardId}`, id: dataStandardId };
      //   }
      // }

      setFormData({
        name: dataset.name || "",
        quality_score: dataset.quality_score || 0,
        data_source_id: dataSourceId,
        data_source: dataSource,
        // v1版本：暂时隐藏数据标准选择
        // data_standard_id: dataStandardId,
        // data_standard: dataStandard,
        selected_data_items: dataset.selected_data_items || [],
      });
    } else {
      // 新建模式，重置表单（设计：初始质量评分默认值为 60）
      setFormData({
        name: "",
        quality_score: 60,
        data_source_id: null,
        data_source: null,
        // v1版本：暂时隐藏数据标准选择
        // data_standard_id: null,
        // data_standard: null,
        selected_data_items: [],
      });
    }
  }, [dataset]);

  // 加载业务场景列表（用于展示数据源关联的场景标签 f)）
  useEffect(() => {
    let cancelled = false;
    api
      .callApi("dataSourceScenarioList", { suppressError: true })
      .then((res) => {
        if (cancelled) return;
        const data = res?.response ?? res ?? [];
        setScenarioList(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setScenarioList([]);
      });
    return () => { cancelled = true; };
  }, [api]);

  // 验证表单
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "数据集名称不能为空";
    }
    if (formData.quality_score === null || formData.quality_score < 0 || formData.quality_score > 100) {
      newErrors.quality_score = "质量评分必须是0-100之间的整数";
    }
    // 检查数据源ID，确保是有效的非空值
    if (formData.data_source_id === null || formData.data_source_id === undefined || formData.data_source_id === "") {
      newErrors.data_source = "请选择数据源";
    }
    // v1版本：不再要求数据标准
    // 检查数据标准ID，确保是有效的非空值
    // if (formData.data_standard_id === null || formData.data_standard_id === undefined || formData.data_standard_id === '') {
    //   newErrors.data_standard = "请选择数据标准";
    // }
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
        quality_score: Number.parseInt(formData.quality_score),
        data_source_id: formData.data_source_id,
        selected_data_items: formData.selected_data_items || [], // 保存选中的数据条目
        // v1版本：不再保存数据标准
        // data_standard_id: formData.data_standard_id,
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
  const handleDataSourceSelect = (selectionResult) => {
    if (selectionResult) {
      const dataSource = selectionResult.dataSource || selectionResult;
      const selectedItems = selectionResult.selectedItems || [];

      setFormData((prev) => ({
        ...prev,
        data_source_id: dataSource.id,
        data_source: {
          id: dataSource.id,
          name: dataSource.name || dataSource.name_display || "-",
          business_scenario_ids: Array.isArray(dataSource.business_scenario_ids) ? dataSource.business_scenario_ids : [],
        },
        selected_data_items: selectedItems, // 保存选中的数据条目
      }));
      setShowDataSourceModal(false);
      if (errors.data_source) {
        setErrors((prev) => ({ ...prev, data_source: null }));
      }
    }
  };

  // v1版本：暂时隐藏数据标准选择
  // 处理数据标准选择
  // const handleDataStandardSelect = (dataStandard) => {
  //   if (dataStandard) {
  //     setFormData((prev) => ({
  //       ...prev,
  //       data_standard_id: dataStandard.id,
  //       data_standard: {
  //         id: dataStandard.id,
  //         name: dataStandard.name || dataStandard.name_display || "-",
  //       },
  //     }));
  //     setShowDataStandardModal(false);
  //     if (errors.data_standard) {
  //       setErrors((prev) => ({ ...prev, data_standard: null }));
  //     }
  //   }
  // };

  if (!open) {
    return null;
  }

  return (
    <>
      <div className={rootClass.mod({ open, embedded: true }).toClassName()}>
        <div className={rootClass.elem("container").toClassName()}>
          <div className={rootClass.elem("main-wrapper").toClassName()}>
            {/* 左侧主要内容区域 */}
            <div className={rootClass.elem("main-content").toClassName()}>
              <div className={rootClass.elem("header").toClassName()}>
                <div className={rootClass.elem("title").toClassName()}>{isEditMode ? "数据集配置" : "数据集创建"}</div>
                <Button onClick={onClose} look="outlined" size="small" className={rootClass.elem("back-btn")}>
                  返回数据集列表
                </Button>
              </div>

              {/* 步骤内容 */}
              <div className={rootClass.elem("step-content").toClassName()}>
                <div className={rootClass.elem("step-header").toClassName()}>
                  <Typography variant="body2" className={rootClass.elem("step-description")}>
                    填写数据集信息（*为必填项）
                  </Typography>
                </div>

                <div className={rootClass.elem("step-form")}>
                  {/* 1. 基本信息 */}
                  <div className={rootClass.elem("section")}>
                    <Typography variant="h5" className={rootClass.elem("section-title")}>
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
                        {errors.name && <div className={rootClass.elem("error-message")}>{errors.name}</div>}
                      </div>
                      <div className={rootClass.elem("form-group")}>
                        <label className={rootClass.elem("form-label")}>
                          初始质量评分<span className={rootClass.elem("required")}>*</span>
                        </label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          value={formData.quality_score}
                          onChange={(e) => handleFieldChange("quality_score", Number.parseInt(e.target.value) || 0)}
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
                    <Typography variant="h5" className={rootClass.elem("section-title")}>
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
                      {formData.data_source && formData.data_source.id && (
                        <>
                          <div className={rootClass.elem("selected-item")}>
                            已选择：
                            {typeof formData.data_source === "object"
                              ? formData.data_source.name || formData.data_source.name_display || "-"
                              : formData.data_source}
                            {/* 设计 e)：已选择的数据源可点击查看已选文件，复用文件选择窗口，可新增文件 */}
                            <span
                              className={rootClass.elem("view-files-link")}
                              onClick={() => setShowFilePreviewModal(true)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setShowFilePreviewModal(true);
                                }
                              }}
                            >
                              查看已选文件（可新增）
                            </span>
                          </div>
                          {/* 需求变更 f)：选定数据源之后，必须展示数据源相关的"场景"标签 */}
                          <div className={rootClass.elem("scenario-tags-wrap")}>
                            <span className={rootClass.elem("scenario-tags-label")}>场景：</span>
                            <div className={rootClass.elem("scenario-tags")}>
                              {(formData.data_source.business_scenario_ids || []).length > 0 ? (
                                (formData.data_source.business_scenario_ids || []).map((id) => {
                                  const item = scenarioList.find((s) => String(s.id) === String(id));
                                  return (
                                    <span key={id} className={rootClass.elem("scenario-tag")}>
                                      {item ? item.name : id}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className={rootClass.elem("scenario-tag-none")}>暂无</span>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                      {!formData.data_source && (
                        <div className={rootClass.elem("selected-item")} style={{ color: "#999999" }}>
                          未选择
                        </div>
                      )}
                      {errors.data_source && (
                        <div className={rootClass.elem("error-message")}>{errors.data_source}</div>
                      )}
                    </div>
                  </div>

                  {/* 3. 数据标准选择 - v1版本暂时隐藏 */}
                  {/* <div className={rootClass.elem("section")}>
                    <Typography variant="h5" className={rootClass.elem("section-title")}>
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
                  </div> */}
                </div>
              </div>

              {/* 底部按钮 */}
              <div className={rootClass.elem("footer").toClassName()}>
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
      </div>

      {/* 数据源选择弹窗 */}
      {showDataSourceModal && (
        <DataSourceSelectModal onClose={() => setShowDataSourceModal(false)} onSelect={handleDataSourceSelect} />
      )}

      {/* 已选数据源的文件预览/管理弹窗：查看已选文件，可新增或取消选择（设计 2. 数据源选择 e)） */}
      {showFilePreviewModal && formData.data_source && formData.data_source.id && (
        <div className={rootClass.elem("file-preview-overlay")}>
          <div className={rootClass.elem("file-preview-modal")} style={{ width: "90vw", maxWidth: "1200px" }}>
            <DataSourcePreviewSelect
              key="dataset-selected-files"
              dataSource={{
                id: formData.data_source.id,
                name: formData.data_source.name || formData.data_source.name_display,
              }}
              initialSelectedItems={formData.selected_data_items || []}
              onClose={() => setShowFilePreviewModal(false)}
              onConfirm={(selectedItems) => {
                setFormData((prev) => ({ ...prev, selected_data_items: selectedItems || [] }));
                setShowFilePreviewModal(false);
              }}
            />
          </div>
        </div>
      )}

      {/* 数据标准选择弹窗 - v1版本暂时隐藏 */}
      {/* {showDataStandardModal && (
        <DataStandardSelectModal
          onClose={() => setShowDataStandardModal(false)}
          onSelect={handleDataStandardSelect}
        />
      )} */}
    </>
  );
};
