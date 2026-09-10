import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { generatePath, matchPath, useHistory, useLocation } from "react-router";
import { getPages } from "../pages";
import { setBreadcrumbs, useBreadcrumbControls } from "../services/breadrumbs";
import { pageSetToRoutes } from "../utils/routeHelpers";
import { useAppStore } from "./AppStoreProvider";
import { useConfig } from "./ConfigProvider";

// 菜单配置 - 与 Menubar.jsx getFullMenuConfig 一致；侧栏「数据源管理」「标注成果数据集管理」为一级直达项
const DIRECT_MENU_GROUP_KEYS = new Set(["dataAssets", "hqDataset"]);

const getMenuConfig = () => [
  {
    key: "templateManagement",
    title: "模板管理",
    children: [
      { title: "标注模板管理", path: "/annotation-templates", page: "AnnotationTemplateManagementPage" },
      { title: "模型模板管理", path: "/model-templates", page: "ModelTemplateManagementPage" },
    ],
  },
  {
    key: "tasksCenter",
    title: "任务管理",
    children: [
      { title: "模型服务管理", path: "/model-services", page: "ModelServicesPage" },
      { title: "任务中心", path: "/tasks-center", page: "TasksCenterPage" },
    ],
  },
  {
    key: "dataAssets",
    title: "数据源管理",
    path: "/data-sources",
    children: [
      { title: "数据源管理", path: "/data-sources", page: "DataSourcesPage" },
      { title: "业务场景管理", path: "/business-scenarios", page: "BusinessScenariosPage" },
    ],
  },
  {
    key: "hqDataset",
    title: "标注成果数据集管理",
    path: "/hq-dataset",
    children: [
      { title: "数据集库", path: "/hq-dataset", page: "HQDatasetPage" },
      // 临时隐藏“数据使用申请管理”菜单
      // { title: "数据使用申请管理", path: "/data-usage-requests", page: "DataUsageRequestsPage" },
    ],
  },
  {
    key: "systemSettings",
    title: "系统设置",
    children: [
      { title: "角色管理", path: "/roles", page: "RoleManagementPage" },
      { title: "用户管理", path: "/user-management", page: "UserManagementPage" },
    ],
  },
];

