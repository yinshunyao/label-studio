import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input, TextArea } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { IconUpload, IconFileUpload } from "@humansignal/icons";
import { buildDataSourcePreviewPageUrl, inferSuffixFromSourceUrl, isBimModelSuffix } from "./filePreviewUtils";
import "./DataSourceConfigModal.scss";

const rootClass = cn("data-source-config-modal");

/** Standard 5-step wizard template (internal wizardStep 1–5). */
const STANDARD_WIZARD_STEPS = [
  { wizardStep: 1, title: "基本信息", icon: "📝" },
  { wizardStep: 2, title: "存储类型选择", icon: "💾" },
  { wizardStep: 3, title: "连接配置", icon: "🔗" },
  { wizardStep: 4, title: "数据源预览与确认", icon: "👁️" },
  { wizardStep: 5, title: "数据源文件选择", icon: "📋" },
];

// 存储类型配置
const STORAGE_TYPES = [
  {
    id: "local",
    name: "本地存储",
    category: "本地存储",
    description: "服务器本地文件系统",
    icon: "📁",
  },
  {
    id: "client",
    name: "客户端",
    category: "本地存储",
    description: "直接上传文件到平台",
    icon: "📤",
  },
  {
    id: "governance_platform",
    name: "数据治理平台",
    category: "平台接入",
    description: "通过HTTP接口按时间范围增量拉取",
    icon: "🏛️",
  },
  {
    id: "api_interface",
    name: "数据接口接入",
    category: "平台接入",
    description: "被动接收外部系统 HTTP POST 推送的数据与预标注",
    icon: "🔌",
  },
  {
    id: "minio",
    name: "MinIO 对象存储",
    category: "网络存储",
    description: "MinIO 兼容 S3 的对象存储服务",
    icon: "☁️",
  },
  {
    id: "sftp",
    name: "SFTP",
    category: "网络存储",
    description: "SSH 文件传输协议",
    icon: "🌐",
  },
  {
    id: "ftp",
    name: "FTP",
    category: "网络存储",
    description: "文件传输协议",
    icon: "🌐",
  },
];

const STORAGE_CATEGORY_ORDER = ["本地存储", "平台接入", "网络存储"];
const DATA_STRUCTURE_OPTIONS = [
  { value: "structured", label: "结构化数据" },
  { value: "media", label: "媒体文件" },
  { value: "time_series", label: "时间序列" },
  { value: "time_series_multi", label: "时间序列（多个）" },
  { value: "text_info", label: "文本文件" },
  { value: "point_matrix_3d", label: "3D点阵" },
  { value: "bim_model", label: "BIM模型" },
];
const BOOLEAN_OPTIONS = [
  { value: true, label: "是" },
  { value: false, label: "否" },
];

const PREANNOTATION_FORMAT_OPTIONS = [
  { value: "native_json", label: "JSON/JSONL（原生格式）" },
  { value: "coco", label: "COCO" },
  { value: "yolo", label: "YOLO txt" },
  { value: "voc", label: "Pascal VOC" },
];

const ANNOTATION_TEMPLATE_OPTIONS = [
  { value: "object_detection", label: "目标检测（边界框）" },
  { value: "image_classification", label: "图像分类" },
  { value: "semantic_segmentation", label: "语义分割（多边形）" },
  { value: "instance_segmentation", label: "实例分割（画笔）" },
  { value: "keypoint_detection", label: "关键点检测" },
];

const coerceHasPreannotation = (config) => {
  if (!config) return false;
  if (Object.prototype.hasOwnProperty.call(config, "has_preannotation")) {
    return !!config.has_preannotation;
  }
  return !!String(config.preannotation_format || "").trim();
};

const buildApiInterfaceExampleRequest = (config = {}) => ({
  has_preannotation: coerceHasPreannotation(config),
  preannotation_format: config.preannotation_format || "native_json",
  annotation_template: config.annotation_template || "object_detection",
});

const isApiInterfaceStorage = (storageType) => storageType === "api_interface";
const isPassiveIngestStorage = (storageType) =>
  storageType === "governance_platform" || storageType === "api_interface";

/** Visible steps for passive-ingest types (skip preview + file-selection sidebar steps). */
const PASSIVE_INGEST_FINAL_STEP = {
  api_interface: { title: "确认与推送范例", icon: "✅" },
  governance_platform: { title: "预览与确认", icon: "👁️" },
};

const getVisibleWizardSteps = (storageType) => {
  if (isPassiveIngestStorage(storageType)) {
    const finalMeta =
      PASSIVE_INGEST_FINAL_STEP[storageType] || PASSIVE_INGEST_FINAL_STEP.api_interface;
    return [
      STANDARD_WIZARD_STEPS[0],
      STANDARD_WIZARD_STEPS[1],
      STANDARD_WIZARD_STEPS[2],
      { wizardStep: 4, title: finalMeta.title, icon: finalMeta.icon },
    ];
  }
  return STANDARD_WIZARD_STEPS;
};

const getWizardStepMeta = (storageType, wizardStep) =>
  getVisibleWizardSteps(storageType).find((s) => s.wizardStep === wizardStep);

const getVisibleStepPosition = (storageType, wizardStep) => {
  const steps = getVisibleWizardSteps(storageType);
  const index = steps.findIndex((s) => s.wizardStep === wizardStep);
  return index >= 0 ? index + 1 : wizardStep;
};

