import React, { useState, useEffect } from "react";
import { Button, Typography, Select } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import "./DataSourceConfigModal.scss";

const rootClass = cn("data-source-config-modal");

const STEPS = [
  { id: 1, title: "基本信息", icon: "📝" },
  { id: 2, title: "存储类型选择", icon: "💾" },
  { id: 3, title: "连接配置", icon: "🔗" },
  { id: 4, title: "数据集预览与确认", icon: "👁️" },
];

// 存储类型配置
const STORAGE_TYPES = [
  {
    id: "local",
    name: "服务器文件存储",
    category: "服务器文件存储",
    description: "服务器本地文件系统",
    icon: "📁",
  },
  {
    id: "minio",
    name: "MinIO 对象存储",
    category: "云对象存储",
    description: "MinIO 兼容 S3 的对象存储服务",
    icon: "☁️",
  },
  {
    id: "s3",
    name: "AWS S3",
    category: "云对象存储",
    description: "Amazon Web Services 对象存储",
    icon: "☁️",
  },
  {
    id: "oss",
    name: "阿里云 OSS",
    category: "云对象存储",
    description: "阿里云对象存储服务",
    icon: "☁️",
  },
  {
    id: "cos",
    name: "腾讯云 COS",
    category: "云对象存储",
    description: "腾讯云对象存储服务",
    icon: "☁️",
  },
  {
    id: "sftp",
    name: "SFTP",
    category: "网络共享",
    description: "SSH 文件传输协议",
    icon: "🌐",
  },
  {
    id: "ftp",
    name: "FTP",
    category: "网络共享",
    description: "文件传输协议",
    icon: "🌐",
  },
  {
    id: "webdav",
    name: "WebDAV",
    category: "网络共享",
    description: "基于 HTTP 的分布式 Web 创作和版本控制协议",
    icon: "🌐",
  },
  {
    id: "mysql",
    name: "MySQL",
    category: "数据库",
    description: "MySQL 关系型数据库",
    icon: "🗄️",
  },
  {
    id: "postgresql",
    name: "PostgreSQL",
    category: "数据库",
    description: "PostgreSQL 关系型数据库",
    icon: "🗄️",
  },
  {
    id: "client",
    name: "客户端",
    category: "客户端",
    description: "直接上传文件到平台",
    icon: "📤",
  },
];

