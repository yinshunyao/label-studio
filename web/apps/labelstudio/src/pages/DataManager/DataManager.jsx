import { Button, buttonVariant, ToastContext, ToastType } from "@humansignal/ui";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { generatePath, useHistory, useLocation } from "react-router";
import { Link, NavLink } from "react-router-dom";
import { Spinner } from "../../components";
import { modal } from "../../components/Modal/Modal";
import { Space } from "../../components/Space/Space";
import { useAPI } from "../../providers/ApiProvider";
import { useProject } from "../../providers/ProjectProvider";
import { useContextProps, useParams } from "../../providers/RoutesProvider";
import { addCrumb, deleteCrumb } from "../../services/breadrumbs";
import { cn } from "../../utils/bem";
import { isDefined } from "../../utils/helpers";
import { ImportModal } from "../CreateProject/Import/ImportModal";
import { ExportPage } from "../ExportPage/ExportPage";
import { APIConfig } from "./api-config";

import "./DataManager.scss";

const loadDependencies = () => [import("@humansignal/datamanager"), import("@humansignal/editor")];

const initializeDataManager = async (root, props, params) => {
  if (!window.LabelStudio) throw Error("Label Studio Frontend doesn't exist on the page");
  if (!root && root.dataset.dmInitialized) return;

  root.dataset.dmInitialized = true;

  const { ...settings } = root.dataset;

  // 获取用户角色
  const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
  const isAnnotator = userRole === "annotator" || userRole === "AN";
  const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
  const isReviewer = userRole === "reviewer";

  // 检查URL参数，确定界面模式
  const urlParams = new URLSearchParams(window.location.search);
  const isQualityCheckMode = urlParams.get("quality_check") === "1";
  const isViewMode = urlParams.get("view") === "1";
  const isReviewMode = urlParams.get("review") === "1";

  // 根据URL参数或角色配置工具栏
  // 对于标注员、质检员、审核员：隐藏导入/导出，添加显示标注框，添加角色相关按钮
  // 对于其他角色：保持默认配置
  let toolbarConfig =
    "actions columns filters ordering progress-stats label-button loading-possum error-box | refresh import-button export-button density-toggle grid-size view-toggle";
  let defaultViewType = "list"; // 默认列表视图

  // 如果URL参数指定了模式，优先使用URL参数
  if (isViewMode) {
    // 查看模式：不展示「标注所有任务」「标注显示任务」(label-button) 等操作，仅保留列表与显示标注框
    defaultViewType = "list";
    toolbarConfig =
      "actions columns filters ordering progress-stats loading-possum error-box | refresh show-annotations-toggle density-toggle grid-size view-toggle";
  } else if (isQualityCheckMode) {
    // 质检模式：显示标注框、全部通过、全部驳回
    // 进入页面默认是列表模式，采用紧凑模式
    defaultViewType = "list";
    // 设置默认密度为紧凑模式（使用质检模式专用的存储key）
    const DENSITY_STORAGE_KEY = "dm:table:density";
    const DENSITY_QC_STORAGE_KEY = "dm:table:density:quality-check";
    const DENSITY_COMPACT = "compact";
    // 在质检模式下，优先使用质检模式专用的密度设置，如果没有则设置为紧凑模式
    const savedQcDensity = localStorage.getItem(DENSITY_QC_STORAGE_KEY);
    if (!savedQcDensity) {
      localStorage.setItem(DENSITY_QC_STORAGE_KEY, DENSITY_COMPACT);
      // 同时设置通用key，确保密度组件能读取到
      localStorage.setItem(DENSITY_STORAGE_KEY, DENSITY_COMPACT);
    } else {
      // 如果已有保存的质检模式密度设置，使用它
      localStorage.setItem(DENSITY_STORAGE_KEY, savedQcDensity);
    }
    toolbarConfig =
      "actions columns filters ordering progress-stats label-button loading-possum error-box | refresh show-annotations-toggle approve-all-button reject-all-button density-toggle grid-size view-toggle";
  } else if (isAnnotator || isQualityInspector || isReviewer) {
    // 隐藏导入/导出，添加显示标注框和角色相关按钮
    defaultViewType = "grid"; // 默认卡片视图

    if (isAnnotator) {
      // 标注员：显示标注框、全部标注、全部撤销
      toolbarConfig =
        "actions columns filters ordering progress-stats label-button loading-possum error-box | refresh show-annotations-toggle annotate-all-button revoke-all-button density-toggle grid-size view-toggle";
    } else if (isQualityInspector) {
      // 质检员：显示标注框、全部通过、全部驳回
      toolbarConfig =
        "actions columns filters ordering progress-stats label-button loading-possum error-box | refresh show-annotations-toggle approve-all-button reject-all-button density-toggle grid-size view-toggle";
    } else {
      // 审核员：只显示标注框
      toolbarConfig =
        "actions columns filters ordering progress-stats label-button loading-possum error-box | refresh show-annotations-toggle density-toggle grid-size view-toggle";
    }
  }

  // 获取显示标注框设置（默认true）
  const getShowAnnotationsSetting = () => {
    const saved = localStorage.getItem("dm:show-annotations");
    return saved !== null ? saved === "true" : true;
  };

  const dmConfig = {
    root,
    projectId: params.id,
    apiGateway: `${window.APP_SETTINGS.hostname}/api/dm`,
    apiVersion: 2,
    project: params.project,
    polling: window.APP_SETTINGS?.polling,
    // 对于标注员、质检员、审核员，根据用户设置显示预览
    showPreviews:
      isAnnotator || isQualityInspector || isReviewer || isQualityCheckMode ? getShowAnnotationsSetting() : false,
    apiEndpoints: APIConfig.endpoints,
    interfaces: {
      // 对于标注员、质检员、审核员，或质检模式，隐藏导入/导出
      import: !(isAnnotator || isQualityInspector || isReviewer || isQualityCheckMode),
      export: !(isAnnotator || isQualityInspector || isReviewer || isQualityCheckMode),
      backButton: false,
      labelingHeader: false,
      autoAnnotation: params.autoAnnotation,
    },
    toolbar: toolbarConfig,
    labelStudio: {
      keymap: window.APP_SETTINGS.editor_keymap,
    },
    ...props,
    ...settings,
  };

  // 设置默认视图类型
  if (defaultViewType === "grid") {
    dmConfig.defaultViewType = "grid";
  }

  return new window.DataManager(dmConfig);
};

