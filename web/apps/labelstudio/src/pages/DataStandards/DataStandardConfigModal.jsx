import React, { useState, useEffect } from "react";
import { Button, Typography, Select, DataTable } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { StandardSeriesForm } from "./StandardSeriesForm";
import { StandardItemsModal } from "./StandardItemsModal";
import "./DataStandardConfigModal.scss";

const rootClass = cn("data-standard-config-modal");

export const DataStandardConfigModal = ({ standard, onClose, onSave, open = true }) => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const isEditMode = !!standard;
  const [formData, setFormData] = useState({
    name: "",
    category: "business",
    version: "",
    status: "draft",
    series: [],
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [showSeriesForm, setShowSeriesForm] = useState(false);
  const [editingSeries, setEditingSeries] = useState(null);
  const [showItemsModal, setShowItemsModal] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState(null);

  useEffect(() => {
    if (standard) {
      // 转换 series 数据格式：从后端下划线格式转换为前端驼峰格式
      const convertedSeries = (standard.series || []).map((s) => ({
        id: s.id,
        englishName: s.english_name || s.englishName || "",
        chineseName: s.chinese_name || s.chineseName || "",
        seriesType: s.series_type || s.seriesType || "standard",
        dataType: s.data_type || s.dataType || "string",
        length: s.length || "255",
        precision: s.precision || "2",
        allowNull: s.allow_null !== undefined ? s.allow_null : (s.allowNull !== undefined ? s.allowNull : false),
        description: s.description || "",
        enumValues: s.enum_values || s.enumValues || "",
        itemCount: s.item_count || s.itemCount || 0,
        creator: s.created_by?.username || s.created_by?.email || s.creator || "-",
        createTime: s.created_at || s.createTime || null,
      }));
      
      setFormData({
        name: standard.name || "",
        category: standard.category || "business",
        version: standard.version || "",
        status: standard.status || "draft",
        series: convertedSeries,
      });
    }
  }, [standard]);

  // 验证表单
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "标准名称不能为空";
    }
    if (!formData.category) {
      newErrors.category = "请选择分类";
    }
    if (!formData.version.trim()) {
      newErrors.version = "版本不能为空";
    }
    if (!formData.status) {
      newErrors.status = "请选择状态";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 处理保存
  const handleSave = async (isDraft = false) => {
    if (!isDraft && !validateForm()) {
      return;
    }

    setSaving(true);
    try {
      // 转换 series 数据格式：从前端驼峰格式转换为后端下划线格式
      // 保留ID（如果存在），这样后端可以更新而不是删除重建
      const convertedSeries = formData.series.map((s) => {
        const seriesData = {
          english_name: s.englishName,
          chinese_name: s.chineseName,
          series_type: s.seriesType,
          data_type: s.dataType,
          length: s.length ? parseInt(s.length) : null,
          precision: s.precision ? parseInt(s.precision) : null,
          allow_null: s.allowNull,
          description: s.description,
          enum_values: s.enumValues,
        };
        // 如果系列有真实的数据库ID（不是临时ID），则包含ID以便更新
        // 确保ID是数字类型
        if (s.id) {
          const seriesId = typeof s.id === 'string' ? parseInt(s.id, 10) : s.id;
          if (!isNaN(seriesId) && seriesId < 1000000000000) {
            seriesData.id = seriesId;
          }
        }
        return seriesData;
      });
      
      const dataToSave = {
        ...formData,
        status: isDraft ? "draft" : formData.status,
        series: convertedSeries,
      };
      await onSave(dataToSave, isDraft);
    } catch (error) {
      console.error("Failed to save data standard:", error);
      alert("保存失败，请稍后重试");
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

  // 处理新增标准系列
  const handleAddSeries = () => {
    setEditingSeries(null);
    setShowSeriesForm(true);
  };

  // 处理编辑标准系列
  const handleEditSeries = (series) => {
    setEditingSeries(series);
    setShowSeriesForm(true);
  };

  // 处理删除标准系列
  const handleDeleteSeries = async (series) => {
    if (!window.confirm(`删除标准系列"${series.chineseName}"将同时删除关联的所有标准条目，是否继续？`)) {
      return;
    }
    setFormData((prev) => ({
      ...prev,
      series: prev.series.filter((s) => s.id !== series.id),
    }));
  };

  // 处理管理标准条目
  const handleManageItems = (series) => {
    setSelectedSeries(series);
    setShowItemsModal(true);
  };

  // 处理标准系列保存
  const handleSeriesSave = (seriesData) => {
    if (editingSeries) {
      // 更新 - 保留原有的 itemCount, creator, createTime
      setFormData((prev) => ({
        ...prev,
        series: prev.series.map((s) =>
          s.id === editingSeries.id
            ? {
                ...seriesData,
                id: editingSeries.id,
                itemCount: s.itemCount || 0,
                creator: s.creator || currentUser?.username || currentUser?.email || "系统",
                createTime: s.createTime || new Date().toISOString(),
              }
            : s
        ),
      }));
    } else {
      // 新增
      const newSeries = {
        ...seriesData,
        id: Date.now(), // 临时ID
        itemCount: 0,
        creator: currentUser?.username || currentUser?.email || "系统",
        createTime: new Date().toISOString(),
      };
      setFormData((prev) => ({
        ...prev,
        series: [...prev.series, newSeries],
      }));
    }
    setShowSeriesForm(false);
    setEditingSeries(null);
  };

  // 标准系列表格列
  const seriesColumns = [
    {
      accessorKey: "englishName",
      header: "英文名称",
      size: 150,
    },
    {
      accessorKey: "chineseName",
      header: "中文名称",
      size: 150,
    },
    {
      accessorKey: "seriesType",
      header: "系列类型",
      size: 100,
      cell: ({ row }) => {
        return row.original.seriesType === "standard" ? "标准类型" : row.original.seriesType;
      },
    },
    {
      accessorKey: "itemCount",
      header: "标准数量",
      size: 80,
      cell: ({ row }) => row.original.itemCount || 0,
    },
    {
      accessorKey: "creator",
      header: "创建者",
      size: 100,
      cell: ({ row }) => row.original.creator || "-",
    },
    {
      accessorKey: "createTime",
      header: "创建时间",
      size: 150,
      cell: ({ row }) => {
        if (!row.original.createTime) return "-";
        return new Date(row.original.createTime).toLocaleString("zh-CN");
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      size: 200,
      cell: ({ row }) => {
        const series = row.original;
        return (
          <div className={rootClass.elem("actions-cell")}>
            <Button
              variant="ghost"
              size="small"
              onClick={() => handleManageItems(series)}
              className={rootClass.elem("action-link")}
            >
              标准条目
            </Button>
            <span className={rootClass.elem("action-separator")}>|</span>
            <Button
              variant="ghost"
              size="small"
              onClick={() => handleEditSeries(series)}
              className={rootClass.elem("action-link")}
            >
              修改
            </Button>
            <span className={rootClass.elem("action-separator")}>|</span>
            <Button
              variant="ghost"
              size="small"
              onClick={() => handleDeleteSeries(series)}
              className={rootClass.elem("action-link")}
              style={{ color: "#f44336" }}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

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
                <div className={rootClass.elem("title").toClassName()}>
                  {isEditMode ? "数据标准配置" : "数据标准创建"}
                </div>
                <Button 
                  onClick={onClose} 
                  look="outlined" 
                  size="small" 
                  className={rootClass.elem("back-btn")}
                >
                  返回数据标准列表
                </Button>
              </div>

              {/* 步骤内容 */}
              <div className={rootClass.elem("step-content").toClassName()}>
                <div className={rootClass.elem("step-header").toClassName()}>
                  <Typography variant="h4" className={rootClass.elem("step-header-title")}>
                    填写数据标准信息
                  </Typography>
                  <Typography variant="body2" className={rootClass.elem("step-description")}>
                    完成数据标准基础信息录入，明确其业务含义和数据类型（*为必填项）
                  </Typography>
                </div>

                <div className={rootClass.elem("step-form")}>
                  {/* 1. 基本信息 */}
                  <div className={rootClass.elem("section")}>
                    <Typography variant="h4" className={rootClass.elem("section-title")}>
                      1. 基本信息
                    </Typography>
                    <div className={rootClass.elem("form-row")}>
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
                        <label className={rootClass.elem("form-label")}>
                          分类<span className={rootClass.elem("required")}>*</span>
                        </label>
                        <Select
                          value={formData.category}
                          onChange={(value) => handleFieldChange("category", value)}
                          options={[
                            { value: "business", label: "业务类" },
                            { value: "technical", label: "技术类" },
                          ]}
                        />
                        {errors.category && (
                          <div className={rootClass.elem("error-message")}>{errors.category}</div>
                        )}
                      </div>
                    </div>
                    <div className={rootClass.elem("form-group")}>
                      <label className={rootClass.elem("form-label")}>
                        版本<span className={rootClass.elem("required")}>*</span>
                      </label>
                      <Input
                        value={formData.version}
                        onChange={(e) => handleFieldChange("version", e.target.value)}
                        placeholder="请输入版本"
                        className={errors.version ? rootClass.elem("form-input-error") : ""}
                      />
                      {errors.version && (
                        <div className={rootClass.elem("error-message")}>{errors.version}</div>
                      )}
                    </div>
                  </div>

                  {/* 2. 标准系列 */}
                  <div className={rootClass.elem("section")}>
                    <div className={rootClass.elem("section-header")}>
                      <Typography variant="h4" className={rootClass.elem("section-title")}>
                        2. 标准系列
                      </Typography>
                      <Button variant="primary" size="small" onClick={handleAddSeries}>
                        新增标准系列
                      </Button>
                    </div>
                    {formData.series.length > 0 ? (
                      <DataTable
                        data={formData.series}
                        columns={seriesColumns}
                        emptyState={{
                          title: "暂无标准系列",
                          description: '点击"新增标准系列"按钮添加',
                        }}
                      />
                    ) : (
                      <div className={rootClass.elem("empty-state")}>
                        <Typography variant="body2">暂无标准系列，点击&quot;新增标准系列&quot;按钮添加</Typography>
                      </div>
                    )}
                  </div>

                  {/* 3. 其他信息 */}
                  <div className={rootClass.elem("section")}>
                    <Typography variant="h4" className={rootClass.elem("section-title")}>
                      3. 其他信息
                    </Typography>
                    <div className={rootClass.elem("form-group")}>
                      <label className={rootClass.elem("form-label")}>
                        状态<span className={rootClass.elem("required")}>*</span>
                      </label>
                      <Select
                        value={formData.status}
                        onChange={(value) => handleFieldChange("status", value)}
                        options={[
                          { value: "draft", label: "草案" },
                          { value: "active", label: "已生效" },
                          { value: "deprecated", label: "已废止" },
                        ]}
                      />
                      {errors.status && (
                        <div className={rootClass.elem("error-message")}>{errors.status}</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 底部按钮 */}
              <div className={rootClass.elem("footer").toClassName()}>
                <Button variant="ghost" onClick={onClose}>
                  取消
                </Button>
                <Button variant="primary" onClick={() => handleSave(false)} disabled={saving}>
                  {saving ? "保存中..." : "保存"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 标准系列表单弹窗 */}
      {showSeriesForm && (
        <StandardSeriesForm
          series={editingSeries}
          onClose={() => {
            setShowSeriesForm(false);
            setEditingSeries(null);
          }}
          onSave={handleSeriesSave}
        />
      )}

      {/* 标准条目管理弹窗 */}
      {showItemsModal && selectedSeries && (
        <StandardItemsModal
          series={selectedSeries}
          onClose={() => {
            setShowItemsModal(false);
            setSelectedSeries(null);
          }}
          onItemsChange={(itemCount) => {
            // 更新标准系列的条目数量
            setFormData((prev) => ({
              ...prev,
              series: prev.series.map((s) =>
                s.id === selectedSeries.id ? { ...s, itemCount } : s
              ),
            }));
          }}
        />
      )}
    </>
  );
};