export const DataSourceConfigModal = ({ dataSource, onClose, onSave }) => {
  const api = React.useContext(ApiContext);
  const isEditMode = !!dataSource;
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
    category: "",
    group: "general", // 默认分组：通用类
    storage_type: "local", // 默认选中服务器文件存储
    connection_config: {},
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [allPreviewFiles, setAllPreviewFiles] = useState([]); // 所有文件数据
  const [displayedFiles, setDisplayedFiles] = useState([]); // 当前显示的文件（分页）
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const previewPageSize = 10; // 每页显示10条
  
  // 服务器文件存储目录浏览相关状态
  const [browsingPath, setBrowsingPath] = useState("");
  const [browseDirectories, setBrowseDirectories] = useState([]);
  const [browseFiles, setBrowseFiles] = useState([]);
  const [loadingBrowse, setLoadingBrowse] = useState(false);

  useEffect(() => {
    if (dataSource) {
      // 编辑模式：填充现有数据
      setFormData({
        name: dataSource.name || "",
        code: dataSource.code || "",
        description: dataSource.description || "",
        category: dataSource.category || "",
        group: dataSource.group || "general",
        storage_type: dataSource.storage_type || "local",
        connection_config: dataSource.connection_config || {},
      });
    } else {
      // 新建模式：自动生成编号
      generateCode();
    }
  }, [dataSource]);

  // 自动生成数据源编号
  const generateCode = () => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    const code = `DS_${timestamp}_${random}`;
    setFormData((prev) => ({ ...prev, code }));
  };

  // 处理字段变化
  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    // 清除该字段的错误
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  // 处理连接配置变化
  const handleConnectionConfigChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      connection_config: {
        ...prev.connection_config,
        [field]: value,
      },
    }));
  };

  // 浏览服务器文件存储目录
  const browseLocalStorage = async (path = "") => {
    if (formData.storage_type !== "local") return;
    
    setLoadingBrowse(true);
    try {
      const result = await api.callApi("localStorageBrowse", {
        params: path ? { path } : {},
      });
      
      if (result.success) {
        setBrowsingPath(result.path || "");
        setBrowseDirectories(result.directories || []);
        setBrowseFiles(result.files || []);
      } else {
        alert(result.error || "浏览目录失败");
      }
    } catch (error) {
      console.error("Failed to browse directory:", error);
      alert("浏览目录失败，请稍后重试");
    } finally {
      setLoadingBrowse(false);
    }
  };

  // 选择目录
  const handleSelectDirectory = (dirPath) => {
    handleConnectionConfigChange("server_path", dirPath);
  };

      // 当切换到步骤3且是服务器文件存储时，自动加载根目录
  useEffect(() => {
    if (currentStep === 3 && formData.storage_type === "local") {
      const currentPath = formData.connection_config?.server_path || "";
      if (currentPath) {
        browseLocalStorage(currentPath);
      } else {
        browseLocalStorage("");
      }
    }
  }, [currentStep, formData.storage_type]);

  // 当切换到步骤4时，自动加载文件预览
  useEffect(() => {
    if (currentStep === 4) {
      // 确保 formData 已经加载完成（编辑模式下）
      // 如果 formData 还没有加载，等待一下
      if (isEditMode && dataSource && !formData.name) {
        return;
      }
      // 延迟一下确保 formData 已经更新
      const timer = setTimeout(() => {
        loadPreview();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [currentStep, formData.storage_type, formData.connection_config?.server_path]);

  // 当切换到步骤4时，自动加载文件预览
  useEffect(() => {
    if (currentStep === 4) {
      // 确保 formData 已经加载完成（编辑模式下）
      if (isEditMode && dataSource && !formData.name) {
        // 如果 formData 还没加载，等待一下
        return;
      }
      loadPreview();
    }
  }, [currentStep, formData.storage_type, formData.connection_config]);

  // 验证当前步骤
  const validateStep = (step) => {
    const newErrors = {};
    
    if (step === 1) {
      if (!formData.name.trim()) {
        newErrors.name = "数据源名称不能为空";
      }
      if (!formData.code.trim()) {
        newErrors.code = "数据源编号不能为空";
      }
      if (!formData.category) {
        newErrors.category = "请选择数据源分类";
      }
    } else if (step === 2) {
      if (!formData.storage_type) {
        newErrors.storage_type = "请选择存储类型";
      }
    } else if (step === 3) {
      // 根据存储类型验证连接配置
      const config = formData.connection_config || {};
      if (formData.storage_type === "local") {
        if (!config.server_path) {
          newErrors.server_path = "服务器路径不能为空";
        }
      } else if (formData.storage_type === "minio") {
        if (!config.endpoint) newErrors.endpoint = "Endpoint 不能为空";
        if (!config.access_key) newErrors.access_key = "Access Key 不能为空";
        if (!config.secret_key) newErrors.secret_key = "Secret Key 不能为空";
        if (!config.bucket_name) newErrors.bucket_name = "Bucket Name 不能为空";
      } else if (formData.storage_type === "sftp") {
        if (!config.host) newErrors.host = "主机地址不能为空";
        if (!config.username) newErrors.username = "用户名不能为空";
        if (!config.password && !config.private_key) {
          newErrors.auth = "密码或私钥至少填写一项";
        }
        if (!config.remote_path) newErrors.remote_path = "远程路径不能为空";
      }
    } else if (step === 4) {
      if (!confirmed) {
        newErrors.confirmed = "请确认信息无误";
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 下一步
  const handleNext = () => {
    if (!validateStep(currentStep)) {
      return;
    }
    
    if (currentStep === 3) {
      // 步骤3完成后，加载文件预览
      loadPreview();
    }
    
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
    }
  };

  // 上一步
  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  // 加载文件预览
  const loadPreview = async () => {
    setLoadingPreview(true);
    try {
      const config = formData.connection_config || {};
      
      // 如果是服务器文件存储，直接使用浏览接口
      if (formData.storage_type === "local") {
        const relativePath = config.server_path || "";
        const result = await api.callApi("localStorageBrowse", {
          params: relativePath ? { path: relativePath } : {},
        });
        
        if (result.success) {
          // 合并目录和文件
          const allItems = [
            ...(result.directories || []).map(d => ({ ...d, isDirectory: true })),
            ...(result.files || []).map(f => ({ ...f, isDirectory: false })),
          ];
          setAllPreviewFiles(allItems);
          // 初始只显示前10条
          const initialFiles = allItems.slice(0, previewPageSize);
          setDisplayedFiles(initialFiles);
          setPreviewFiles(initialFiles); // 保持兼容性
          setHasMore(allItems.length > previewPageSize);
        } else {
          setAllPreviewFiles([]);
          setDisplayedFiles([]);
          setPreviewFiles([]);
          console.error("加载文件列表失败:", result.error);
        }
      } else if (isEditMode && dataSource?.id) {
        // 编辑模式：优先使用当前 formData 中的配置（服务器文件存储）
        // 如果是服务器文件存储，使用浏览接口
        if (formData.storage_type === "local") {
          const relativePath = config.server_path || "";
          const result = await api.callApi("localStorageBrowse", {
            params: relativePath ? { path: relativePath } : {},
          });
          
          if (result.success) {
            const allItems = [
              ...(result.directories || []).map(d => ({ ...d, isDirectory: true })),
              ...(result.files || []).map(f => ({ ...f, isDirectory: false })),
            ];
            setAllPreviewFiles(allItems);
            const initialFiles = allItems.slice(0, previewPageSize);
            setDisplayedFiles(initialFiles);
            setPreviewFiles(initialFiles);
            setHasMore(allItems.length > previewPageSize);
          } else {
            setAllPreviewFiles([]);
            setDisplayedFiles([]);
            setPreviewFiles([]);
            console.error("加载文件列表失败:", result.error);
          }
        } else {
          // 其他存储类型：使用数据源ID获取文件列表
          try {
            const filesResult = await api.callApi("dataSourcePreviewFiles", {
              params: { id: dataSource.id, limit: 100 },
            });
            
            if (filesResult.success) {
              const files = filesResult.files || [];
              // 处理返回的文件列表，确保格式一致
              const formattedFiles = files.map(file => ({
                ...file,
                isDirectory: file.type === 'directory',
                file_type: file.file_type || file.type,
              }));
              setAllPreviewFiles(formattedFiles);
              const initialFiles = formattedFiles.slice(0, previewPageSize);
              setDisplayedFiles(initialFiles);
              setPreviewFiles(initialFiles);
              setHasMore(formattedFiles.length > previewPageSize);
            } else {
              setAllPreviewFiles([]);
              setDisplayedFiles([]);
              setPreviewFiles([]);
              console.error("获取文件列表失败:", filesResult.error);
            }
          } catch (error) {
            console.error("Failed to load preview files:", error);
            setAllPreviewFiles([]);
            setDisplayedFiles([]);
            setPreviewFiles([]);
          }
        }
      } else {
        // 新建模式：暂时显示提示信息
        setAllPreviewFiles([]);
        setDisplayedFiles([]);
        setPreviewFiles([]);
      }
    } catch (error) {
      console.error("Failed to load preview:", error);
      setAllPreviewFiles([]);
      setDisplayedFiles([]);
      setPreviewFiles([]);
    } finally {
      setLoadingPreview(false);
    }
  };

  // 加载更多文件
  const loadMoreFiles = () => {
    if (loadingMore || !hasMore) return;
    
    setLoadingMore(true);
    try {
      const currentCount = displayedFiles.length;
      const nextFiles = allPreviewFiles.slice(currentCount, currentCount + previewPageSize);
      setDisplayedFiles([...displayedFiles, ...nextFiles]);
      setPreviewFiles([...displayedFiles, ...nextFiles]); // 保持兼容性
      setHasMore(currentCount + nextFiles.length < allPreviewFiles.length);
    } finally {
      setLoadingMore(false);
    }
  };

  // 处理滚动事件，滚动到底部时加载更多
  const handlePreviewScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    // 当滚动到距离底部50px以内时，加载更多
    if (scrollHeight - scrollTop - clientHeight < 50 && hasMore && !loadingMore) {
      loadMoreFiles();
    }
  };

  // 预览文件（新窗口打开）
  const handlePreviewFile = (file) => {
    if (formData.storage_type === "local") {
      // 优先使用 relative_path，如果没有则尝试构建路径
      const filePath = file.relative_path || file.path || (file.name ? `${formData.connection_config?.server_path || ''}/${file.name}`.replace(/^\/+/, '') : '');
      
      if (!filePath) {
        alert("无法获取文件路径");
        return;
      }
      
      // 构建预览页面URL，使用专门的预览页面路由
      const previewPageUrl = `${window.APP_SETTINGS.hostname || window.location.origin}/data-sources/preview?path=${encodeURIComponent(filePath)}`;
      
      // 在新窗口打开预览页面
      window.open(previewPageUrl, '_blank');
    } else {
      alert("文件预览功能仅支持服务器文件存储");
    }
  };

  // 处理保存草稿
  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      // 保存草稿不需要完整验证，只保存当前已填写的数据
      await onSave(formData);
    } catch (error) {
      console.error("Failed to save draft:", error);
      alert("保存草稿失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  // 处理保存（完成）
  const handleSave = async () => {
    if (!validateStep(4)) {
      return;
    }

    setSaving(true);
    try {
      await onSave(formData);
    } catch (error) {
      console.error("Failed to save data source:", error);
      alert("保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  // 数据源分类选项
  const categoryOptions = [
    { value: "image", label: "图像" },
    { value: "text", label: "文本" },
    { value: "audio", label: "音频" },
    { value: "video", label: "视频" },
    { value: "table", label: "表格" },
    { value: "point_cloud", label: "点云" },
  ];

  // 按分类分组存储类型
  const storageTypesByCategory = STORAGE_TYPES.reduce((acc, type) => {
    if (!acc[type.category]) {
      acc[type.category] = [];
    }
    acc[type.category].push(type);
    return acc;
  }, {});

  // 渲染步骤导航
  const renderStepNavigation = () => {
    return (
      <div className={rootClass.elem("steps-nav")}>
        {STEPS.map((step, index) => {
          const isActive = currentStep === step.id;
          const isCompleted = currentStep > step.id;
          const isClickable = isCompleted || isEditMode;
          
          return (
            <React.Fragment key={step.id}>
              <div
                className={rootClass.elem("step-item").mod({ active: isActive, completed: isCompleted }).toClassName()}
                onClick={() => isClickable && setCurrentStep(step.id)}
                style={{ cursor: isClickable ? "pointer" : "default" }}
              >
                <div className={rootClass.elem("step-icon")}>
                  {isCompleted ? "✓" : step.icon}
                </div>
                <div className={rootClass.elem("step-title")}>{step.title}</div>
                <div className={rootClass.elem("step-number")}>{step.id}/4</div>
              </div>
              {index < STEPS.length - 1 && (
                <div 
                  className={rootClass.elem("step-connector").mod({ 
                    active: isCompleted 
                  }).toClassName()} 
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  // 渲染步骤1：基本信息
  const renderStep1 = () => {
    return (
      <div className={rootClass.elem("step-content")}>
        <div className={rootClass.elem("step-header")}>
          <Typography variant="h4">步骤1/4：数据源基本信息</Typography>
          <Typography variant="body2" className={rootClass.elem("step-description")}>
            完成数据源基础信息录入，明确数据源定位（*为必填项）
          </Typography>
        </div>

        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            1. 数据源核心信息
          </Typography>
          
          <div className={rootClass.elem("form-row")}>
            <div className={rootClass.elem("form-group").mod({ half: true })}>
              <label className={rootClass.elem("form-label")}>
                数据源名称 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={formData.name}
                onChange={(e) => handleFieldChange("name", e.target.value)}
                placeholder="请输入数据源名称"
                className={errors.name ? rootClass.elem("form-input-error") : ""}
              />
              {errors.name && (
                <div className={rootClass.elem("error-message")}>{errors.name}</div>
              )}
            </div>

            <div className={rootClass.elem("form-group").mod({ half: true })}>
              <label className={rootClass.elem("form-label")}>
                数据源编号
              </label>
              <Input
                type="text"
                value={formData.code}
                onChange={(e) => handleFieldChange("code", e.target.value)}
                placeholder="系统自动生成，可编辑"
              />
              <div className={rootClass.elem("form-hint")}>
                系统自动生成，可编辑
              </div>
            </div>
          </div>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>数据源描述</label>
            <TextArea
              value={formData.description}
              onChange={(e) => handleFieldChange("description", e.target.value)}
              placeholder="请输入数据源描述"
              rows={3}
              style={{ width: "100%" }}
            />
          </div>
        </div>

        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            2. 数据源分类
          </Typography>
          
          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>
              请选择分类 <span className={rootClass.elem("required")}>*</span>
            </label>
            <div className={rootClass.elem("select-wrapper")}>
              <Select
                value={formData.category}
                onChange={(value) => handleFieldChange("category", value)}
                options={categoryOptions}
                placeholder="请选择数据源分类"
              />
            </div>
            {errors.category && (
              <div className={rootClass.elem("error-message")}>{errors.category}</div>
            )}
          </div>
        </div>

        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            3. 数据源分组
          </Typography>
          
          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>
              请选择分组
            </label>
            <div className={rootClass.elem("select-wrapper")}>
              <Select
                value={formData.group}
                onChange={(value) => handleFieldChange("group", value)}
                options={[
                  { value: "bim", label: "BIM类数据集" },
                  { value: "construction_safety", label: "施工安全类" },
                  { value: "general", label: "通用类" },
                ]}
                placeholder="请选择数据源分组"
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 渲染步骤2：存储类型选择
  const renderStep2 = () => {
    return (
      <div className={rootClass.elem("step-content")}>
        <div className={rootClass.elem("step-header")}>
          <Typography variant="h4">步骤2/4：存储类型选择</Typography>
          <Typography variant="body2" className={rootClass.elem("step-description")}>
            选择数据源所在的存储位置类型（*为必填项）
          </Typography>
        </div>

        <div className={rootClass.elem("storage-types")}>
          {Object.entries(storageTypesByCategory).map(([category, types]) => (
            <div key={category} className={rootClass.elem("storage-category")}>
              <Typography variant="h5" className={rootClass.elem("category-title")}>
                {category}
              </Typography>
              <div className={rootClass.elem("storage-list")}>
                {types.map((type) => {
                  const isSelected = formData.storage_type === type.id;
                  return (
                    <div
                      key={type.id}
                      className={rootClass.elem("storage-item").mod({ selected: isSelected }).toClassName()}
                      onClick={() => handleFieldChange("storage_type", type.id)}
                    >
                      <div className={rootClass.elem("storage-icon")}>{type.icon}</div>
                      <div className={rootClass.elem("storage-info")}>
                        <Typography variant="body1" className={rootClass.elem("storage-name")}>
                          {type.name}
                        </Typography>
                        <Typography variant="body2" className={rootClass.elem("storage-description")}>
                          {type.description}
                        </Typography>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {errors.storage_type && (
          <div className={rootClass.elem("error-message")}>{errors.storage_type}</div>
        )}
      </div>
    );
  };

  // 渲染步骤3：连接配置
  const renderStep3 = () => {
    const config = formData.connection_config || {};
    
    return (
      <div className={rootClass.elem("step-content")}>
        <div className={rootClass.elem("step-header")}>
          <Typography variant="h4">步骤3/4：连接配置</Typography>
          <Typography variant="body2" className={rootClass.elem("step-description")}>
            配置所选存储类型的连接凭证与路径，确保平台能访问数据（*为必填项）
          </Typography>
        </div>

        {formData.storage_type === "local" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                服务器路径（相对路径） <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.server_path || ""}
                onChange={(e) => handleConnectionConfigChange("server_path", e.target.value)}
                placeholder="选择或输入相对路径，如 project_a/dataset1"
                readOnly
              />
              {errors.server_path && (
                <div className={rootClass.elem("error-message")}>{errors.server_path}</div>
              )}
              <div className={rootClass.elem("form-hint")}>
                在下方目录浏览器中选择路径，或直接输入相对路径
              </div>
            </div>

            {/* 目录浏览器 */}
            {browsingPath !== undefined && (
              <div className={rootClass.elem("directory-browser")}>
                <div className={rootClass.elem("browser-header")}>
                  <Typography variant="body2">
                    当前路径: {browsingPath || "(根目录)"}
                  </Typography>
                  {browsingPath && (
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => {
                        const parentPath = browsingPath.split('/').slice(0, -1).join('/');
                        browseLocalStorage(parentPath);
                      }}
                    >
                      返回上级
                    </Button>
                  )}
                </div>
                <div className={rootClass.elem("browser-content")}>
                  {loadingBrowse ? (
                    <div className={rootClass.elem("loading")}>加载中...</div>
                  ) : (
                    <>
                      {/* 目录列表 */}
                      <div className={rootClass.elem("browser-list")}>
                        {browseDirectories.map((dir) => (
                          <div
                            key={dir.name}
                            className={rootClass.elem("browser-item")}
                            onClick={() => {
                              const newPath = browsingPath ? `${browsingPath}/${dir.name}` : dir.name;
                              browseLocalStorage(newPath);
                            }}
                          >
                            <span>📁</span>
                            <span>{dir.name}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                {/* 选择当前目录按钮 - 固定在底部 */}
                <div className={rootClass.elem("browser-actions")}>
                  <Button
                    variant="primary"
                    size="small"
                    onClick={() => handleSelectDirectory(browsingPath)}
                    disabled={!browsingPath || browsingPath === ""}
                  >
                    选择此目录
                  </Button>
                </div>
              </div>
            )}

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                （可选）文件过滤规则
              </label>
              <Input
                type="text"
                value={config.file_filter || ""}
                onChange={(e) => handleConnectionConfigChange("file_filter", e.target.value)}
                placeholder="*.jpg, *.png"
              />
              <div className={rootClass.elem("form-hint")}>
                例如：*.jpg, *.png
              </div>
            </div>
          </div>
        )}

        {formData.storage_type === "minio" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                Endpoint <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.endpoint || ""}
                onChange={(e) => handleConnectionConfigChange("endpoint", e.target.value)}
                placeholder="http://minio.example.com:9000"
              />
              {errors.endpoint && (
                <div className={rootClass.elem("error-message")}>{errors.endpoint}</div>
              )}
            </div>

            <div className={rootClass.elem("form-row")}>
              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>
                  Access Key <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="text"
                  value={config.access_key || ""}
                  onChange={(e) => handleConnectionConfigChange("access_key", e.target.value)}
                  placeholder="Access Key"
                />
                {errors.access_key && (
                  <div className={rootClass.elem("error-message")}>{errors.access_key}</div>
                )}
              </div>

              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>
                  Secret Key <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="password"
                  value={config.secret_key || ""}
                  onChange={(e) => handleConnectionConfigChange("secret_key", e.target.value)}
                  placeholder="Secret Key"
                />
                {errors.secret_key && (
                  <div className={rootClass.elem("error-message")}>{errors.secret_key}</div>
                )}
              </div>
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                Bucket Name <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.bucket_name || ""}
                onChange={(e) => handleConnectionConfigChange("bucket_name", e.target.value)}
                placeholder="Bucket Name"
              />
              {errors.bucket_name && (
                <div className={rootClass.elem("error-message")}>{errors.bucket_name}</div>
              )}
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                Prefix / Folder Path（可选）
              </label>
              <Input
                type="text"
                value={config.prefix || ""}
                onChange={(e) => handleConnectionConfigChange("prefix", e.target.value)}
                placeholder="project_a/images/"
              />
            </div>
          </div>
        )}

        {formData.storage_type === "sftp" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-row")}>
              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>
                  主机地址 <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="text"
                  value={config.host || ""}
                  onChange={(e) => handleConnectionConfigChange("host", e.target.value)}
                  placeholder="example.com"
                />
                {errors.host && (
                  <div className={rootClass.elem("error-message")}>{errors.host}</div>
                )}
              </div>

              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>端口</label>
                <Input
                  type="number"
                  value={config.port || "22"}
                  onChange={(e) => handleConnectionConfigChange("port", e.target.value)}
                  placeholder="22"
                />
              </div>
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                用户名 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.username || ""}
                onChange={(e) => handleConnectionConfigChange("username", e.target.value)}
                placeholder="Username"
              />
              {errors.username && (
                <div className={rootClass.elem("error-message")}>{errors.username}</div>
              )}
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                密码 / 私钥 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="password"
                value={config.password || ""}
                onChange={(e) => handleConnectionConfigChange("password", e.target.value)}
                placeholder="Password"
              />
              {errors.auth && (
                <div className={rootClass.elem("error-message")}>{errors.auth}</div>
              )}
              <div className={rootClass.elem("form-hint")}>
                也可以使用私钥文件进行认证
              </div>
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                远程路径 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.remote_path || ""}
                onChange={(e) => handleConnectionConfigChange("remote_path", e.target.value)}
                placeholder="/remote/path/to/data"
              />
              {errors.remote_path && (
                <div className={rootClass.elem("error-message")}>{errors.remote_path}</div>
              )}
            </div>
          </div>
        )}

        {formData.storage_type === "client" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("upload-area")}>
              <Typography variant="body1">
                文件上传区域（配置模式，不立即上传文件）
              </Typography>
              <Typography variant="body2" className={rootClass.elem("form-hint")}>
                该步骤主要是配置，文件将在创建数据源后上传
              </Typography>
            </div>
          </div>
        )}

        {!formData.storage_type && (
          <div className={rootClass.elem("empty-state")}>
            <Typography variant="body1">请先在步骤2中选择存储类型</Typography>
          </div>
        )}
      </div>
    );
  };

  // 渲染步骤4：数据集预览与确认
  const renderStep4 = () => {
    return (
      <div className={rootClass.elem("step-content")}>
        <div className={rootClass.elem("step-header")}>
          <Typography variant="h4">步骤4/4：数据集预览与确认</Typography>
          <Typography variant="body2" className={rootClass.elem("step-description")}>
            预览可访问的数据文件列表，并最终确认创建（*为必填项）
          </Typography>
        </div>

        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            1. 数据文件预览
          </Typography>

          {loadingPreview ? (
            <div className={rootClass.elem("loading-state")}>加载中...</div>
          ) : displayedFiles.length > 0 ? (
            <div 
              className={rootClass.elem("preview-table-wrapper")}
              onScroll={handlePreviewScroll}
            >
              <div className={rootClass.elem("preview-table")}>
                <table>
                  <thead>
                    <tr>
                      <th>名称</th>
                      <th>类型</th>
                      <th>大小</th>
                      <th>最后修改时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedFiles.map((file, index) => (
                      <tr key={index}>
                        <td>
                          {file.isDirectory ? "📁" : "📄"} {file.name}
                        </td>
                        <td>{file.isDirectory ? "目录" : (file.file_type || file.type || "-")}</td>
                        <td>{file.isDirectory ? "-" : formatFileSize(file.size)}</td>
                        <td>{formatDate(file.last_modified)}</td>
                        <td>
                          {!file.isDirectory && formData.storage_type === "local" && (
                            <Button
                              variant="ghost"
                              size="small"
                              onClick={() => handlePreviewFile(file)}
                            >
                              预览
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {loadingMore && (
                <div className={rootClass.elem("loading-more")}>
                  加载更多...
                </div>
              )}
              {!hasMore && displayedFiles.length > 0 && (
                <div className={rootClass.elem("no-more")}>
                  已显示全部 {allPreviewFiles.length} 条记录
                </div>
              )}
            </div>
          ) : (
            <div className={rootClass.elem("empty-state")}>
              <Typography variant="body2">
                暂无文件或连接失败，请检查连接配置
              </Typography>
            </div>
          )}
        </div>

        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            2. 最终确认
          </Typography>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("checkbox-label")}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className={rootClass.elem("checkbox")}
              />
              <span>
                我已确认以上信息无误，并授权访问此数据源。{" "}
                <span className={rootClass.elem("required")}>*</span>
              </span>
            </label>
            {errors.confirmed && (
              <div className={rootClass.elem("error-message")}>{errors.confirmed}</div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // 格式化文件大小
  const formatFileSize = (bytes) => {
    if (!bytes) return "-";
    const units = ["B", "KB", "MB", "GB"];
    let size = bytes;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    return `${size.toFixed(2)} ${units[unitIndex]}`;
  };

  // 格式化日期
  const formatDate = (timestamp) => {
    if (!timestamp) return "-";
    return new Date(timestamp * 1000).toLocaleString("zh-CN");
  };

  // 渲染当前步骤内容
  const renderCurrentStep = () => {
    switch (currentStep) {
      case 1:
        return renderStep1();
      case 2:
        return renderStep2();
      case 3:
        return renderStep3();
      case 4:
        return renderStep4();
      default:
        return null;
    }
  };

  return (
    <div 
      className={rootClass.elem("overlay")}
      onClick={(e) => {
        // 点击 overlay 背景时关闭弹窗
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div 
        className={rootClass.elem("modal")}
        onClick={(e) => {
          // 阻止 modal 内部的点击事件冒泡到 overlay
          e.stopPropagation();
        }}
      >
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">
            {isEditMode ? "编辑数据源" : "新建数据源"}
          </Typography>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              console.log("Close button clicked, calling onClose");
              if (onClose && typeof onClose === 'function') {
                onClose();
              } else {
                console.error("onClose is not a function:", onClose);
              }
            }}
            className={rootClass.elem("close-btn")}
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        {/* 步骤导航 */}
        {renderStepNavigation()}

        {/* 步骤内容 */}
        <div className={rootClass.elem("content")}>
          {renderCurrentStep()}
        </div>

        {/* 底部按钮 */}
        <div className={rootClass.elem("footer")}>
          <div className={rootClass.elem("footer-left")}>
            <Button 
              variant="ghost" 
              onClick={handlePrev} 
              disabled={saving || currentStep === 1}
              className={rootClass.elem("prev-btn")}
            >
              上一步
            </Button>
          </div>
          <div className={rootClass.elem("footer-center")}>
            <Button 
              variant="ghost" 
              onClick={handleSaveDraft} 
              disabled={saving}
            >
              保存草稿
            </Button>
          </div>
          <div className={rootClass.elem("footer-right")}>
            {currentStep < 4 ? (
              <Button variant="primary" onClick={handleNext} disabled={saving}>
                下一步
              </Button>
            ) : (
              <Button variant="primary" onClick={handleSave} disabled={saving || !confirmed}>
                {saving ? "保存中..." : "完成"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