// 根据路径查找与侧栏选中项一致的页面标题（单段；子功能页可追加「 | 功能项」）
const getBreadcrumbTitle = (path, originalTitle, store) => {
  // 如果原始标题已经包含"|"，说明已经格式化过了，直接返回
  if (originalTitle && typeof originalTitle === "string" && originalTitle.includes(" | ")) {
    return originalTitle;
  }

  // 如果是项目页面（从任务中心跳转过来的），显示为"任务管理 > 任务中心 > 任务名称"
  const projectMatch = path.match(/^\/projects\/(\d+)(\/.*)?$/);
  if (projectMatch) {
    const projectId = projectMatch[1];
    // 尝试从 store 获取项目信息
    const project = store?.project;
    if (project && project.id === +projectId && project.title) {
      // 获取用户角色和URL参数
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const urlParams = new URLSearchParams(window.location.search);
      const isQualityCheckMode = urlParams.get("quality_check") === "1";
      const isLabelingMode = urlParams.get("labeling") === "1";

      // 根据角色或URL参数确定功能项标题
      let actionTitle = null;
      if (isQualityCheckMode) {
        // URL参数优先：质检模式
        actionTitle = "质检";
      } else if (userRole === "annotator" || userRole === "AN") {
        actionTitle = "标注";
      } else if (userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc") {
        actionTitle = "质检";
      } else if (userRole === "reviewer") {
        actionTitle = "查看";
      } else if (userRole === "admin" || userRole === "general_admin" || userRole === "super_admin") {
        actionTitle = "查看";
      }

      // 如果路径是/data（文件列表视图），显示功能项标题
      const isDataView = path.includes("/data");
      if (isDataView && actionTitle) {
        // 标注/质检模式下（labeling=1）显示「XXX / 标注所有」或「XXX / 质检所有」
        if (isLabelingMode) {
          return `任务管理 > 任务中心 > ${project.title} / ${actionTitle}所有`;
        }
        return `任务管理 > 任务中心 > ${project.title}${actionTitle}`;
      }

      // 检查是否有功能项标题（如"标注"）
      // 如果originalTitle与项目标题不同，且不是"项目"，则可能是功能项标题
      if (originalTitle && originalTitle !== project.title && originalTitle !== "项目") {
        return `任务管理 > 任务中心 > ${project.title} | ${originalTitle}`;
      }
      return `任务管理 > 任务中心 > ${project.title}`;
    }
    // 如果 store 中没有项目信息，返回原始标题（可能是项目名称）
    return originalTitle ? `任务管理 > 任务中心 > ${originalTitle}` : originalTitle;
  }

  const MENU_CONFIG = getMenuConfig();

  // 遍历菜单配置，找到匹配当前路径的菜单项；提示栏为单段文案，与侧栏当前选中项名称一致
  for (const group of MENU_CONFIG) {
    for (const child of group.children) {
      // 精确匹配或前缀匹配（确保匹配完整路径段）
      if (
        path === child.path ||
        (path.startsWith(child.path) && (path[child.path.length] === undefined || path[child.path.length] === "/"))
      ) {
        const isDirect = group.key && DIRECT_MENU_GROUP_KEYS.has(group.key);
        const menuTitle = isDirect ? group.title : child.title;

        // 检查 originalTitle 是否与当前路由页标题不同（可能为子功能页，如「任务配置」）
        if (originalTitle && originalTitle !== child.title && originalTitle.trim() !== "") {
          const commonActionTitles = ["任务配置", "配置任务", "创建任务", "标注", "质检", "审核", "任务统计"];
          const isActionTitle = commonActionTitles.some((action) => originalTitle.includes(action));

          if (isActionTitle || originalTitle !== group.title) {
            return `${menuTitle} | ${originalTitle}`;
          }
        }
        return menuTitle;
      }
    }
  }

  // 如果没有找到匹配的菜单项，返回原始标题
  return originalTitle;
};

export const RoutesContext = createContext();

const findMacthingComponents = (path, routesMap, parentPath = "") => {
  const result = [];

  const match =
    path === "/"
      ? routesMap.at(0)
      : routesMap
          .filter((route) => {
            const isRoot = route.path === "/";
            const matchingPath = `${parentPath}${route.path}`;
            return matchPath(path, { path: matchingPath, exact: isRoot });
          })
          .sort((a, b) => `${parentPath}${b.path}`.length - `${parentPath}${a.path}`.length)[0];

  if (match) {
    const routePath = `${parentPath}${match.path}`;

    result.push({ ...match, path: routePath });

    if (match.routes) {
      result.push(...findMacthingComponents(path, match.routes, routePath));
    }
  }

  return result;
};

// 将 useFixedLocation 移到 RoutesProvider 之前，避免初始化错误
export const useFixedLocation = () => {
  const location = useLocation();

  location;

  const result = useMemo(() => {
    return location.location ?? location;
  }, [location]);

  return result;
};