const buildLink = (path, params) => {
  return generatePath(`/projects/:id${path}`, params);
};

export const DataManagerPage = ({ ...props }) => {
  const dependencies = useMemo(loadDependencies, []);
  const toast = useContext(ToastContext);
  const root = useRef();
  const params = useParams();
  const history = useHistory();
  const location = useLocation();
  const api = useAPI();
  const { project } = useProject();
  const setContextProps = useContextProps();
  const [crashed, setCrashed] = useState(false);
  const [loading, setLoading] = useState(!window.DataManager || !window.LabelStudio);
  const dataManagerRef = useRef();
  const projectId = project?.id;

  // 检查URL参数
  const searchParams = useMemo(() => {
    return new URLSearchParams(location.search);
  }, [location.search]);

  const isQualityCheck = searchParams.get("quality_check") === "1";

  const init = useCallback(async () => {
    if (!window.LabelStudio) return;
    if (!window.DataManager) return;
    if (!root.current) return;
    if (!project?.id) return;
    if (dataManagerRef.current) return;

    const mlBackends = await api.callApi("mlBackends", {
      params: { project: project.id },
    });

    const interactiveBacked = (mlBackends ?? []).find(({ is_interactive }) => is_interactive);

    const dataManager = (dataManagerRef.current =
      dataManagerRef.current ??
      (await initializeDataManager(root.current, props, {
        ...params,
        project,
        autoAnnotation: isDefined(interactiveBacked),
        isQualityCheck: isQualityCheck,
      })));

    Object.assign(window, { dataManager });

    dataManager.on("crash", (details) => {
      const error = details?.error;
      const isMissingTaskError = error?.startsWith("Task ID:");
      const isMissingProjectError = error?.startsWith("Project ID:");

      if (isMissingTaskError || isMissingProjectError) {
        const message = `The ${
          isMissingTaskError ? "task" : "project"
        } you are trying to access does not exist or is no longer available.`;

        toast.show({
          message,
          type: ToastType.error,
          duration: 10000,
        });
      }

      if (isMissingTaskError) {
        history.push(buildLink("", { id: params?.id ?? project?.id }));
      } else if (isMissingProjectError) {
        history.push("/projects");
      }
    });

    dataManager.on("settingsClicked", () => {
      history.push(buildLink("/settings/labeling", { id: params?.id ?? project?.id }));
    });

    dataManager.on("importClicked", () => {
      history.push(buildLink("/data/import", { id: params?.id ?? project?.id }));
    });

    // Navigate to Storage Settings and auto-open Add Source Storage modal
    dataManager.on("openSourceStorageModal", () => {
      history.push(buildLink("/settings/storage?open=source", { id: params?.id ?? project?.id }));
    });

    dataManager.on("exportClicked", () => {
      history.push(buildLink("/data/export", { id: params?.id ?? project?.id }));
    });

    dataManager.on("error", (response) => {
      api.handleError(response);
    });

    dataManager.on("toast", ({ message, type }) => {
      toast.show({ message, type });
    });

    dataManager.on("navigate", (route) => {
      const target = route.replace(/^projects/, "");

      if (target) history.push(buildLink(target, { id: params?.id ?? project?.id }));
      else history.push("/projects");
    });

    if (interactiveBacked) {
      dataManager.on("lsf:regionFinishedDrawing", (reg, group) => {
        const { lsf, task, currentAnnotation: annotation } = dataManager.lsf;
        const ids = group.map((r) => r.cleanId);
        const result = annotation.serializeAnnotation().filter((res) => ids.includes(res.id));

        const suggestionsRequest = api.callApi("mlInteractive", {
          params: { pk: interactiveBacked.id },
          body: {
            task: task.id,
            context: { result },
          },
        });

        // we'll check that we are processing the same task
        const wrappedRequest = new Promise(async (resolve, reject) => {
          const response = await suggestionsRequest;

          // right now task might be an old task,
          // so in order to get a current one we need to get it from lsf
          if (task.id === dataManager.lsf.task.id) {
            resolve(response);
          } else {
            reject();
          }
        });

        lsf.loadSuggestions(wrappedRequest, (response) => {
          if (response.data) {
            return response.data.result;
          }

          return null;
        });
      });
    }

    setContextProps({ dmRef: dataManager });

    // 设置默认视图类型（对于标注员、质检员、审核员）
    const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
    const isAnnotator = userRole === "annotator" || userRole === "AN";
    const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
    const isReviewer = userRole === "reviewer";
    const urlParams = new URLSearchParams(window.location.search);
    const isQualityCheckMode = urlParams.get("quality_check") === "1";

    if ((isAnnotator || isQualityInspector || isReviewer || isQualityCheckMode) && dataManager.store?.viewsStore) {
      // 等待视图创建后设置默认类型
      const setDefaultViewType = () => {
        const currentView = dataManager.store.viewsStore.selected;
        if (currentView) {
          // 质检模式：设置为列表模式
          if (isQualityCheckMode && currentView.type === "grid") {
            currentView.setType("list");
            // 确保密度设置为紧凑模式
            const DENSITY_STORAGE_KEY = "dm:table:density";
            const DENSITY_QC_STORAGE_KEY = "dm:table:density:quality-check";
            const DENSITY_COMPACT = "compact";
            // 读取质检模式专用的密度设置，如果没有则使用紧凑模式
            const savedQcDensity = localStorage.getItem(DENSITY_QC_STORAGE_KEY) || DENSITY_COMPACT;
            localStorage.setItem(DENSITY_STORAGE_KEY, savedQcDensity);
            // 触发密度变化事件，让组件更新
            window.dispatchEvent(new CustomEvent("dm:density:changed", { detail: savedQcDensity }));
          } else if (!isQualityCheckMode && currentView.type === "list") {
            // 其他角色：设置为卡片视图
            currentView.setType("grid");
          }
        } else if (dataManager.store.viewsStore.views.length > 0) {
          // 如果还没有选中视图，等待一下再试
          setTimeout(setDefaultViewType, 100);
        }
      };

      // 监听视图加载完成
      dataManager.on("viewLoaded", () => {
        setTimeout(setDefaultViewType, 100);
      });

      // 立即尝试设置
      setTimeout(setDefaultViewType, 200);
    }

    // 监听显示标注框设置变化，更新DataManager的showPreviews
    const handleShowAnnotationsChange = (e) => {
      if (dataManager) {
        dataManager.showPreviews = e.detail;
        // 触发store更新，让组件重新渲染
        if (dataManager.store?.currentView?.dataStore) {
          dataManager.store.currentView.dataStore.reload();
        }
      }
    };

    window.addEventListener("dm:show-annotations:changed", handleShowAnnotationsChange);

    return () => {
      window.removeEventListener("dm:show-annotations:changed", handleShowAnnotationsChange);
    };
  }, [projectId]);

  const destroyDM = useCallback(() => {
    if (dataManagerRef.current) {
      dataManagerRef.current.destroy();
      dataManagerRef.current = null;
    }
  }, []);

  useEffect(() => {
    Promise.all(dependencies)
      .then(() => setLoading(false))
      .then(init);
  }, [init]);

  useEffect(() => {
    // destroy the data manager when the component is unmounted
    return () => destroyDM();
  }, []);

  return crashed ? (
    <div className={cn("crash").toClassName()}>
      <div className={cn("crash").elem("info").toClassName()}>项目已删除或尚未创建</div>

      <Button to="/projects" aria-label="返回项目">
        返回项目
      </Button>
    </div>
  ) : (
    <>
      {loading && (
        <div className="flex-1 absolute inset-0 flex items-center justify-center">
          <Spinner size={64} />
        </div>
      )}
      {/* Allow this to exist before the DataManager is initialized as the async app.fetchData call eventually calls startLabeling, and that requires the root element to exist */}
      <div ref={root} className={cn("datamanager").toClassName()} />
    </>
  );
};