const generateIngestToken = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `ingest_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

export const DataSourceConfigModal = ({ dataSource, onClose, onSave, open = true }) => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const isEditMode = !!dataSource;
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
    group: "general", // 默认分组：通用类
    business_scenario_ids: [], // 业务场景二级分类ID列表
    storage_type: "local", // 默认选中本地存储
    data_structure: "media",
    connection_config: {},
    selected_data_items: [], // 步骤5：选中的文件 [{ relative_path, type: 'file' }, ...]
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [allPreviewFiles, setAllPreviewFiles] = useState([]); // 所有文件数据
  const [displayedFiles, setDisplayedFiles] = useState([]); // 当前显示的文件（分页）
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [governancePreviewError, setGovernancePreviewError] = useState("");
  const [apiExampleBody, setApiExampleBody] = useState(null);
  const [loadingApiExample, setLoadingApiExample] = useState(false);
  const [pushInfo, setPushInfo] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const previewPageSize = 10; // 每页显示10条

  // 步骤4预览下钻：当前浏览路径，null 表示数据源根目录（仅 local 存储）
  const [previewCurrentPath, setPreviewCurrentPath] = useState(null);

  // 服务器文件存储目录浏览相关状态
  const [browsingPath, setBrowsingPath] = useState("");
  const [browseDirectories, setBrowseDirectories] = useState([]);
  const [browseFiles, setBrowseFiles] = useState([]);
  const [loadingBrowse, setLoadingBrowse] = useState(false);

  // 客户端上传相关状态
  const [uploadedFiles, setUploadedFiles] = useState([]); // 已上传的文件列表（包含服务器路径信息）
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({});
  const [uploadErrors, setUploadErrors] = useState([]);
  const fileInputRef = useRef(null);
  const dropzoneRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [tempDataSourceId, setTempDataSourceId] = useState(null); // 临时数据源ID（用于新建模式）
  const tempDataSourcePromiseRef = useRef(null);
  const dataStructureManualRef = useRef(false);
  const fileFilterManualRef = useRef(false);

  // 步骤5：数据源文件选择
  const [step5Files, setStep5Files] = useState([]); // 当前步骤文件列表（分页后的当前页）
  const [step5AllFiles, setStep5AllFiles] = useState([]); // 已加载的全部文件（用于全选）
  const [step5Total, setStep5Total] = useState(0);
  const [step5Page, setStep5Page] = useState(1);
  const step5PageSize = 20;
  const [loadingStep5, setLoadingStep5] = useState(false);
  const [step5BlockedHint, setStep5BlockedHint] = useState("");

  const isNetworkStorage = (storageType) =>
    storageType === "minio" || storageType === "sftp" || storageType === "ftp";

  const getSftpStep5BlockReason = () => {
    if (formData.storage_type !== "sftp") return "";
    const config = formData.connection_config || {};
    const baseRemotePathRaw = String(config.remote_path || "/home").trim() || "/home";
    const normalizedBase = (baseRemotePathRaw.startsWith("/") ? baseRemotePathRaw : `/${baseRemotePathRaw}`)
      .replace(/\/+$/g, "") || "/";
    const selectedPreviewPath = String(config.preview_path || previewCurrentPath || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
    if (!selectedPreviewPath) {
      return "为避免大目录递归耗时，请先在步骤4选择具体文件夹后再进行步骤5文件预览。";
    }
    if (normalizedBase === "/home" && !selectedPreviewPath) {
      return "当前仍为默认 /home，请先在步骤4下钻选择具体文件夹后再进行步骤5。";
    }
    return "";
  };

  // 将步骤4下钻路径持久化到 connection_config.preview_path，用于草稿回填
  const persistPreviewPath = (path) => {
    setPreviewCurrentPath(path);
    setFormData((prev) => {
      if (!isNetworkStorage(prev.storage_type)) return prev;
      const nextPath = path || "";
      const currentPath = prev.connection_config?.preview_path || "";
      if (currentPath === nextPath) return prev;
      return {
        ...prev,
        connection_config: {
          ...(prev.connection_config || {}),
          preview_path: nextPath,
        },
      };
    });
  };

  useEffect(() => {
    if (dataSource) {
      // 编辑模式：填充现有数据
      const config = dataSource.connection_config || {};
      const items = config.selected_data_items;
      // SFTP：根据已有字段推断认证方式，确保 auth_method 正确呈现
      const normalizedConfig = { ...config };
      if (dataSource.storage_type === "sftp" && !normalizedConfig.auth_method) {
        normalizedConfig.auth_method = normalizedConfig.private_key ? "private_key" : "password";
      }
      if (isNetworkStorage(dataSource.storage_type)) {
        setPreviewCurrentPath(normalizedConfig.preview_path || null);
      } else {
        setPreviewCurrentPath(null);
      }
      setFormData({
        name: dataSource.name || "",
        code: dataSource.code || "",
        description: dataSource.description || "",
        group: dataSource.group || "general",
        business_scenario_ids: Array.isArray(dataSource.business_scenario_ids) ? dataSource.business_scenario_ids : [],
        storage_type: dataSource.storage_type || "local",
        data_structure: dataSource.data_structure || "media",
        connection_config: normalizedConfig,
        selected_data_items: Array.isArray(items) ? items : [],
      });
      
      // 如果是客户端上传类型，加载已上传的文件信息
      if (dataSource.storage_type === "client" && config.uploaded_files) {
        // 从配置中恢复文件列表
        setUploadedFiles(config.uploaded_files || []);
      }
      
      // 设置临时数据源ID（编辑模式）
      setTempDataSourceId(dataSource.id);
      dataStructureManualRef.current = !!dataSource.data_structure;
    } else {
      // 新建模式：自动生成编号
      generateCode();
      dataStructureManualRef.current = false;
    }
  }, [dataSource]);

  // 自动生成数据源编号
  const generateCode = () => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    const code = `DS_${timestamp}_${random}`;
    setFormData((prev) => ({ ...prev, code }));
  };

  const formatDateToYmd = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const getGovernanceDefaultRange = () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const oneMonthAgo = new Date(yesterday);
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    return {
      start_time: formatDateToYmd(oneMonthAgo),
      last_time: formatDateToYmd(yesterday),
    };
  };

  // 处理字段变化
  const handleFieldChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "storage_type" && value === "api_interface") {
        const cfg = { ...(prev.connection_config || {}) };
        if (!cfg.ingest_token) cfg.ingest_token = generateIngestToken();
        if (!Object.prototype.hasOwnProperty.call(cfg, "has_preannotation")) {
          cfg.has_preannotation = false;
        }
        next.connection_config = cfg;
      }
      return next;
    });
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
    if (field === "file_filter") {
      fileFilterManualRef.current = true;
    }
    if (
      formData.storage_type === "api_interface" &&
      ["preannotation_format", "has_preannotation", "annotation_template"].includes(field)
    ) {
      const nextConfig = {
        ...formData.connection_config,
        [field]: value,
      };
      if (field === "has_preannotation" && value) {
        if (!nextConfig.preannotation_format) nextConfig.preannotation_format = "native_json";
        if (!nextConfig.annotation_template) nextConfig.annotation_template = "object_detection";
      }
      loadApiInterfaceExample(nextConfig);
      setFormData((prev) => ({
        ...prev,
        connection_config: nextConfig,
      }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      connection_config: {
        ...prev.connection_config,
        [field]: value,
      },
    }));
  };

  const handleSftpKeyFileUpload = async (file) => {
    if (!file) return;
    try {
      const text = await file.text();
      if (!text || !String(text).trim()) {
        toast?.show({
          message: "身份认证文件内容为空",
          type: ToastType.error,
        });
        return;
      }
      handleConnectionConfigChange("private_key", text);
      handleConnectionConfigChange("private_key_filename", file.name || "");
      toast?.show({
        message: "身份认证文件已载入",
        type: ToastType.success,
      });
    } catch (error) {
      console.error("Failed to load SFTP key file:", error);
      toast?.show({
        message: "身份认证文件读取失败",
        type: ToastType.error,
      });
    }
  };

  const inferDataStructureByFileFilter = (fileFilter) => {
    const normalized = String(fileFilter || "").toLowerCase();
    const hitBimModel = ["ifc", "ifczip", "ifcxml", "obj", "glb", "gltf", "rvt", "rfa", "nwd", "nwc", "fbx", "dae", "3dm", "skp"].some(
      (ext) => normalized.includes(ext),
    );
    if (hitBimModel) return "bim_model";
    const hitPointMatrix3D = ["pcd", "ply", "las", "laz", "xyz", "pts", "e57", "obj"].some((ext) =>
      normalized.includes(ext),
    );
    if (hitPointMatrix3D) return "point_matrix_3d";
    const hitTextInfo = ["txt", "md", "log", "pdf"].some((ext) => normalized.includes(ext));
    if (hitTextInfo) return "text_info";
    const hitStructured = ["csv", "tsv", "json", "jsonl"].some((ext) => normalized.includes(ext));
    return hitStructured ? "structured" : "media";
  };

  const getDefaultFileFilterByDataStructure = (dataStructure) => {
    const mapping = {
      structured: "*.csv,*.tsv,*.json,*.jsonl",
      media: "*.jpg,*.jpeg,*.png,*.gif,*.bmp,*.webp,*.mp4,*.avi,*.mov,*.mkv,*.mp3,*.wav,*.flac",
      time_series: "*.csv,*.tsv,*.json,*.jsonl",
      time_series_multi: "*.csv,*.tsv,*.json,*.jsonl",
      text_info: "*.txt,*.md,*.log,*.json,*.jsonl,*.pdf",
      point_matrix_3d: "*.pcd,*.ply,*.las,*.laz,*.xyz,*.pts,*.e57,*.obj",
      bim_model: "*.ifc,*.ifczip,*.ifcxml,*.obj,*.glb,*.gltf,*.rvt,*.rfa,*.nwd,*.nwc,*.fbx,*.dae,*.3dm,*.skp",
    };
    return mapping[dataStructure] || "";
  };

  const inferCategoryByDataStructure = (dataStructure) => {
    const mapping = {
      structured: "structure",
      media: "image",
      time_series: "table",
      time_series_multi: "table",
      text_info: "text",
      point_matrix_3d: "point_cloud",
      bim_model: "point_cloud",
    };
    return mapping[dataStructure] || "image";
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
        const nextBrowsingPath = result.path || "";
        setBrowsingPath(nextBrowsingPath);
        setBrowseDirectories(result.directories || []);
        setBrowseFiles(result.files || []);
        // 浏览目录时自动同步当前目录到服务器路径，避免二次手工确认
        handleConnectionConfigChange("server_path", nextBrowsingPath);
      } else {
        toast?.show({
          message: result.error || "浏览目录失败",
          type: ToastType.error,
        });
      }
    } catch (error) {
      console.error("Failed to browse directory:", error);
      toast?.show({
        message: "浏览目录失败，请稍后重试",
        type: ToastType.error,
      });
    } finally {
      setLoadingBrowse(false);
    }
  };

  // 当数据结构改变时，自动更新文件过滤规则（仅在用户未手工编辑时）
  useEffect(() => {
    if (fileFilterManualRef.current) return;
    const defaultFilter = getDefaultFileFilterByDataStructure(formData.data_structure);
    const currentFilter = formData.connection_config?.file_filter || "";
    if (defaultFilter && currentFilter !== defaultFilter) {
      setFormData((prev) => ({
        ...prev,
        connection_config: {
          ...prev.connection_config,
          file_filter: defaultFilter,
        },
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.data_structure]);

  useEffect(() => {
    if (dataStructureManualRef.current) return;
    const inferred = inferDataStructureByFileFilter(formData.connection_config?.file_filter);
    if (formData.data_structure !== inferred) {
      setFormData((prev) => ({ ...prev, data_structure: inferred }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.connection_config?.file_filter]);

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

  // 切换存储类型时，若当前步骤超出该类型的可见步骤范围则回退
  useEffect(() => {
    const maxStep =
      getVisibleWizardSteps(formData.storage_type).slice(-1)[0]?.wizardStep ?? 5;
    setCurrentStep((prev) => (prev > maxStep ? maxStep : prev));
  }, [formData.storage_type]);

  useEffect(() => {
    if (currentStep === 3 && formData.storage_type === "api_interface") {
      loadApiInterfaceExample(formData.connection_config);
    }
    if (formData.storage_type !== "governance_platform") return;
    const defaults = getGovernanceDefaultRange();
    const config = formData.connection_config || {};
    const nextConfig = {
      ...config,
      api_url: config.api_url || "http://203.83.234.27:8098/data-service/api/zlyj",
      start_time: config.start_time || defaults.start_time,
      last_time: config.last_time || defaults.last_time,
      size: config.size || 100,
    };
    if (
      nextConfig.api_url !== config.api_url ||
      nextConfig.start_time !== config.start_time ||
      nextConfig.last_time !== config.last_time ||
      nextConfig.size !== config.size
    ) {
      setFormData((prev) => ({ ...prev, connection_config: nextConfig }));
    }
  }, [formData.storage_type]);

  useEffect(() => {
    if (formData.storage_type !== "minio") return;
    const secure = formData.connection_config?.secure;
    if (secure === undefined || secure === null) {
      handleConnectionConfigChange("secure", false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.storage_type]);

  useEffect(() => {
    if (formData.storage_type !== "sftp") return;
    const remotePath = (formData.connection_config?.remote_path || "").trim();
    if (!remotePath) {
      handleConnectionConfigChange("remote_path", "/home");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.storage_type]);

  // 步骤5：加载文件列表（一次拉取较多，前端分页）
  const STEP5_LOAD_LIMIT = 5000;
  const loadStep5Files = useCallback(async (page = 1, fileFilter = null) => {
    const dataSourceId = isEditMode ? dataSource?.id : tempDataSourceId;
    if (!dataSourceId && formData.storage_type !== "client") {
      setStep5AllFiles([]);
      setStep5Files([]);
      setStep5Total(0);
      return;
    }
    setLoadingStep5(true);
    try {
      let allFormatted = [];
      let total = 0;
      if (formData.storage_type === "client" || formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp") {
        // MinIO/SFTP/FTP 通过 POST 携带当前表单 connection_config，确保步骤3修改了但尚未保存时也能用最新配置扫描文件
        const useWithConfig = formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp";
        const apiMethod = useWithConfig ? "dataSourcePreviewFilesWithConfig" : "dataSourcePreviewFiles";
        const resolvedConnectionConfig = { ...(formData.connection_config || {}) };
        // SFTP/FTP：步骤5扫描优先使用步骤4选定目录（preview_path）作为递归起点
        if (formData.storage_type === "sftp" || formData.storage_type === "ftp") {
          const baseRemotePath = String(resolvedConnectionConfig.remote_path || "").trim() || "/";
          const selectedPreviewPath = String(
            resolvedConnectionConfig.preview_path || previewCurrentPath || ""
          )
            .trim()
            .replace(/^\/+|\/+$/g, "");
          const normalizedBase = baseRemotePath.replace(/\/+$/g, "") || "/";
          const effectiveScanRoot = selectedPreviewPath
            ? `${normalizedBase}/${selectedPreviewPath}`.replace(/\/+/g, "/")
            : normalizedBase;
          resolvedConnectionConfig.scan_root_path = effectiveScanRoot.startsWith("/")
            ? effectiveScanRoot
            : `/${effectiveScanRoot}`;
        }

        const callOptions = useWithConfig
          ? {
              params: { id: dataSourceId },
              body: {
                limit: STEP5_LOAD_LIMIT,
                recursive: 1,
                ...(fileFilter ? { file_filter: fileFilter } : {}),
                connection_config: resolvedConnectionConfig,
              },
            }
          : {
              params: {
                id: dataSourceId,
                limit: STEP5_LOAD_LIMIT,
                ...(fileFilter ? { file_filter: fileFilter } : {}),
                ...((formData.storage_type === "local") ? { recursive: 1 } : {}),
              },
            };
        const result = await api.callApi(apiMethod, callOptions);
        if (result.success && Array.isArray(result.files)) {
          allFormatted = (result.files || []).map((f) => ({
            name: f.name,
            size: f.size ?? 0,
            type: f.file_type || f.type || getFileTypeFromName(f.name),
            file_type: f.file_type || f.type || getFileTypeFromName(f.name),
            last_modified: f.last_modified || 0,
            relative_path: f.relative_path || f.name,
          }));
          total = result.total ?? allFormatted.length;
        }
      } else {
        const result = await api.callApi("dataSourceListFiles", {
          params: { id: dataSourceId, limit: STEP5_LOAD_LIMIT, offset: 0 },
        });
        if (result.success && Array.isArray(result.files)) {
          allFormatted = (result.files || []).map((f) => ({
            name: f.name,
            size: 0,
            type: f.file_type || getFileTypeFromName(f.name),
            file_type: f.file_type || getFileTypeFromName(f.name),
            last_modified: 0,
            relative_path: f.relative_path || f.name,
          }));
          total = result.total ?? allFormatted.length;
        }
      }
      const filesOnly = allFormatted.filter((f) => !f.isDirectory);
      setStep5AllFiles(filesOnly);
      setStep5Total(filesOnly.length);
      const start = (page - 1) * step5PageSize;
      setStep5Files(filesOnly.slice(start, start + step5PageSize));
      setStep5Page(page);
    } catch (e) {
      console.error("Failed to load step5 files:", e);
      setStep5AllFiles([]);
      setStep5Files([]);
      setStep5Total(0);
    } finally {
      setLoadingStep5(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, isEditMode, dataSource?.id, tempDataSourceId, formData.storage_type, formData.connection_config, formData.data_structure, previewCurrentPath]);

  // 当切换到步骤5时，加载文件列表（有 dataSourceId 则请求接口；无 ID 且本地存储则递归浏览；否则用步骤4的 allPreviewFiles）
  useEffect(() => {
    if (currentStep !== 5) return;
    const sftpBlockReason = getSftpStep5BlockReason();
    if (sftpBlockReason) {
      setStep5BlockedHint(sftpBlockReason);
      setStep5AllFiles([]);
      setStep5Files([]);
      setStep5Total(0);
      setStep5Page(1);
      return;
    }
    setStep5BlockedHint("");

    const dataSourceId = isEditMode ? dataSource?.id : tempDataSourceId;
    if (dataSourceId) {
      // 传入当前最新的 fileFilter，避免 useCallback 的 stale closure 问题
      loadStep5Files(1, getCurrentFileFilter());
      return;
    }
    if (formData.storage_type === "local") {
      const serverPath = formData.connection_config?.server_path || "";
      if (!serverPath) {
        setStep5AllFiles([]);
        setStep5Total(0);
        setStep5Files([]);
        setStep5Page(1);
        return;
      }
      const fileFilter = getCurrentFileFilter();
      setLoadingStep5(true);
      api
        .callApi("localStorageBrowse", {
          params: { path: serverPath, file_filter: fileFilter, recursive: 1, limit: STEP5_LOAD_LIMIT },
        })
        .then((result) => {
          if (result.success && Array.isArray(result.files)) {
            const formatted = (result.files || []).map((f) => ({
              name: f.name,
              size: f.size ?? 0,
              type: getFileTypeFromName(f.name),
              file_type: getFileTypeFromName(f.name),
              last_modified: f.last_modified || 0,
              relative_path: f.relative_path || f.name,
            }));
            setStep5AllFiles(formatted);
            setStep5Total(formatted.length);
            setStep5Files(formatted.slice(0, step5PageSize));
            setStep5Page(1);
          } else {
            setStep5AllFiles([]);
            setStep5Total(0);
            setStep5Files([]);
          }
        })
        .catch(() => {
          setStep5AllFiles([]);
          setStep5Total(0);
          setStep5Files([]);
        })
        .finally(() => setLoadingStep5(false));
      return;
    }
    const filesOnly = allPreviewFiles.filter((f) => !f.isDirectory);
    setStep5AllFiles(filesOnly);
    setStep5Total(filesOnly.length);
    setStep5Files(filesOnly.slice(0, step5PageSize));
    setStep5Page(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, isEditMode, dataSource?.id, tempDataSourceId, allPreviewFiles, loadStep5Files, formData.storage_type, formData.connection_config, previewCurrentPath, api]);

  // 当切换到步骤4时初始化预览列表（避免下钻过程中因 connection_config 变更被重置）
  useEffect(() => {
    if (currentStep === 4) {
      // 确保 formData 已经加载完成（编辑模式下）
      if (isEditMode && dataSource && !formData.name) {
        return;
      }
      if (isApiInterfaceStorage(formData.storage_type)) {
        const sourceId = isEditMode ? dataSource?.id : tempDataSourceId;
        if (sourceId) loadApiInterfacePushInfo(sourceId);
        return;
      }
      const cfg = formData.connection_config || {};
      // 本地存储恢复 server_path；网络存储恢复草稿中的 preview_path；否则从根目录开始
      const initialPath = formData.storage_type === "local"
        ? (cfg.server_path || null)
        : (isNetworkStorage(formData.storage_type) ? (cfg.preview_path || null) : null);
      // 延迟一下确保 formData 已经更新，然后按初始路径加载；下钻时由点击事件单独调用 loadPreview(path)
      const timer = setTimeout(() => {
        loadPreview(initialPath);
      }, 100);
      return () => clearTimeout(timer);
    }
  // 仅在进入步骤4或核心上下文变化时触发，避免下钻时因 preview_path 持久化导致回跳
  }, [currentStep, formData.storage_type, isEditMode, dataSource?.id, formData.name, tempDataSourceId]);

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
      if (!formData.data_structure) {
        newErrors.data_structure = "请选择数据结构";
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
      } else if (formData.storage_type === "ftp") {
        if (!config.host) newErrors.host = "主机地址不能为空";
        if (!config.remote_path) newErrors.remote_path = "远程路径不能为空";
      } else if (formData.storage_type === "client") {
        // 客户端上传类型：验证是否有上传文件
        if (!uploadedFiles || uploadedFiles.length === 0) {
          newErrors.uploaded_files = "请至少上传一个文件";
        }
        // 验证服务器路径是否已设置
        if (!formData.connection_config?.server_path) {
          newErrors.server_path = "上传地址未生成，请先上传文件";
        }
      } else if (formData.storage_type === "api_interface") {
        if (coerceHasPreannotation(config)) {
          const fmt = (config.preannotation_format || "").trim();
          if (!fmt) newErrors.preannotation_format = "请选择预标注格式";
          if (fmt === "native_json" && !(config.annotation_template || "").trim()) {
            newErrors.annotation_template = "请选择标注模板类型";
          }
        }
      } else if (formData.storage_type === "governance_platform") {
        const apiUrl = (config.api_url || "").trim();
        const startTime = (config.start_time || "").trim();
        const lastTime = (config.last_time || "").trim();
        const size = Number(config.size || 100);
        if (!apiUrl) newErrors.api_url = "网址不能为空";
        if (!startTime) newErrors.start_time = "开始日期不能为空";
        if (!lastTime) newErrors.last_time = "结束日期不能为空";
        if (!Number.isFinite(size) || size < 1 || size > 100) {
          newErrors.size = "每次请求条数范围为 1~100";
        }
      }
    } else if (step === 4) {
      if (!confirmed) {
        newErrors.confirmed = "请确认信息无误";
      }
      if (isApiInterfaceStorage(formData.storage_type) && !formData.connection_config?.ingest_token) {
        newErrors.ingest_token = "缺少接入令牌，请返回上一步重新选择存储类型";
      }
    } else if (step === 5) {
      const sftpBlockReason = getSftpStep5BlockReason();
      if (sftpBlockReason) {
        newErrors.selected_folder = sftpBlockReason;
      }
      // 文件选择允许为空（可选）
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const visibleWizardSteps = getVisibleWizardSteps(formData.storage_type);
  const maxWizardStep =
    visibleWizardSteps[visibleWizardSteps.length - 1]?.wizardStep ?? 5;
  const totalVisibleSteps = visibleWizardSteps.length;
  const currentVisiblePosition = getVisibleStepPosition(formData.storage_type, currentStep);
  const currentStepMeta = getWizardStepMeta(formData.storage_type, currentStep);

  // 下一步
  const handleNext = () => {
    if (!validateStep(currentStep)) {
      return;
    }
    if (currentStep < maxWizardStep) {
      setCurrentStep(currentStep + 1);
    }
  };

  // 上一步
  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const loadApiInterfaceExample = async (configOrFormat) => {
    const config =
      typeof configOrFormat === "object" && configOrFormat !== null
        ? configOrFormat
        : formData.connection_config || {};
    const requestBody = buildApiInterfaceExampleRequest(config);
    setLoadingApiExample(true);
    try {
      const result = await api.callApi("dataSourceApiInterfaceExample", {
        body: requestBody,
        suppressError: true,
      });
      const body = result?.example_body ?? result?.response?.example_body ?? null;
      setApiExampleBody(body);
    } catch (error) {
      const base = window.APP_SETTINGS?.hostname || window.location.origin;
      const response = await fetch(`${base}/api/data-sources/sources/api-interface-example/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(requestBody),
      });
      const data = await response.json().catch(() => ({}));
      setApiExampleBody(data?.example_body || null);
    } finally {
      setLoadingApiExample(false);
    }
  };

  const buildApiInterfacePushUrl = () => {
    const token = formData.connection_config?.ingest_token || "";
    const base = window.APP_SETTINGS?.hostname || window.location.origin;
    return `${base}/api/data-sources/ingest/${token || "{ingest_token}"}/`;
  };

  const buildApiInterfacePushExampleText = () => {
    const url = pushInfo?.url || buildApiInterfacePushUrl();
    const exampleBody = pushInfo?.example_body || apiExampleBody || { tasks: [] };
    return [
      "POST " + url,
      "Content-Type: application/json",
      "",
      JSON.stringify(exampleBody, null, 2),
    ].join("\n");
  };

  const loadApiInterfacePushInfo = async (sourceId) => {
    if (!sourceId) return;
    try {
      const result = await api.callApi("dataSourcePushInfo", {
        params: { id: sourceId },
        suppressError: true,
      });
      const payload = result?.response ?? result ?? null;
      if (payload?.url) setPushInfo(payload);
    } catch (error) {
      console.warn("Failed to load push info:", error);
    }
  };

  const callGovernancePreview = async (payload) => {
    try {
      return await api.callApi("dataSourceGovernancePreview", { body: payload });
    } catch (error) {
      const message = String(error?.message || "");
      // HMR 场景下 API methods 可能未更新，兜底直接请求后端接口
      if (!message.includes("Method dataSourceGovernancePreview not found")) {
        throw error;
      }
      const base = window.APP_SETTINGS?.hostname || window.location.origin;
      const response = await fetch(`${base}/api/data-sources/sources/governance-preview/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.success === false) {
        throw new Error(data?.error || "数据治理平台预览失败");
      }
      return data;
    }
  };

  const extractErrorMessage = (error, fallback) => {
    const candidates = [
      error?.response?.error,
      error?.response?.detail,
      error?.error,
      error?.message,
    ];
    for (const item of candidates) {
      if (typeof item === "string" && item.trim()) return item;
      if (Array.isArray(item) && item.length > 0) return item.join(";");
      if (item && typeof item === "object") {
        const firstValue = Object.values(item)[0];
        if (typeof firstValue === "string" && firstValue.trim()) return firstValue;
        if (Array.isArray(firstValue) && firstValue.length > 0) return firstValue.join(";");
      }
    }
    return fallback;
  };

  const ensureTemporaryDataSource = async () => {
    if (isEditMode) return dataSource?.id;
    if (tempDataSourcePromiseRef.current) return tempDataSourcePromiseRef.current;
    if (!formData.name || !formData.code || !formData.data_structure) {
      throw new Error("请先完成数据源基本信息");
    }

    tempDataSourcePromiseRef.current = (async () => {
      const connectionConfig = {
        ...(formData.connection_config || {}),
        ...(formData.storage_type === "client" ? { uploaded_files: uploadedFiles } : {}),
        publish_now: false,
      };
      if (tempDataSourceId) {
        await api.callApi("dataSourceUpdate", {
          params: { id: tempDataSourceId },
          body: {
            name: formData.name,
            description: formData.description || "",
            category: inferCategoryByDataStructure(formData.data_structure),
            group: formData.group || "general",
            business_scenario_ids: formData.business_scenario_ids || [],
            storage_type: formData.storage_type,
            data_structure: formData.data_structure,
            connection_config: connectionConfig,
            is_temporary: true,
          },
        });
        return tempDataSourceId;
      }

      const uniqueSuffix = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
      const result = await api.callApi("dataSourceCreate", {
        body: {
          name: `${formData.name.slice(0, 240)}（预览中）`,
          code: `${formData.code.slice(0, 70)}__preview_${uniqueSuffix}`,
          description: formData.description || "",
          category: inferCategoryByDataStructure(formData.data_structure),
          group: formData.group || "general",
          business_scenario_ids: formData.business_scenario_ids || [],
          storage_type: formData.storage_type,
          data_structure: formData.data_structure,
          connection_config: connectionConfig,
          is_temporary: true,
        },
      });
      const sourceId = result?.id || result?.response?.id;
      if (!sourceId) throw new Error("创建预览所需的临时数据源失败");
      setTempDataSourceId(sourceId);
      return sourceId;
    })();

    try {
      return await tempDataSourcePromiseRef.current;
    } finally {
      tempDataSourcePromiseRef.current = null;
    }
  };

  const handleClose = async () => {
    let sourceId = !isEditMode ? tempDataSourceId : null;
    if (!sourceId && tempDataSourcePromiseRef.current) {
      try {
        sourceId = await tempDataSourcePromiseRef.current;
      } catch {
        sourceId = null;
      }
    }
    setTempDataSourceId(null);
    if (sourceId) {
      try {
        await api.callApi("dataSourceTemporaryCleanup", { params: { id: sourceId } });
      } catch (error) {
        console.warn("清理临时数据源失败，将由后端保留为待清理记录:", error);
      }
    }
    onClose();
  };

  // 加载文件预览。optionalPath: 仅 local 存储时有效；undefined=用当前路径，null=数据源根，string=指定路径；传入时会更新 previewCurrentPath
  const loadPreview = async (optionalPath) => {
    setLoadingPreview(true);
    try {
      const config = formData.connection_config || {};

      if (formData.storage_type === "governance_platform") {
        setGovernancePreviewError("");
        try {
          const defaults = getGovernanceDefaultRange();
          const result = await callGovernancePreview({
            api_url: config.api_url || "http://203.83.234.27:8098/data-service/api/zlyj",
            start_time: config.start_time || defaults.start_time,
            last_time: config.last_time || defaults.last_time,
            size: config.size || 100,
          });
          if (result.success && Array.isArray(result.files)) {
            const files = (result.files || []).map((f) => ({
              ...f,
              isDirectory: false,
            }));
            setAllPreviewFiles(files);
            const initialFiles = files.slice(0, previewPageSize);
            setDisplayedFiles(initialFiles);
            setPreviewFiles(initialFiles);
            setHasMore(files.length > previewPageSize);
          } else {
            setGovernancePreviewError(result?.error || "数据治理平台未返回可预览数据");
            setAllPreviewFiles([]);
            setDisplayedFiles([]);
            setPreviewFiles([]);
            setHasMore(false);
          }
        } catch (error) {
          console.error("Failed to load preview files (governance):", error);
          setGovernancePreviewError(error?.error || error?.message || "数据治理平台预览失败");
          setAllPreviewFiles([]);
          setDisplayedFiles([]);
          setPreviewFiles([]);
          setHasMore(false);
        }
        setLoadingPreview(false);
        return;
      }

      // 如果是客户端上传类型，每次从服务端请求获取数据源文件列表（与 local 一样每次发起请求）
      if (formData.storage_type === "client") {
        const dataSourceId = isEditMode ? dataSource?.id : tempDataSourceId;
        if (!dataSourceId) {
          setAllPreviewFiles([]);
          setDisplayedFiles([]);
          setPreviewFiles([]);
          setHasMore(false);
          setLoadingPreview(false);
          return;
        }
        try {
          const result = await api.callApi("dataSourcePreviewFiles", {
            params: {
              id: dataSourceId,
              limit: 500,
              ...(getCurrentFileFilter() ? { file_filter: getCurrentFileFilter() } : {}),
            },
          });
          if (result.success && Array.isArray(result.files)) {
            const formattedFiles = (result.files || []).map((f) => ({
              name: f.name,
              size: f.size ?? 0,
              type: f.file_type || f.type || getFileTypeFromName(f.name),
              file_type: f.file_type || f.type || getFileTypeFromName(f.name),
              last_modified: f.last_modified || 0,
              isDirectory: f.isDirectory || f.type === "directory" || false,
              isUploaded: true,
              relative_path: f.relative_path || f.name,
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
            setHasMore(false);
          }
        } catch (error) {
          console.error("Failed to load preview files (client):", error);
          setAllPreviewFiles([]);
          setDisplayedFiles([]);
          setPreviewFiles([]);
          setHasMore(false);
        }
        setLoadingPreview(false);
        return;
      }

      // 本地存储、MinIO、SFTP、FTP：支持目录下钻浏览
      if (formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp") {
        const pathToLoad = optionalPath !== undefined
          ? (optionalPath ?? (config.server_path || ""))
          : (previewCurrentPath ?? (config.server_path || ""));
        if (optionalPath !== undefined) {
          persistPreviewPath(optionalPath);
        }
        const relativePath = pathToLoad;
        const fileFilter = config.file_filter || dataSource?.file_filter || "";
        let result = null;
        if (formData.storage_type === "local") {
          result = await api.callApi("localStorageBrowse", {
            params: {
              ...(relativePath ? { path: relativePath } : {}),
              ...(fileFilter ? { file_filter: fileFilter } : {}),
            },
          });
        } else {
          const dataSourceId = isEditMode ? dataSource?.id : (tempDataSourceId || await ensureTemporaryDataSource());
          if (!dataSourceId) {
            setAllPreviewFiles([]);
            setDisplayedFiles([]);
            setPreviewFiles([]);
            setHasMore(false);
            setLoadingPreview(false);
            return;
          }
          // MinIO/SFTP/FTP 预览：通过 POST 携带当前表单 connection_config，
          // 后端将其临时覆盖已保存配置（不落库），确保步骤3修改了连接参数但尚未保存草稿时预览也能生效。
          result = await api.callApi("dataSourcePreviewFilesWithConfig", {
            params: {
              id: dataSourceId,
            },
            body: {
              limit: 500,
              ...(relativePath ? { path: relativePath } : {}),
              ...(fileFilter ? { file_filter: fileFilter } : {}),
              connection_config: { ...(formData.connection_config || {}) },
            },
          });
        }

        if (result?.success) {
          const allItems = [
            ...(result.directories || []).map((d) => ({ ...d, isDirectory: true })),
            ...(result.files || []).map((f) => ({ ...f, isDirectory: false })),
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
          console.error("加载文件列表失败:", result?.error);
        }
      } else if (isEditMode && dataSource?.id) {
        // 编辑模式：优先使用当前 formData 中的配置（服务器文件存储）
        // 如果是服务器文件存储，使用浏览接口
        if (formData.storage_type === "local") {
          const pathToLoad = optionalPath !== undefined
            ? (optionalPath ?? (config.server_path || ""))
            : (previewCurrentPath ?? (config.server_path || ""));
          if (optionalPath !== undefined) {
            persistPreviewPath(optionalPath);
          }
          const relativePath = pathToLoad;
          // 预览以当前表单中的过滤规则为准，编辑态下仅在未修改时回退旧值
          const fileFilter = config.file_filter || dataSource?.file_filter || "";
          const result = await api.callApi("localStorageBrowse", {
            params: {
              ...(relativePath ? { path: relativePath } : {}),
              ...(fileFilter ? { file_filter: fileFilter } : {}),
            },
          });

          if (result.success) {
            const allItems = [
              ...(result.directories || []).map((d) => ({ ...d, isDirectory: true })),
              ...(result.files || []).map((f) => ({ ...f, isDirectory: false })),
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
              params: {
                id: dataSource.id,
                limit: 100,
                ...(getCurrentFileFilter() ? { file_filter: getCurrentFileFilter() } : {}),
              },
            });

            if (filesResult.success) {
              const files = filesResult.files || [];
              // 处理返回的文件列表，确保格式一致
              const formattedFiles = files.map((file) => ({
                ...file,
                isDirectory: file.type === "directory",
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

  // 步骤4 本地存储下钻：返回上级目录
  const handlePreviewBack = () => {
    const config = formData.connection_config || {};
    const base = config.server_path || "";
    const current = previewCurrentPath;
    if (!current || current === base) {
      loadPreview(null);
      return;
    }
    const parent = current.split("/").slice(0, -1).join("/");
    if (parent === base || parent === "") {
      loadPreview(null);
    } else {
      loadPreview(parent);
    }
  };

  // 获取文件类型（根据文件名）
  const getFileTypeFromName = (filename) => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const typeMap = {
      'jpg': 'image', 'jpeg': 'image', 'png': 'image', 'gif': 'image', 'bmp': 'image', 'webp': 'image',
      'txt': 'text', 'md': 'text', 'log': 'text',
      'mp3': 'audio', 'wav': 'audio', 'flac': 'audio', 'm4a': 'audio',
      'mp4': 'video', 'webm': 'video', 'avi': 'video',
      'csv': 'table', 'xlsx': 'table', 'xls': 'table',
      'json': 'text', 'xml': 'text',
      'pcd': 'point_cloud', 'ply': 'point_cloud', 'las': 'point_cloud', 'laz': 'point_cloud',
      'xyz': 'point_cloud', 'pts': 'point_cloud', 'e57': 'point_cloud', 'obj': 'point_cloud',
      'ifc': 'point_cloud', 'ifczip': 'point_cloud', 'ifcxml': 'point_cloud', 'glb': 'point_cloud', 'gltf': 'point_cloud',
      'rvt': 'point_cloud', 'rfa': 'point_cloud', 'nwd': 'point_cloud', 'nwc': 'point_cloud', 'fbx': 'point_cloud',
      'dae': 'point_cloud', '3dm': 'point_cloud', 'skp': 'point_cloud',
    };
    return typeMap[ext] || 'file';
  };

  // 处理文件选择并立即上传
  const handleFileSelect = async (files) => {
    if (!files || files.length === 0) return;
    
    setUploading(true);
    setUploadErrors([]);
    
    try {
      let dataSourceId = null;
      
      // 如果是新建模式，先创建数据源（草稿）获取ID
      if (!isEditMode) {
        try {
          dataSourceId = await ensureTemporaryDataSource();
        } catch (error) {
          console.error("创建临时数据源失败:", error);
          const errorMsg = error?.response?.error || error?.message || "未知错误";
          setUploadErrors([`创建临时数据源失败: ${errorMsg}`]);
          setUploading(false);
          return;
        }
      } else {
        // 编辑模式，使用现有数据源ID
        dataSourceId = dataSource?.id;
      }
      
      if (!dataSourceId) {
        setUploadErrors(["无法获取数据源ID"]);
        setUploading(false);
        return;
      }
      
      // 准备上传文件
      const formDataUpload = new FormData();
      const filesToUpload = Array.from(files);
      
      // 添加所有文件
      filesToUpload.forEach((file) => {
        formDataUpload.append('file', file);
      });
      
      // 上传文件到后端
      try {
        const uploadResult = await api.callApi("dataSourceUpload", {
          params: { id: dataSourceId },
          body: formDataUpload,
        });
        
        if (uploadResult.success && uploadResult.uploaded_files) {
          // 更新已上传文件列表
          const newFiles = uploadResult.uploaded_files.map(fileInfo => ({
            name: fileInfo.name,
            path: fileInfo.path, // 服务器返回的相对路径（相对于DATA_ROOT_DIR）
            size: fileInfo.size,
            lastModified: fileInfo.last_modified,
            last_modified: fileInfo.last_modified, // 兼容两种字段名
            type: getFileTypeFromName(fileInfo.name),
          }));
          
          setUploadedFiles(prev => [...prev, ...newFiles]);
          
          // 更新连接配置
          const config = formData.connection_config || {};
          const existingFiles = config.uploaded_files || [];
          const allFiles = [...existingFiles, ...newFiles];
          handleConnectionConfigChange("uploaded_files", allFiles);
          
          // 设置服务器路径（如果还没有设置）
          // 服务器路径格式：data-sources/{data_source_id}，作为数据源的唯一上传地址
          if (uploadResult.server_path) {
            handleConnectionConfigChange("server_path", uploadResult.server_path);
          } else if (dataSourceId && !config.server_path) {
            // 如果没有返回server_path，根据dataSourceId生成
            handleConnectionConfigChange("server_path", `data-sources/${dataSourceId}`);
          }
          
          console.log(`成功上传 ${newFiles.length} 个文件`);
        } else {
          const errorMsg = uploadResult.error || "文件上传失败";
          setUploadErrors([errorMsg]);
          console.error("文件上传失败:", uploadResult);
        }
      } catch (uploadError) {
        console.error("文件上传异常:", uploadError);
        setUploadErrors([`文件上传失败: ${uploadError.message || "未知错误"}`]);
      }
    } catch (error) {
      console.error("处理文件上传失败:", error);
      setUploadErrors([`处理文件上传失败: ${error.message || "未知错误"}`]);
    } finally {
      setUploading(false);
    }
  };

  // 处理文件拖放
  const handleFileDrop = async (files) => {
    if (!files || files.length === 0) return;
    handleFileSelect(Array.from(files));
  };

  // 删除文件
  const handleRemoveFile = async (index) => {
    const fileToRemove = uploadedFiles[index];
    const newFiles = uploadedFiles.filter((_, i) => i !== index);
    setUploadedFiles(newFiles);
    handleConnectionConfigChange("uploaded_files", newFiles);
    
    // TODO: 可以添加后端API来删除服务器上的文件
    // 目前只从前端列表中移除
    
    // 如果正在预览，更新预览列表
    if (currentStep === 4 && formData.storage_type === "client") {
      const clientFiles = newFiles.map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type || getFileTypeFromName(file.name),
        file_type: file.type || getFileTypeFromName(file.name),
        last_modified: file.lastModified || file.last_modified || Math.floor(Date.now() / 1000),
        isDirectory: false,
        isUploaded: true,
        relative_path: file.path || file.name,
      }));
      setAllPreviewFiles(clientFiles);
      const initialFiles = clientFiles.slice(0, previewPageSize);
      setDisplayedFiles(initialFiles);
      setPreviewFiles(initialFiles);
      setHasMore(clientFiles.length > previewPageSize);
    }
  };

  // 预览文件（新窗口打开）
  const handlePreviewFile = async (file) => {
    let reservedPreviewWindow = null;
    const openPreviewPage = (path, storageType = "local", dataSourceId = "") => {
      if (!path) {
        toast?.show({
          message: "无法获取文件路径",
          type: ToastType.error,
        });
        return;
      }
      const previewPageUrl = buildDataSourcePreviewPageUrl({
        path,
        storageType,
        dataSourceId,
      });
      if (reservedPreviewWindow && !reservedPreviewWindow.closed) {
        reservedPreviewWindow.location.assign(previewPageUrl);
      } else {
        window.open(previewPageUrl, "_blank");
      }
    };

    const rawPreviewPath = file.relative_path || file.path || file.url || file.name || "";
    const isBimPreview =
      formData.data_structure === "bim_model" && isBimModelSuffix(inferSuffixFromSourceUrl(rawPreviewPath));
    let activeDataSourceId = isEditMode ? dataSource?.id : tempDataSourceId;
    if (isBimPreview && !activeDataSourceId) {
      // Reserve the tab synchronously so the async temporary-source request is not blocked as a popup.
      reservedPreviewWindow = window.open("about:blank", "_blank");
      try {
        activeDataSourceId = await ensureTemporaryDataSource();
      } catch (error) {
        reservedPreviewWindow?.close();
        toast?.show({
          message: extractErrorMessage(error, "创建 BIM 预览上下文失败"),
          type: ToastType.error,
        });
        return;
      }
    }

    if (formData.storage_type === "local") {
      // 优先使用 relative_path，如果没有则尝试构建路径
      const filePath =
        file.relative_path ||
        file.path ||
        (file.name ? `${formData.connection_config?.server_path || ""}/${file.name}`.replace(/^\/+/, "") : "");

      openPreviewPage(filePath, "local", activeDataSourceId);
    } else if (formData.storage_type === "client") {
      // 客户端上传：须采用标准本地文件格式 local-storage://data-sources/{id}/xxx
      const rawPath = file.relative_path || file.path || file.name;
      if (!rawPath) {
        toast?.show({
          message: "无法获取文件路径",
          type: ToastType.error,
        });
        return;
      }
      const pathForApi = rawPath.startsWith("local-storage://") ? rawPath : `local-storage://${rawPath}`;
      const dataSourceId = activeDataSourceId;
      openPreviewPage(pathForApi, "client", dataSourceId);
    } else if (formData.storage_type === "minio") {
      const dataSourceId = activeDataSourceId;
      if (!dataSourceId) {
        toast?.show({
          message: "请先保存数据源草稿后再预览 MinIO 文件",
          type: ToastType.warning,
        });
        return;
      }
      const rawPath = file.relative_path || file.path || file.name;
      if (!rawPath) {
        toast?.show({
          message: "无法获取 MinIO 文件路径",
          type: ToastType.error,
        });
        return;
      }
      const normalizeMinioPath = (inputPath, sourceId) => {
        const prefix = "minio-storage://";
        let current = String(inputPath || "").trim();
        for (let i = 0; i < 5; i++) {
          if (!current.startsWith(prefix)) break;
          const content = current.slice(prefix.length);
          const slashIndex = content.indexOf("/");
          if (slashIndex < 0) return "";
          const sid = content.slice(0, slashIndex);
          if (String(sid) !== String(sourceId)) return "";
          current = content.slice(slashIndex + 1).trim();
        }
        return current.replace(/^\/+/, "");
      };
      const normalizedObjectPath = normalizeMinioPath(rawPath, dataSourceId);
      if (!normalizedObjectPath) {
        toast?.show({
          message: "MinIO 文件路径无效，请重新选择文件",
          type: ToastType.error,
        });
        return;
      }
      const pathForApi = `minio-storage://${dataSourceId}/${normalizedObjectPath}`;
      openPreviewPage(pathForApi, "minio", dataSourceId);
    } else if (formData.storage_type === "sftp" || formData.storage_type === "ftp") {
      const dataSourceId = activeDataSourceId;
      if (!dataSourceId) {
        toast?.show({
          message: `请先保存数据源草稿后再预览 ${formData.storage_type.toUpperCase()} 文件`,
          type: ToastType.warning,
        });
        return;
      }
      const rawPath = file.relative_path || file.path || file.name;
      if (!rawPath) {
        toast?.show({
          message: "无法获取文件路径",
          type: ToastType.error,
        });
        return;
      }
      const storagePrefix = `${formData.storage_type}-storage://`;
      const normalizeNetPath = (inputPath, sourceId) => {
        let current = String(inputPath || "").trim();
        for (let i = 0; i < 5; i++) {
          if (!current.startsWith(storagePrefix)) break;
          const content = current.slice(storagePrefix.length);
          const slashIndex = content.indexOf("/");
          if (slashIndex < 0) return "";
          const sid = content.slice(0, slashIndex);
          if (String(sid) !== String(sourceId)) return "";
          current = content.slice(slashIndex + 1).trim();
        }
        return current.replace(/^\/+/, "");
      };
      const normalizedFilePath = normalizeNetPath(rawPath, dataSourceId) || rawPath.replace(/^\/+/, "");
      if (!normalizedFilePath) {
        toast?.show({
          message: `${formData.storage_type.toUpperCase()} 文件路径无效`,
          type: ToastType.error,
        });
        return;
      }
      const pathForApi = `${storagePrefix}${dataSourceId}/${normalizedFilePath}`;
      openPreviewPage(pathForApi, formData.storage_type, dataSourceId);
    } else if (formData.storage_type === "governance_platform") {
      const url = file.relative_path || file.url || "";
      if (!url || !String(url).startsWith("http")) {
        toast?.show({
          message: "无法获取可预览的图片地址",
          type: ToastType.error,
        });
        return;
      }
      if (isBimPreview) {
        openPreviewPage(url, "governance_platform", activeDataSourceId);
      } else {
        window.open(url, "_blank");
      }
    } else {
      toast?.show({
        message: "文件预览功能仅支持本地存储、MinIO、SFTP、FTP、客户端上传和数据治理平台",
        type: ToastType.warning,
      });
    }
  };

  // 处理保存草稿
  const handleSaveDraft = async () => {
    // 草稿至少要求基础信息合法，避免发送空 name/data_structure 到后端
    const step1Ok = validateStep(1);
    const step2Ok = validateStep(2);
    if (!step1Ok || !step2Ok) {
      return;
    }

    setSaving(true);
    try {
      // 预览阶段已建立临时记录时，将其转为正式草稿，避免重复创建。
      if (!isEditMode && tempDataSourceId) {
        const draftConnectionConfig = {
          ...(formData.connection_config || {}),
          ...(isNetworkStorage(formData.storage_type)
            ? { preview_path: previewCurrentPath || "" }
            : {}),
          ...(formData.storage_type === "client"
            ? {
                uploaded_files: uploadedFiles,
                server_path: formData.connection_config?.server_path || `data-sources/${tempDataSourceId}`,
              }
            : {}),
          publish_now: false,
        };
        const saveData = {
          ...formData,
          is_temporary: false,
          category: inferCategoryByDataStructure(formData.data_structure),
          connection_config: draftConnectionConfig,
        };
        // 已存在记录，传 id 让父级只更新一次，避免重复请求和编号冲突。
        await onSave({ ...saveData, id: tempDataSourceId });
      } else {
        const draftConnectionConfig = {
          ...(formData.connection_config || {}),
          ...(isNetworkStorage(formData.storage_type)
            ? { preview_path: previewCurrentPath || "" }
            : {}),
          publish_now: false,
        };
        await onSave({
          ...formData,
          is_temporary: false,
          category: inferCategoryByDataStructure(formData.data_structure),
          connection_config: draftConnectionConfig,
        });
      }
      setTempDataSourceId(null);
    } catch (error) {
      console.error("Failed to save draft:", error);
      toast?.show({
        message: "保存草稿失败，请稍后重试",
        type: ToastType.error,
      });
    } finally {
      setSaving(false);
    }
  };

  // 处理保存（完成）- 在步骤5点击“确认并创建”
  const handleSave = async () => {
    // 防止通过右侧步骤导航跳转绕过前置校验：按顺序校验，失败时回跳并提示
    const requiredSteps = isPassiveIngestStorage(formData.storage_type) ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
    for (const step of requiredSteps) {
      if (!validateStep(step)) {
        setCurrentStep(step);
        toast?.show({
          message: `请先完成步骤${step}中的必填项`,
          type: ToastType.warning,
        });
        return;
      }
    }

    if (isApiInterfaceStorage(formData.storage_type)) {
      // 被动接入：无需预览文件，确认后即可发布
    } else if (formData.storage_type === "governance_platform") {
      if (loadingPreview) {
        toast?.show({
          message: "预览加载中，请稍后再试",
          type: ToastType.warning,
        });
        return;
      }
      if (!Array.isArray(allPreviewFiles) || allPreviewFiles.length === 0) {
        const baseMessage = governancePreviewError || "暂无文件或连接失败，请检查连接配置";
        setGovernancePreviewError(baseMessage);
        toast?.show({
          message: `${baseMessage}。当前场景仅可保存草稿，不能启用`,
          type: ToastType.error,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const currentConfig = { ...(formData.connection_config || {}) };
      const selectedPreviewPath = isNetworkStorage(formData.storage_type)
        ? String(currentConfig.preview_path || previewCurrentPath || "")
            .trim()
            .replace(/^\/+|\/+$/g, "")
        : "";
      const withEffectiveScanRoot = { ...currentConfig };
      if (formData.storage_type === "sftp" || formData.storage_type === "ftp") {
        const baseRemotePath = String(currentConfig.remote_path || "").trim() || "/";
        const normalizedBase = baseRemotePath.replace(/\/+$/g, "") || "/";
        const effectiveScanRoot = selectedPreviewPath
          ? `${normalizedBase}/${selectedPreviewPath}`.replace(/\/+/g, "/")
          : normalizedBase;
        withEffectiveScanRoot.scan_root_path = effectiveScanRoot.startsWith("/")
          ? effectiveScanRoot
          : `/${effectiveScanRoot}`;
      }
      const connectionConfig = {
        ...withEffectiveScanRoot,
        ...(isNetworkStorage(formData.storage_type) ? { preview_path: previewCurrentPath || "" } : {}),
        uploaded_files: formData.storage_type === "client" ? uploadedFiles : formData.connection_config?.uploaded_files,
        // 初始质量评分本期不展示：为兼容后端字段/存量逻辑，保持默认值写入
        initial_quality_score: 60,
        selected_data_items: formData.selected_data_items || [],
        publish_now: true,
      };
      if (formData.storage_type === "client" && !formData.connection_config?.server_path && tempDataSourceId) {
        connectionConfig.server_path = `data-sources/${tempDataSourceId}`;
      }

      if (!isEditMode && tempDataSourceId) {
        const saveData = {
          ...formData,
          is_temporary: false,
          category: inferCategoryByDataStructure(formData.data_structure),
          data_structure: formData.data_structure || "media",
          connection_config: connectionConfig,
        };
        await onSave({ ...saveData, id: tempDataSourceId });
      } else {
        const saveData = {
          ...formData,
          is_temporary: false,
          category: inferCategoryByDataStructure(formData.data_structure),
          data_structure: formData.data_structure || "media",
          connection_config: connectionConfig,
        };
        await onSave(saveData);
      }
      setTempDataSourceId(null);
      toast?.show({
        message: "已提交，后台正在处理文件，可返回数据源列表查看状态",
        type: ToastType.success,
      });
    } catch (error) {
      console.error("Failed to save data source:", error);
      toast?.show({
        message: extractErrorMessage(error, "保存失败，请稍后重试"),
        type: ToastType.error,
      });
    } finally {
      setSaving(false);
    }
  };

  // 步骤5：选中项 Set<relative_path>
  const step5SelectedSet = React.useMemo(() => {
    const items = formData.selected_data_items || [];
    return new Set(
      items.map((i) => (typeof i === "object" && i !== null && "relative_path" in i ? i.relative_path : String(i)))
    );
  }, [formData.selected_data_items]);

  const handleStep5ToggleFile = (file) => {
    const path = file.relative_path || file.name;
    const next = formData.selected_data_items || [];
    const key = (i) => (typeof i === "object" && i !== null && "relative_path" in i ? i.relative_path : String(i));
    const has = next.some((i) => key(i) === path);
    if (has) {
      handleFieldChange("selected_data_items", next.filter((i) => key(i) !== path));
    } else {
      handleFieldChange("selected_data_items", [...next, { relative_path: path, type: "file" }]);
    }
  };

  const handleStep5SelectAll = () => {
    const next = step5AllFiles.map((f) => ({ relative_path: f.relative_path || f.name, type: "file" }));
    handleFieldChange("selected_data_items", next);
  };

  const handleStep5DeselectAll = () => {
    handleFieldChange("selected_data_items", []);
  };

  const handleStep5PageChange = (page) => {
    const start = (page - 1) * step5PageSize;
    setStep5Files(step5AllFiles.slice(start, start + step5PageSize));
    setStep5Page(page);
  };

  // 获取当前文件过滤规则（优先 connection_config，缺失时按 data_structure 生成）
  const getCurrentFileFilter = () => {
    const config = formData.connection_config || {};
    if (config.file_filter) {
      return config.file_filter;
    }
    if (formData.data_structure) {
      return getDefaultFileFilterByDataStructure(formData.data_structure);
    }
    if (isEditMode && dataSource?.file_filter) {
      return dataSource.file_filter;
    }
    return "";
  };

  // 按分类分组存储类型
  const storageTypesByCategory = STORAGE_TYPES.reduce((acc, type) => {
    if (!acc[type.category]) {
      acc[type.category] = [];
    }
    acc[type.category].push(type);
    return acc;
  }, {});

  // 渲染步骤导航（右侧纵向）
  const renderStepNavigation = () => {
    const currentPos = getVisibleStepPosition(formData.storage_type, currentStep);

    return (
      <div className={rootClass.elem("steps").mod({ vertical: true }).toClassName()}>
        {visibleWizardSteps.map((step, index) => {
          const visibleIndex = index + 1;
          const isActive = currentStep === step.wizardStep;
          const isCompleted = currentPos > visibleIndex;

          return (
            <div
              key={step.wizardStep}
              className={rootClass
                .elem("step")
                .mod({ active: isActive, completed: isCompleted, clickable: true })
                .toClassName()}
              onClick={() => {
                setCurrentStep(step.wizardStep);
              }}
              style={{ cursor: "pointer" }}
            >
              <div className={rootClass.elem("step-content-wrapper")}>
                <div className={rootClass.elem("step-number")}>{visibleIndex}</div>
                <div className={rootClass.elem("step-info")}>
                  <div className={rootClass.elem("step-title")}>{step.title}</div>
                  <div className={rootClass.elem("step-index")}>
                    {visibleIndex}/{totalVisibleSteps}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // 渲染步骤1：基本信息
  const renderStep1 = () => {
    return (
      <div className={rootClass.elem("step-form")}>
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
              {errors.name && <div className={rootClass.elem("error-message")}>{errors.name}</div>}
            </div>

            <div className={rootClass.elem("form-group").mod({ half: true })}>
              <label className={rootClass.elem("form-label")}>数据源编号</label>
              <Input
                type="text"
                value={formData.code}
                onChange={(e) => handleFieldChange("code", e.target.value)}
                placeholder="系统自动生成，可编辑"
              />
              <div className={rootClass.elem("form-hint")}>系统自动生成，可编辑</div>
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
            2. 数据结构与文件过滤规则
          </Typography>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>
              数据结构 <span className={rootClass.elem("required")}>*</span>
            </label>
            <div className={rootClass.elem("select-wrapper")}>
              <Select
                value={formData.data_structure}
                onChange={(value) => {
                  dataStructureManualRef.current = true;
                  fileFilterManualRef.current = false;
                  handleFieldChange("data_structure", value);
                }}
                options={DATA_STRUCTURE_OPTIONS}
                placeholder="请选择数据结构"
              />
            </div>
            {errors.data_structure && <div className={rootClass.elem("error-message")}>{errors.data_structure}</div>}
          </div>

          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>文件过滤规则</label>
            <Input
              type="text"
              value={getCurrentFileFilter()}
              onChange={(e) => handleConnectionConfigChange("file_filter", e.target.value)}
              placeholder="例如：*.jpg,*.png 或 *.txt"
            />
            <div className={rootClass.elem("form-hint")}>
              与数据结构联动生成默认值，支持手工编辑
            </div>
          </div>
        </div>

      </div>
    );
  };

  // 渲染步骤2：存储类型选择
  const renderStep2 = () => {
    return (
      <div className={rootClass.elem("step-form")}>
        <div className={rootClass.elem("storage-types")}>
          {Object.entries(storageTypesByCategory)
            .sort(([categoryA], [categoryB]) => {
              const indexA = STORAGE_CATEGORY_ORDER.indexOf(categoryA);
              const indexB = STORAGE_CATEGORY_ORDER.indexOf(categoryB);
              const rankA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
              const rankB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;
              return rankA - rankB;
            })
            .map(([category, types]) => (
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
        {errors.storage_type && <div className={rootClass.elem("error-message")}>{errors.storage_type}</div>}
      </div>
    );
  };

  // 渲染步骤3：连接配置
  const renderStep3 = () => {
    const config = formData.connection_config || {};

    return (
      <div className={rootClass.elem("step-form")}>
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
              {errors.server_path && <div className={rootClass.elem("error-message")}>{errors.server_path}</div>}
              <div className={rootClass.elem("form-hint")}>在下方目录浏览器中进入目录，路径会自动同步到此处</div>
            </div>

            {/* 目录浏览器 */}
            {browsingPath !== undefined && (
              <div className={rootClass.elem("directory-browser")}>
                <div className={rootClass.elem("browser-header")}>
                  <Typography variant="body2">当前路径: {browsingPath || "(根目录)"}</Typography>
                  {browsingPath && (
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => {
                        const parentPath = browsingPath.split("/").slice(0, -1).join("/");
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
              </div>
            )}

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
              {errors.endpoint && <div className={rootClass.elem("error-message")}>{errors.endpoint}</div>}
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
                {errors.access_key && <div className={rootClass.elem("error-message")}>{errors.access_key}</div>}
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
                {errors.secret_key && <div className={rootClass.elem("error-message")}>{errors.secret_key}</div>}
              </div>
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>是否使用 SSL（secure）</label>
              <div className={rootClass.elem("select-wrapper")}>
                <Select
                  value={config.secure === true}
                  onChange={(value) => handleConnectionConfigChange("secure", value === true)}
                  options={BOOLEAN_OPTIONS}
                  placeholder="默认否（false）"
                />
              </div>
              <div className={rootClass.elem("form-hint")}>默认 false；若 MinIO 走 HTTPS 请设置为 true</div>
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
              {errors.bucket_name && <div className={rootClass.elem("error-message")}>{errors.bucket_name}</div>}
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>Prefix / Folder Path（可选）</label>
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
                {errors.host && <div className={rootClass.elem("error-message")}>{errors.host}</div>}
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
              {errors.username && <div className={rootClass.elem("error-message")}>{errors.username}</div>}
            </div>

            {/* 认证方式选择 */}
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                认证方式 <span className={rootClass.elem("required")}>*</span>
              </label>
              <div style={{ display: "flex", gap: 24, marginTop: 4 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="sftp_auth_method"
                    checked={config.auth_method !== "private_key"}
                    onChange={() => {
                      setFormData((prev) => ({
                        ...prev,
                        connection_config: {
                          ...prev.connection_config,
                          auth_method: "password",
                          private_key: "",
                          private_key_filename: "",
                          private_key_passphrase: "",
                        },
                      }));
                    }}
                  />
                  密码
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="sftp_auth_method"
                    checked={config.auth_method === "private_key"}
                    onChange={() => {
                      setFormData((prev) => ({
                        ...prev,
                        connection_config: { ...prev.connection_config, auth_method: "private_key", password: "" },
                      }));
                    }}
                  />
                  私钥
                </label>
              </div>
            </div>

            {config.auth_method !== "private_key" ? (
              <div className={rootClass.elem("form-group")}>
                <label className={rootClass.elem("form-label")}>
                  密码 <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="password"
                  value={config.password || ""}
                  onChange={(e) => handleConnectionConfigChange("password", e.target.value)}
                  placeholder="Password"
                />
                {errors.auth && <div className={rootClass.elem("error-message")}>{errors.auth}</div>}
              </div>
            ) : (
              <div className={rootClass.elem("form-group")}>
                <label className={rootClass.elem("form-label")}>
                  私钥内容（PEM）<span className={rootClass.elem("required")}>*</span>
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <input
                    type="file"
                    accept=".pem,.key,.ppk,.txt,*/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      handleSftpKeyFileUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <Typography variant="body2" className={rootClass.elem("form-hint")} style={{ margin: 0 }}>
                    {config.private_key_filename ? `已上传: ${config.private_key_filename}` : "可上传身份认证文件（可选）"}
                  </Typography>
                </div>
                <textarea
                  value={config.private_key || ""}
                  onChange={(e) => handleConnectionConfigChange("private_key", e.target.value)}
                  placeholder={"-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----"}
                  rows={6}
                  style={{
                    width: "100%",
                    padding: "8px",
                    fontFamily: "monospace",
                    fontSize: 12,
                    border: "1px solid #d9d9d9",
                    borderRadius: 4,
                    resize: "vertical",
                    boxSizing: "border-box",
                  }}
                />
                {errors.auth && <div className={rootClass.elem("error-message")}>{errors.auth}</div>}
                <div className={rootClass.elem("form-group")} style={{ marginTop: 8 }}>
                  <label className={rootClass.elem("form-label")}>私钥口令（可选）</label>
                  <Input
                    type="password"
                    value={config.private_key_passphrase || ""}
                    onChange={(e) => handleConnectionConfigChange("private_key_passphrase", e.target.value)}
                    placeholder="Passphrase (optional)"
                  />
                </div>
                <div className={rootClass.elem("form-hint")}>
                  粘贴 SSH 私钥完整内容，支持 RSA / ECDSA / Ed25519。阿里云等服务器禁用密码认证时请使用此方式。
                </div>
              </div>
            )}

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
              {errors.remote_path && <div className={rootClass.elem("error-message")}>{errors.remote_path}</div>}
            </div>
          </div>
        )}

        {formData.storage_type === "ftp" && (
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
                {errors.host && <div className={rootClass.elem("error-message")}>{errors.host}</div>}
              </div>

              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>端口</label>
                <Input
                  type="number"
                  value={config.port || "21"}
                  onChange={(e) => handleConnectionConfigChange("port", e.target.value)}
                  placeholder="21"
                />
              </div>
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>用户名</label>
              <Input
                type="text"
                value={config.username || ""}
                onChange={(e) => handleConnectionConfigChange("username", e.target.value)}
                placeholder="Username（匿名登录可留空）"
              />
            </div>

            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>密码</label>
              <Input
                type="password"
                value={config.password || ""}
                onChange={(e) => handleConnectionConfigChange("password", e.target.value)}
                placeholder="Password（匿名登录可留空）"
              />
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
              {errors.remote_path && <div className={rootClass.elem("error-message")}>{errors.remote_path}</div>}
            </div>
          </div>
        )}

        {formData.storage_type === "api_interface" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("checkbox-label")}>
                <input
                  type="checkbox"
                  checked={coerceHasPreannotation(config)}
                  onChange={(e) => handleConnectionConfigChange("has_preannotation", e.target.checked)}
                  className={rootClass.elem("checkbox")}
                />
                <span>包含预标注信息</span>
              </label>
              <div className={rootClass.elem("form-hint")}>
                关闭时仅推送原始数据（tasks 中只需 data 字段）；开启后需选择预标注格式与标注模板类型
              </div>
            </div>
            {coerceHasPreannotation(config) && (
              <>
                <div className={rootClass.elem("form-group")}>
                  <label className={rootClass.elem("form-label")}>
                    预标注格式 <span className={rootClass.elem("required")}>*</span>
                  </label>
                  <div className={rootClass.elem("select-wrapper")}>
                    <Select
                      value={config.preannotation_format || "native_json"}
                      onChange={(value) => handleConnectionConfigChange("preannotation_format", value)}
                      options={PREANNOTATION_FORMAT_OPTIONS}
                      placeholder="请选择预标注格式"
                    />
                  </div>
                  <div className={rootClass.elem("form-hint")}>
                    原生 JSON 格式下，范例中的 result 结构随标注模板类型变化；COCO/YOLO/VOC 需先转换为平台任务 JSON
                  </div>
                  {errors.preannotation_format && (
                    <div className={rootClass.elem("error-message")}>{errors.preannotation_format}</div>
                  )}
                </div>
                {(config.preannotation_format || "native_json") === "native_json" && (
                  <div className={rootClass.elem("form-group")}>
                    <label className={rootClass.elem("form-label")}>
                      标注模板类型 <span className={rootClass.elem("required")}>*</span>
                    </label>
                    <div className={rootClass.elem("select-wrapper")}>
                      <Select
                        value={config.annotation_template || "object_detection"}
                        onChange={(value) => handleConnectionConfigChange("annotation_template", value)}
                        options={ANNOTATION_TEMPLATE_OPTIONS}
                        placeholder="请选择标注模板类型"
                      />
                    </div>
                    <div className={rootClass.elem("form-hint")}>
                      定义预标注对应的标注任务类型（如边界框对应目标检测、多边形对应语义分割）
                    </div>
                    {errors.annotation_template && (
                      <div className={rootClass.elem("error-message")}>{errors.annotation_template}</div>
                    )}
                  </div>
                )}
              </>
            )}
            <div className={rootClass.elem("step-section")}>
              <Typography variant="h5" className={rootClass.elem("section-title")}>
                上报数据 API 范例预览
              </Typography>
              {loadingApiExample ? (
                <div className={rootClass.elem("loading-state")}>加载范例中...</div>
              ) : (
                <pre className={rootClass.elem("code-preview")} style={{ maxHeight: 320, overflow: "auto" }}>
                  {JSON.stringify(apiExampleBody || { tasks: [] }, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        {formData.storage_type === "governance_platform" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                网址 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={config.api_url || "http://203.83.234.27:8098/data-service/api/zlyj"}
                onChange={(e) => handleConnectionConfigChange("api_url", e.target.value)}
                placeholder="http://203.83.234.27:8098/data-service/api/zlyj"
              />
              {errors.api_url && <div className={rootClass.elem("error-message")}>{errors.api_url}</div>}
            </div>
            <div className={rootClass.elem("form-row")}>
              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>
                  开始日期 <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="date"
                  value={config.start_time || getGovernanceDefaultRange().start_time}
                  onChange={(e) => handleConnectionConfigChange("start_time", e.target.value)}
                />
                {errors.start_time && <div className={rootClass.elem("error-message")}>{errors.start_time}</div>}
              </div>
              <div className={rootClass.elem("form-group").mod({ half: true })}>
                <label className={rootClass.elem("form-label")}>
                  结束日期 <span className={rootClass.elem("required")}>*</span>
                </label>
                <Input
                  type="date"
                  value={config.last_time || getGovernanceDefaultRange().last_time}
                  onChange={(e) => handleConnectionConfigChange("last_time", e.target.value)}
                />
                {errors.last_time && <div className={rootClass.elem("error-message")}>{errors.last_time}</div>}
              </div>
            </div>
            <div className={rootClass.elem("form-group")} style={{ display: "flex", gap: 8 }}>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  const start = new Date(yesterday);
                  start.setMonth(start.getMonth() - 1);
                  handleConnectionConfigChange("start_time", formatDateToYmd(start));
                  handleConnectionConfigChange("last_time", formatDateToYmd(yesterday));
                }}
              >
                最近1个月
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  const start = new Date(yesterday);
                  start.setMonth(start.getMonth() - 6);
                  handleConnectionConfigChange("start_time", formatDateToYmd(start));
                  handleConnectionConfigChange("last_time", formatDateToYmd(yesterday));
                }}
              >
                最近半年
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  const start = new Date(yesterday);
                  start.setMonth(start.getMonth() - 12);
                  handleConnectionConfigChange("start_time", formatDateToYmd(start));
                  handleConnectionConfigChange("last_time", formatDateToYmd(yesterday));
                }}
              >
                最近1年
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  const start = new Date(yesterday);
                  start.setDate(start.getDate() - 7);
                  handleConnectionConfigChange("start_time", formatDateToYmd(start));
                  handleConnectionConfigChange("last_time", formatDateToYmd(yesterday));
                }}
              >
                最近1周
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  const ymd = formatDateToYmd(yesterday);
                  handleConnectionConfigChange("start_time", ymd);
                  handleConnectionConfigChange("last_time", ymd);
                }}
              >
                最近1天
              </Button>
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                每次请求条数（size） <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="number"
                min={1}
                max={100}
                value={config.size || 100}
                onChange={(e) =>
                  handleConnectionConfigChange("size", Math.min(100, Math.max(1, Number(e.target.value) || 100)))
                }
              />
              <div className={rootClass.elem("form-hint")}>页码由后台从1开始递增遍历，无需手工配置</div>
              {errors.size && <div className={rootClass.elem("error-message")}>{errors.size}</div>}
            </div>
          </div>
        )}

        {formData.storage_type === "client" && (
          <div className={rootClass.elem("connection-form")}>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>
                上传地址 <span className={rootClass.elem("required")}>*</span>
              </label>
              <Input
                type="text"
                value={formData.connection_config?.server_path || (tempDataSourceId ? `data-sources/${tempDataSourceId}` : "") || ""}
                readOnly
                placeholder={isEditMode ? "数据源的上传地址" : "上传文件后将自动生成唯一上传地址"}
              />
              <div className={rootClass.elem("form-hint")}>
                每个数据源拥有唯一的上传地址，根目录与服务器文件存储根目录一致。格式：data-sources/{"{数据源ID}"}
              </div>
            </div>
            
            <div className={rootClass.elem("upload-area").mod({ dragOver: isDragOver, uploading: uploading })} 
                 ref={dropzoneRef}
                 onDragOver={(e) => {
                   e.preventDefault();
                   e.stopPropagation();
                   if (!uploading) {
                     setIsDragOver(true);
                   }
                 }}
                 onDragLeave={(e) => {
                   e.preventDefault();
                   e.stopPropagation();
                   setIsDragOver(false);
                 }}
                 onDrop={(e) => {
                   e.preventDefault();
                   e.stopPropagation();
                   setIsDragOver(false);
                   if (!uploading) {
                     handleFileDrop(e.dataTransfer.files);
                   }
                 }}
                 onClick={() => {
                   if (!uploading) {
                     fileInputRef.current?.click();
                   }
                 }}>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: "none" }}
                disabled={uploading}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0 && !uploading) {
                    handleFileSelect(Array.from(e.target.files));
                  }
                }}
              />
              {uploading ? (
                <>
                  <div className={rootClass.elem("upload-loading")}>上传中...</div>
                  <Typography variant="body2" className={rootClass.elem("form-hint")}>
                    请稍候，文件正在上传到服务器
                  </Typography>
                </>
              ) : (
                <>
                  <IconFileUpload height="64" className={rootClass.elem("upload-icon")} />
                  <Typography variant="body1" className={rootClass.elem("upload-text")}>
                    在此处拖放文件
                    <br />
                    或点击浏览
                  </Typography>
                  <Typography variant="body2" className={rootClass.elem("form-hint")}>
                    支持多文件上传，文件将立即上传到服务器，上传完成后在步骤4中预览
                  </Typography>
                </>
              )}
            </div>
            
            {/* 上传错误提示 */}
            {uploadErrors.length > 0 && (
              <div className={rootClass.elem("upload-errors")}>
                {uploadErrors.map((error, index) => (
                  <div key={index} className={rootClass.elem("error-message")}>
                    {error}
                  </div>
                ))}
              </div>
            )}

            {/* 已上传文件列表 */}
            {uploadedFiles.length > 0 && (
              <div className={rootClass.elem("uploaded-files")}>
                <Typography variant="body2" className={rootClass.elem("uploaded-files-title")}>
                  已上传文件 ({uploadedFiles.length})
                </Typography>
                <div className={rootClass.elem("uploaded-files-list")}>
                  {uploadedFiles.map((file, index) => (
                    <div key={index} className={rootClass.elem("uploaded-file-item")}>
                      <span className={rootClass.elem("uploaded-file-name")}>{file.name}</span>
                      <span className={rootClass.elem("uploaded-file-size")}>
                        {formatFileSize(file.size)}
                      </span>
                      <Button
                        variant="ghost"
                        size="small"
                        onClick={() => handleRemoveFile(index)}
                        className={rootClass.elem("remove-file-btn")}
                      >
                        删除
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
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
    if (isApiInterfaceStorage(formData.storage_type)) {
      const pushUrl = pushInfo?.url || buildApiInterfacePushUrl();
      return (
        <div className={rootClass.elem("step-form")}>
          <div className={rootClass.elem("step-section")}>
            <Typography variant="h5" className={rootClass.elem("section-title")}>
              1. 数据推送接口（被动接收）
            </Typography>
            <Typography variant="body2" style={{ marginBottom: 8 }}>
              外部系统通过 HTTP POST 向平台推送数据，无需预览或选择远端文件。
            </Typography>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>请求方法</label>
              <Input type="text" value="POST" readOnly />
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>URL 地址</label>
              <Input type="text" value={pushUrl} readOnly />
            </div>
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>RESTful 请求范例</label>
              <pre className={rootClass.elem("code-preview")} style={{ maxHeight: 360, overflow: "auto" }}>
                {buildApiInterfacePushExampleText()}
              </pre>
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  navigator.clipboard?.writeText(buildApiInterfacePushExampleText());
                  toast?.show({ message: "已复制推送范例", type: ToastType.success });
                }}
              >
                复制推送范例
              </Button>
            </div>
            {!isEditMode && !tempDataSourceId && (
              <Typography variant="body2" className={rootClass.elem("form-hint")}>
                保存草稿或创建后将固定接入令牌；当前展示为预生成令牌，创建后仍有效。
              </Typography>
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
                  我已确认以上信息无误，并知晓如何通过 HTTP POST 推送数据。{" "}
                  <span className={rootClass.elem("required")}>*</span>
                </span>
              </label>
              {errors.confirmed && <div className={rootClass.elem("error-message")}>{errors.confirmed}</div>}
              {errors.ingest_token && <div className={rootClass.elem("error-message")}>{errors.ingest_token}</div>}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className={rootClass.elem("step-form")}>
        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            1. 数据文件预览
          </Typography>

          {formData.storage_type === "governance_platform" && (
            <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
              <Button variant="ghost" size="small" onClick={() => loadPreview(null)} disabled={loadingPreview}>
                {loadingPreview ? "搜索中..." : "搜索预览"}
              </Button>
              {governancePreviewError && (
                <Typography variant="body2" style={{ color: "#d93025" }}>
                  {governancePreviewError}
                </Typography>
              )}
            </div>
          )}

          {/* 本地存储/MinIO/SFTP/FTP：下钻时显示当前路径与「返回上级」 */}
          {(formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp") && (previewCurrentPath !== null && previewCurrentPath !== undefined) && (
            <div className={rootClass.elem("preview-breadcrumb")} style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
              <Typography variant="body2">当前路径: {previewCurrentPath || formData.connection_config?.server_path || "（根目录）"}</Typography>
              <Button variant="ghost" size="small" onClick={handlePreviewBack}>
                返回上级
              </Button>
            </div>
          )}

          {loadingPreview ? (
            <div className={rootClass.elem("loading-state")}>加载中...</div>
          ) : displayedFiles.length > 0 ? (
            <div className={rootClass.elem("preview-table-wrapper")} onScroll={handlePreviewScroll}>
              <div className={rootClass.elem("preview-table")}>
                <table>
                  <thead>
                    <tr>
                      <th>文件名</th>
                      <th>文件类型</th>
                      <th>大小</th>
                      <th>最后修改时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedFiles.map((file, index) => (
                      <tr
                        key={index}
                        onClick={
                          file.isDirectory && (formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp")
                            ? () => {
                                const base = (previewCurrentPath ?? formData.connection_config?.server_path) || "";
                                const subpath = file.relative_path || (base ? `${base}/${file.name}` : file.name);
                                loadPreview(subpath);
                              }
                            : undefined
                        }
                        style={file.isDirectory && (formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp") ? { cursor: "pointer" } : undefined}
                        title={file.isDirectory && (formData.storage_type === "local" || formData.storage_type === "minio" || formData.storage_type === "sftp" || formData.storage_type === "ftp") ? "点击进入文件夹" : undefined}
                      >
                        <td>
                          {file.isDirectory ? "📁" : "📄"} {file.name}
                        </td>
                        <td>{file.isDirectory ? "目录" : file.file_type || file.type || "-"}</td>
                        <td>{file.isDirectory ? "-" : formatFileSize(file.size)}</td>
                        <td>{formatDate(file.last_modified)}</td>
                        <td>
                          {!file.isDirectory &&
                            (formData.storage_type === "local" ||
                              formData.storage_type === "minio" ||
                              formData.storage_type === "sftp" ||
                              formData.storage_type === "ftp" ||
                              formData.storage_type === "client" ||
                              formData.storage_type === "governance_platform") && (
                            <Button variant="ghost" size="small" onClick={(e) => { e.stopPropagation(); handlePreviewFile(file); }}>
                              预览
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {loadingMore && <div className={rootClass.elem("loading-more")}>加载更多...</div>}
              {!hasMore && displayedFiles.length > 0 && (
                <div className={rootClass.elem("no-more")}>已显示全部 {allPreviewFiles.length} 条记录</div>
              )}
            </div>
          ) : (
            <div className={rootClass.elem("empty-state")}>
              <Typography variant="body2">
                {formData.storage_type === "client"
                  ? "暂无文件，请在步骤3中上传文件"
                  : "暂无文件或连接失败，请检查连接配置"}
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
                我已确认以上信息无误，并授权访问此数据源。 <span className={rootClass.elem("required")}>*</span>
              </span>
            </label>
            {errors.confirmed && <div className={rootClass.elem("error-message")}>{errors.confirmed}</div>}
          </div>
        </div>
      </div>
    );
  };

  // 渲染步骤5：数据源文件选择
  const renderStep5 = () => {
    if (isPassiveIngestStorage(formData.storage_type)) {
      const title =
        formData.storage_type === "api_interface" ? "数据接口接入发布说明" : "数据治理平台发布说明";
      const description =
        formData.storage_type === "api_interface"
          ? "该模式无需手动文件选择。确认创建后数据源即进入待推送状态，外部系统可按上方 HTTP POST 范例上报数据。"
          : "该模式无需手动文件选择。点击“确认并创建”后系统将异步启动分页拉取任务，并自动同步数据源文件记录。";
      return (
        <div className={rootClass.elem("step-form")}>
          <div className={rootClass.elem("step-section")}>
            <Typography variant="h5" className={rootClass.elem("section-title")}>
              {title}
            </Typography>
            <Typography variant="body2">{description}</Typography>
          </div>
        </div>
      );
    }

    const totalPages = Math.max(1, Math.ceil(step5Total / step5PageSize));
    const isAllSelected =
      step5AllFiles.length > 0 && step5AllFiles.every((f) => step5SelectedSet.has(f.relative_path || f.name));

    return (
      <div className={rootClass.elem("step-form")}>
        <div className={rootClass.elem("step-section")}>
          <Typography variant="h5" className={rootClass.elem("section-title")}>
            文件选择
          </Typography>
          <div className={rootClass.elem("form-group")}>
            <div className={rootClass.elem("step5-toolbar")} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <Button variant="ghost" size="small" onClick={handleStep5SelectAll} disabled={step5AllFiles.length === 0}>
                全选
              </Button>
              <Button variant="ghost" size="small" onClick={handleStep5DeselectAll}>
                取消全选
              </Button>
              <Typography variant="body2" className={rootClass.elem("form-hint")} style={{ margin: 0 }}>
                已选 {step5SelectedSet.size} 项
              </Typography>
            </div>

            {loadingStep5 ? (
              <div className={rootClass.elem("loading-state")}>加载中...</div>
            ) : step5Files.length > 0 ? (
              <>
                <div className={rootClass.elem("preview-table-wrapper")} style={{ maxHeight: 320, overflow: "auto" }}>
                  <div className={rootClass.elem("preview-table")}>
                    <table>
                      <thead>
                        <tr>
                          <th style={{ width: 40 }}>
                            <input
                              type="checkbox"
                              checked={isAllSelected}
                              onChange={() => (isAllSelected ? handleStep5DeselectAll() : handleStep5SelectAll())}
                            />
                          </th>
                          <th>文件名</th>
                          <th>文件类型</th>
                          <th>大小</th>
                          <th>最后修改时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {step5Files.map((file, index) => {
                          const path = file.relative_path || file.name;
                          const selected = step5SelectedSet.has(path);
                          return (
                            <tr key={path + index}>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => handleStep5ToggleFile(file)}
                                />
                              </td>
                              <td>{file.name}</td>
                              <td>{file.file_type || file.type || "-"}</td>
                              <td>{formatFileSize(file.size)}</td>
                              <td>{formatDate(file.last_modified)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                {totalPages > 1 && (
                  <div className={rootClass.elem("step5-pagination")} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => handleStep5PageChange(step5Page - 1)}
                      disabled={step5Page <= 1}
                    >
                      上一页
                    </Button>
                    <Typography variant="body2">
                      {step5Page} / {totalPages}（共 {step5Total} 条）
                    </Typography>
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => handleStep5PageChange(step5Page + 1)}
                      disabled={step5Page >= totalPages}
                    >
                      下一页
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <div className={rootClass.elem("empty-state")}>
                <Typography variant="body2">
                  {step5BlockedHint || "暂无文件，请先在步骤4确认数据源可访问"}
                </Typography>
              </div>
            )}
            {errors.selected_folder && (
              <div className={rootClass.elem("error-message")}>{errors.selected_folder}</div>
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
      case 5:
        return renderStep5();
      default:
        return null;
    }
  };

  if (!open) {
    return null;
  }

  return (
    <div className={rootClass.mod({ open, embedded: true }).toClassName()}>
      <div className={rootClass.elem("container").toClassName()}>
        <div className={rootClass.elem("main-wrapper").toClassName()}>
          {/* 左侧主要内容区域 */}
          <div className={rootClass.elem("main-content").toClassName()}>
            <div className={rootClass.elem("header").toClassName()}>
              <div className={rootClass.elem("title").toClassName()}>{isEditMode ? "编辑数据源" : "新建数据源"}</div>
            </div>

            {/* 步骤内容 */}
            <div className={rootClass.elem("step-content").toClassName()}>
              <div className={rootClass.elem("step-header").toClassName()}>
                <Typography variant="h4" className={rootClass.elem("step-header-title")}>
                  步骤{currentVisiblePosition}/{totalVisibleSteps}：{currentStepMeta?.title || ""}
                </Typography>
                <Typography variant="body2" className={rootClass.elem("step-description")}>
                  {currentStep === 1 && "完成数据源基础信息录入，明确数据源定位（*为必填项）"}
                  {currentStep === 2 && "选择数据源所在的存储位置类型（*为必填项）"}
                  {currentStep === 3 &&
                    (isApiInterfaceStorage(formData.storage_type)
                      ? "配置是否包含预标注并预览上报 API 范例（开启预标注时 * 为必填项）"
                      : "配置所选存储类型的连接凭证与路径，确保平台能访问数据（*为必填项）")}
                  {currentStep === 4 &&
                    (isApiInterfaceStorage(formData.storage_type)
                      ? "确认数据源并复制 HTTP POST 数据推送范例（*为必填项）"
                      : "预览可访问的数据文件列表，并最终确认创建（*为必填项）")}
                  {currentStep === 5 &&
                    (isPassiveIngestStorage(formData.storage_type)
                      ? "确认数据源配置并完成创建"
                      : "选择要纳入数据源的文件（可选，不选则启用时扫描全部匹配文件）")}
                </Typography>
              </div>

              {renderCurrentStep()}
            </div>

            {/* 底部按钮 */}
            <div className={rootClass.elem("footer").toClassName()}>
              <Button onClick={handlePrev} disabled={saving || currentStep === 1} look="outlined">
                上一步
              </Button>
              <Button
                onClick={handleSaveDraft}
                disabled={saving}
                look="outlined"
                className={rootClass.elem("save-draft-btn")}
              >
                保存草稿
              </Button>
              {currentStep < maxWizardStep ? (
                <Button variant="primary" onClick={handleNext} disabled={saving}>
                  下一步
                </Button>
              ) : (
                <Button variant="primary" onClick={handleSave} disabled={saving}>
                  {saving ? "保存中..." : "确认并创建"}
                </Button>
              )}
            </div>
          </div>

          {/* 右侧固定侧边栏 */}
          <div className={rootClass.elem("sidebar").toClassName()}>
            {/* 返回数据源列表按钮 */}
            <div className={rootClass.elem("sidebar-header").toClassName()}>
              <Button onClick={handleClose} look="outlined" size="small" className={rootClass.elem("back-btn")}>
                返回数据源列表
              </Button>
            </div>

            {/* 纵向步骤指示器 */}
            {renderStepNavigation()}
          </div>
        </div>
      </div>
    </div>
  );
};