export const RoutesProvider = ({ children }) => {
  const history = useHistory();
  const location = useFixedLocation();
  const config = useConfig();
  const { store } = useAppStore();
  const breadcrumbs = useBreadcrumbControls();
  const [currentContext, setCurrentContext] = useState(null);
  const [currentContextProps, setCurrentContextProps] = useState(null);

  const routesMap = useMemo(() => {
    const Pages = getPages();
    console.log("[RoutesProvider] Initializing routes...");
    console.log("[RoutesProvider] Pages:", Pages);
    console.log("[RoutesProvider] Pages length:", Pages?.length);
    console.log("[RoutesProvider] config:", config);
    console.log("[RoutesProvider] store:", store);

    const routes = pageSetToRoutes(Pages, { config, store });
    console.log("[RoutesProvider] routesMap:", routes);
    console.log("[RoutesProvider] routesMap length:", routes?.length);

    if (!routes || routes.length === 0) {
      console.error("[RoutesProvider] WARNING: routesMap is empty! This will cause blank page.");
    }

    return routes;
  }, [location, config, store, history]);

  const routesChain = useMemo(() => {
    return findMacthingComponents(location.pathname, routesMap);
  }, [location, routesMap]);

  const lastRoute = useMemo(() => {
    return routesChain.filter((r) => !r.modal).slice(-1)[0];
  }, [routesChain]);

  const [currentPath, setCurrentPath] = useState(lastRoute?.path);

  const contextValue = useMemo(
    () => ({
      routesMap,
      breadcrumbs,
      currentContext,
      setContextProps: setCurrentContextProps,
      path: currentPath,
      findComponent: (path) => findMacthingComponents(path, routesMap),
    }),
    [breadcrumbs, routesMap, currentContext, currentPath, setCurrentContext],
  );

  useEffect(() => {
    const ContextComponent = lastRoute?.context;

    setCurrentContext({
      component: ContextComponent ?? null,
      props: currentContextProps,
    });

    setCurrentPath(lastRoute?.path);

    try {
      // 检查是否是项目页面
      const isProjectPage = location.pathname.match(/^\/projects\/(\d+)(\/.*)?$/);

      const crumbs = routesChain
        .map((route, index, array) => {
          const params = matchPath(location.pathname, { path: route.path });
          const path = generatePath(route.path, params.params);
          const originalTitle = route.title instanceof Function ? route.title() : route.title;
          const isLastItem = index === array.length - 1;

          // 如果是项目页面，过滤掉"项目"和项目标题这两级
          if (isProjectPage) {
            // 过滤掉"项目"这一级
            if (originalTitle === "项目") {
              return null;
            }
            // 过滤掉项目标题（store.project?.title）这一级
            const project = store?.project;
            if (project && originalTitle === project.title) {
              return null;
            }
          }

          // 只对最后一项（当前页面）应用与侧栏一致的页面标题（必要时追加「 | 功能项」）
          // 使用 location.pathname 而不是 route.path 来匹配，确保匹配当前实际路径
          const title = isLastItem ? getBreadcrumbTitle(location.pathname, originalTitle, store) : originalTitle;
          const key = route.component?.displayName ?? route.key ?? path;

          return { path, title, key };
        })
        .filter((c) => !!c && !!c.title);

      setBreadcrumbs(crumbs);
    } catch (err) {
      console.log(err);
    }
  }, [location, routesMap, currentContextProps, routesChain, lastRoute, store?.project]);

  return <RoutesContext.Provider value={contextValue}>{children}</RoutesContext.Provider>;
};

export const useRoutesMap = () => {
  return useContext(RoutesContext)?.routesMap ?? [];
};

export const useFindRouteComponent = () => {
  return useContext(RoutesContext)?.findComponent ?? (() => null);
};

export const useBreadcrumbs = () => {
  return useBreadcrumbControls();
};

export const useCurrentPath = () => {
  return useContext(RoutesContext)?.path;
};

export const useParams = () => {
  const location = useFixedLocation();
  const currentPath = useCurrentPath();

  const match = useMemo(() => {
    const parsedLocation = location.search
      .replace(/^\?/, "")
      .split("&")
      .map((pair) => {
        const [key, value] = pair.split("=").map((p) => decodeURIComponent(p));
        return [key, value];
      });

    const search = Object.fromEntries(parsedLocation);

    const urlParams = matchPath(location.pathname, currentPath ?? "");

    return { ...search, ...(urlParams?.params ?? {}) };
  }, [location, currentPath]);

  return match ?? {};
};

export const useContextComponent = () => {
  const ctx = useContext(RoutesContext);
  const { component: ContextComponent, props: contextProps } = ctx?.currentContext ?? {};

  return { ContextComponent, contextProps };
};

export const useContextProps = () => {
  const setProps = useContext(RoutesContext).setContextProps;
  return useMemo(() => setProps, [setProps]);
};