DataManagerPage.path = "/data";
DataManagerPage.pages = {
  ExportPage,
  ImportModal,
};
DataManagerPage.context = ({ dmRef }) => {
  const { project } = useProject();
  const [mode, setMode] = useState(dmRef?.mode ?? "explorer");
  const api = useAPI();
  const toast = useContext(ToastContext);
  const history = useHistory();
  const [submitting, setSubmitting] = useState(false);

  // 获取用户角色（公共设计第5条：设置按钮仅管理员和超级管理员可见）
  const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
  const isAdminOrSuperAdmin = userRole === "admin" || userRole === "super_admin";
  const links = useMemo(() => {
    const base = {};
    if (isAdminOrSuperAdmin) base["/settings"] = "设置";
    return base;
  }, [isAdminOrSuperAdmin]);

  // 判断是否是标注员
  const isAnnotator = userRole === "annotator" || userRole === "AN";

  // 判断项目状态是否是标注中或整改中
  const projectState = project?.state || project?.current_state;
  const canSubmitQualityCheck =
    isAnnotator &&
    (projectState === "IN_PROGRESS" ||
      projectState === "ANNOTATING" ||
      projectState === "ANNOTATION_IN_PROGRESS" ||
      projectState === "标注中" ||
      projectState === "CORRECTION" ||
      projectState === "整改中");

  // 处理提交质检
  const handleSubmitQualityCheck = async () => {
    if (!project?.id || submitting) return;

    setSubmitting(true);
    try {
      await api.callApi(`tasks-center/${project.id}/submit-quality-check`, {
        method: "POST",
      });
      toast.show({
        message: "提交质检成功",
        type: ToastType.success,
      });
      // 刷新页面或返回任务中心
      window.location.reload();
    } catch (error) {
      console.error("提交质检失败:", error);
      toast.show({
        message: error?.error || "提交质检失败",
        type: ToastType.error,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updateCrumbs = (currentMode) => {
    const isExplorer = currentMode === "explorer";

    // 根据角色或URL参数确定标题
    const urlParams = new URLSearchParams(window.location.search);
    const isQualityCheckMode = urlParams.get("quality_check") === "1";
    const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
    const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
    const title = isQualityCheckMode || isQualityInspector ? "质检" : "标注";

    if (isExplorer) {
      deleteCrumb("dm-crumb");
    } else {
      addCrumb({
        key: "dm-crumb",
        title: title,
      });
    }
  };

  const showLabelingInstruction = (currentMode) => {
    const isLabelStream = currentMode === "labelstream";
    const { expert_instruction, show_instruction } = project;

    if (isLabelStream && show_instruction && expert_instruction) {
      // 根据角色或URL参数确定标题
      const urlParams = new URLSearchParams(window.location.search);
      const isQualityCheckMode = urlParams.get("quality_check") === "1";
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isQualityInspector =
        userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
      const title = isQualityCheckMode || isQualityInspector ? "质检说明" : "标注说明";

      modal({
        title: title,
        body: <div dangerouslySetInnerHTML={{ __html: expert_instruction }} />,
        style: { width: 680 },
        closeOnClickOutside: false,
      });
    }
  };

  const onDMModeChanged = (currentMode) => {
    setMode(currentMode);
    updateCrumbs(currentMode);
    showLabelingInstruction(currentMode);
  };

  useEffect(() => {
    if (dmRef) {
      dmRef.on("modeChanged", onDMModeChanged);
    }

    return () => {
      dmRef?.off?.("modeChanged", onDMModeChanged);
    };
  }, [dmRef, project]);

  return project && project.id ? (
    <Space size="small">
      {project.expert_instruction && mode !== "explorer" && (
        <Button
          size="small"
          look="outlined"
          onClick={() => {
            modal({
              title: "说明",
              closeOnClickOutside: false,
              body: () => (
                <div
                  dangerouslySetInnerHTML={{
                    __html: project.expert_instruction,
                  }}
                />
              ),
            });
          }}
        >
          说明
        </Button>
      )}

      {canSubmitQualityCheck && (
        <Button size="small" variant="primary" onClick={handleSubmitQualityCheck} disabled={submitting}>
          {submitting ? "提交中..." : "提交质检"}
        </Button>
      )}

      {Object.entries(links).map(([path, label]) => (
        <Link
          key={path}
          tag={NavLink}
          className={buttonVariant({ size: "small", look: "outlined" })}
          to={`/projects/${project.id}${path}`}
          data-external
        >
          {label}
        </Link>
      ))}
    </Space>
  ) : null;
};
