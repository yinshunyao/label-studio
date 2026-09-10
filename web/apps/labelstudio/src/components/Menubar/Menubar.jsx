import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory } from "react-router";
import { StaticContent } from "../../app/StaticContent/StaticContent";
import {
  IconPersonInCircle,
  IconTerminal,
  IconDoor,
  IconClipboardCheck,
  IconDatasets,
  IconStar,
  IconGear,
  IconCloudCustom,
  IconConfig,
  IconUserEdit,
  IconUserAdd,
  IconModels,
} from "@humansignal/icons";
import { Userpic, DropdownTrigger } from "@humansignal/ui";
import { useConfig } from "../../providers/ConfigProvider";
import { useContextComponent, useFixedLocation } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { isDefined } from "../../utils/helpers";
import { getUserMenuPermissions } from "../../utils/rolePermissions";
import { getDingoLogoutHref, navigateLogout } from "../../utils/dingoUrl";
import { Breadcrumbs } from "../Breadcrumbs/Breadcrumbs";
import { Menu } from "../Menu/Menu";
import { VersionNotifier, VersionProvider } from "../VersionNotifier/VersionNotifier";
import { setPageTitle } from "@humansignal/core/hooks/usePageTitle";
import "./Menubar.scss";
import "./MenuContent.scss";
import "./MenuSidebar.scss";
import { pages } from "@humansignal/app-common";
import { getProductMarkUrl, getProductName, showProductMark } from "../../utils/productIdentity";

export const MenubarContext = createContext();

const LeftContextMenu = ({ className }) => (
  <StaticContent id="context-menu-left" className={className}>
    {(template) => <Breadcrumbs />}
  </StaticContent>
);

const RightContextMenu = ({ className, ...props }) => {
  const { ContextComponent, contextProps } = useContextComponent();

  return ContextComponent ? (
    <div className={className}>
      <ContextComponent {...props} {...(contextProps ?? {})} />
    </div>
  ) : (
    <StaticContent id="context-menu-right" className={className} />
  );
};

// 菜单配置 - 两级菜单结构（图标在组件内部创建）
// 系统设置仅对管理员(admin)和超级管理员(super_admin)可见；项目管理员不可见
const getFullMenuConfig = () => [
  {
    title: "模板管理",
    key: "templateManagement",
    icon: IconConfig,
    children: [
      {
        key: "annotationTemplates",
        title: "标注模板管理",
        path: "/annotation-templates",
        page: "AnnotationTemplateManagementPage",
        icon: IconConfig,
      },
      {
        key: "modelTemplates",
        title: "模型模板管理",
        path: "/model-templates",
        page: "ModelTemplateManagementPage",
        icon: IconModels,
      },
    ],
  },
  {
    title: "任务管理",
    key: "tasksCenter",
    icon: IconClipboardCheck,
    children: [
      {
        key: "modelServices",
        title: "模型服务管理",
        path: "/model-services",
        page: "ModelServicesPage",
        icon: IconModels,
      },
      { key: "tasksCenterHome", title: "任务中心", path: "/tasks-center", page: "TasksCenterPage", icon: IconTerminal },
    ],
  },
  {
    title: "数据源管理",
    key: "dataAssets",
    path: "/data-sources",
    icon: IconDatasets,
    children: [
      { title: "数据源管理", path: "/data-sources", page: "DataSourcesPage", icon: IconCloudCustom },
      // 数据集管理菜单隐藏
      // { title: "数据集管理", path: "/datasets", page: "DatasetsPage", icon: IconFolderOpen },
    ],
  },
  {
    title: "标注成果数据集管理",
    key: "hqDataset",
    path: "/hq-dataset",
    icon: IconStar,
    children: [
      { title: "数据集库", path: "/hq-dataset", page: "HQDatasetPage", icon: IconStar },
      // 临时隐藏“数据使用申请管理”菜单
      // { title: "数据使用申请管理", path: "/data-usage-requests", page: "DataUsageRequestsPage", icon: IconDocument },
    ],
  },
  {
    title: "系统设置",
    key: "systemSettings",
    icon: IconGear,
    children: [
      { title: "角色管理", path: "/roles", page: "RoleManagementPage", icon: IconUserEdit },
      { title: "用户管理", path: "/user-management", page: "UserManagementPage", icon: IconUserAdd },
    ],
  },
];

export const Menubar = ({ enabled, defaultOpened, defaultPinned, children, onSidebarToggle, onSidebarPin }) => {
  const menuDropdownRef = useRef();
  const useMenuRef = useRef();
  const hoverTimeoutRef = useRef(null);
  const { user, isLoading } = useAuth();
  const location = useFixedLocation();
  const history = useHistory();

  const config = useConfig();
  // 恢复侧边栏展开/收起功能
  const isProjectPage = location.pathname.match(/^\/projects\/\d+\//);
  const defaultSidebarOpened = isProjectPage ? false : defaultOpened !== false;
  const [sidebarOpened, setSidebarOpened] = useState(defaultSidebarOpened);
  const [PageContext, setPageContext] = useState({
    Component: null,
    props: {},
  });

  // 根据用户角色过滤菜单
  // 用户未加载或无 role_code 时展示完整菜单，避免左侧菜单树为空
  const menuPermissions = useMemo(() => getUserMenuPermissions(user?.role_code), [user?.role_code]);
  const MENU_CONFIG = useMemo(() => {
    const full = getFullMenuConfig();
    const hasRole = user != null && user?.role_code != null && String(user.role_code).trim() !== "";
    if (!hasRole) return full;
    return full
      .map((group) => {
        const filteredChildren = group.children.filter((child) => {
          if (child.key === "annotationTemplates" || child.key === "modelTemplates") {
            return menuPermissions.templateManagement;
          }
          if (child.key === "modelServices") return menuPermissions.modelServices;
          return true;
        });
        return { ...group, children: filteredChildren };
      })
      .filter((group) => {
        if (group.children.length === 0) return false;
        if (group.key === "templateManagement") return menuPermissions.templateManagement;
        if (group.key === "tasksCenter") return menuPermissions.tasksCenter;
        if (group.key === "dataAssets") return menuPermissions.dataAssets;
        if (group.key === "hqDataset") return menuPermissions.hqDataset;
        if (group.key === "systemSettings") return menuPermissions.systemSettings;
        return false;
      });
  }, [user, menuPermissions.tasksCenter, menuPermissions.dataAssets, menuPermissions.hqDataset, menuPermissions.systemSettings, menuPermissions.modelServices, menuPermissions.templateManagement]);
  const directMenuGroupKeys = useMemo(() => new Set(["dataAssets", "hqDataset"]), []);
  const isDirectMenuGroup = useCallback((group) => directMenuGroupKeys.has(group.key), [directMenuGroupKeys]);

  const menubarClass = cn("menu-header");
  const menubarContext = menubarClass.elem("context");
  const sidebarClass = cn("sidebar");
  const contentClass = cn("content-wrapper");
  const contextItem = menubarClass.elem("context-item");
  const showNewsletterDot = !isDefined(user?.allow_newsletters);
  const userDisplayName = useMemo(() => {
    if (!user) return "用户";
    const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
    return fullName || user.username || user.email || "用户";
  }, [user]);
  const userRoleName = useMemo(() => {
    const roleMap = {
      admin: "管理员",
      general_admin: "项目管理员",
      super_admin: "超级管理员",
      annotator: "标注员",
      quality_inspector: "质检员",
      quality_checker: "质检员",
      qc: "质检员",
      reviewer: "审核员",
      external: "外部用户",
      other: "用户",
    };
    return user?.role_name || user?.role?.name || roleMap[user?.role_code] || roleMap[user?.role] || "用户";
  }, [user]);

  // 侧边栏展开/收起切换
  const sidebarToggle = useCallback(() => {
    const newOpened = !sidebarOpened;
    setSidebarOpened(newOpened);
    if (onSidebarToggle) {
      onSidebarToggle(newOpened);
    }
  }, [sidebarOpened, onSidebarToggle]);

  const providerValue = useMemo(
    () => ({
      PageContext,

      setContext(ctx) {
        setTimeout(() => {
          setPageContext({
            ...PageContext,
            Component: ctx,
          });
        });
      },

      setProps(props) {
        setTimeout(() => {
          setPageContext({
            ...PageContext,
            props,
          });
        });
      },

      contextIsSet(ctx) {
        return PageContext.Component === ctx;
      },
    }),
    [PageContext],
  );

  useEffect(() => {
    useMenuRef?.current?.close();
  }, [location]);

  // 清理 timeout
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  // 根据当前路径确定展开的菜单组
  const [expandedGroups, setExpandedGroups] = useState(() => {
    const path = location.pathname;
    const expanded = new Set();
    MENU_CONFIG.forEach((group, index) => {
      if (group.children.some((item) => path.startsWith(item.path))) {
        expanded.add(index);
      }
    });
    return expanded;
  });

  // 当路径变化时，自动展开对应的菜单组，同时关闭其他菜单组
  useEffect(() => {
    const path = location.pathname;
    setExpandedGroups(() => {
      const next = new Set();
      // 找到当前路径对应的菜单组并展开
      MENU_CONFIG.forEach((group, index) => {
        if (group.children.some((item) => path.startsWith(item.path))) {
          next.add(index);
        }
      });
      return next;
    });
  }, [location.pathname, MENU_CONFIG]);

  const toggleGroup = useCallback((index) => {
    setExpandedGroups((prev) => {
      const next = new Set();
      if (!prev.has(index)) {
        next.add(index);
      }
      return next;
    });
  }, []);

  if (!enabled) {
    return <>{children}</>;
  }

  // 获取当前页面的面包屑路径
  const getBreadcrumbPath = useCallback(() => {
    const path = location.pathname;
    for (const group of MENU_CONFIG) {
      if (isDirectMenuGroup(group) && group.path && path.startsWith(group.path)) {
        return group.title;
      }
      for (const item of group.children) {
        if (path.startsWith(item.path)) {
          return `${group.title} > ${item.title}`;
        }
      }
    }
    return "";
  }, [location.pathname, MENU_CONFIG, isDirectMenuGroup]);

  // 获取当前菜单项信息（包括标题和图标）
  const getCurrentMenuItemInfo = useCallback(() => {
    const path = location.pathname;
    for (const group of MENU_CONFIG) {
      if (isDirectMenuGroup(group) && group.path && path.startsWith(group.path)) {
        return {
          title: group.title,
          icon: group.icon,
          parent: group.title,
        };
      }
      for (const item of group.children) {
        if (path.startsWith(item.path)) {
          return {
            title: item.title,
            icon: group.icon,
            parent: group.title,
          };
        }
      }
    }
    return null;
  }, [location.pathname, MENU_CONFIG, isDirectMenuGroup]);

  // 根据当前菜单项更新页面标题
  useEffect(() => {
    const menuItemInfo = getCurrentMenuItemInfo();
    if (menuItemInfo) {
      // Format: menu name | product name
      setPageTitle(menuItemInfo.title, true);
    } else {
      setPageTitle(getProductName(), false);
    }
  }, [location.pathname, getCurrentMenuItemInfo]);

  // 悬停弹出菜单的状态
  const [hoveredGroupIndex, setHoveredGroupIndex] = useState(null);
  const [popupPosition, setPopupPosition] = useState({ top: 0, left: 0 });

  // 处理品牌区域点击，回到首页（任务中心）
  const handleBrandClick = useCallback(() => {
    history.push("/tasks-center");
  }, [history]);

  return (
    <div className={contentClass}>
      {/* 左侧菜单侧边栏，从最顶部开始，占据整个左边 */}
      <div className={sidebarClass.mod({ opened: sidebarOpened, closed: !sidebarOpened }).toClassName()}>
        <div
          className={menubarClass.elem("logo-text-container")}
          onClick={handleBrandClick}
          style={{ cursor: "pointer" }}
        >
          {showProductMark() && (
            <img
              className={menubarClass.elem("logo-mark").toClassName()}
              src={getProductMarkUrl()}
              alt={getProductName()}
            />
          )}
          <div className={menubarClass.elem("logo-text-wrapper")}>
            <span className={menubarClass.elem("logo-text").mod({ line: "first" }).toClassName()}>
              {getProductName()}
            </span>
          </div>
        </div>
        <div className={sidebarClass.elem("menu").toClassName()}>
          {sidebarOpened ? (
            <Menu>
              {MENU_CONFIG.map((group, groupIndex) => (
                isDirectMenuGroup(group) ? (
                  <Menu.Item
                    key={groupIndex}
                    to={group.path}
                    icon={group.icon ? <group.icon /> : undefined}
                  >
                    {group.title}
                  </Menu.Item>
                ) : (
                  <Menu.GroupItem
                    key={groupIndex}
                    title={group.title}
                    icon={group.icon ? <group.icon /> : undefined}
                    expanded={expandedGroups.has(groupIndex)}
                    onToggle={(newExpanded) => {
                      toggleGroup(groupIndex);
                    }}
                  >
                    {group.children.map((item, itemIndex) => (
                      <Menu.Item
                        key={itemIndex}
                        to={item.path}
                        exact={item.path === "/tasks-center"}
                        icon={item.icon ? <item.icon /> : group.icon ? <group.icon /> : undefined}
                      >
                        {item.title}
                      </Menu.Item>
                    ))}
                  </Menu.GroupItem>
                )
              ))}
            </Menu>
          ) : (
            // 收起状态下显示图标菜单
            <div className={sidebarClass.elem("icon-menu").toClassName()}>
              {MENU_CONFIG.map((group, groupIndex) => (
                <div
                  key={groupIndex}
                  className={sidebarClass.elem("icon-menu-item").toClassName()}
                  onClick={() => {
                    if (isDirectMenuGroup(group) && group.path) {
                      history.push(group.path);
                    }
                  }}
                  onMouseEnter={(e) => {
                    if (isDirectMenuGroup(group)) return;
                    if (hoverTimeoutRef.current) {
                      clearTimeout(hoverTimeoutRef.current);
                      hoverTimeoutRef.current = null;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    setPopupPosition({
                      top: rect.top,
                      left: rect.right + 8,
                    });
                    setHoveredGroupIndex(groupIndex);
                  }}
                  onMouseLeave={() => {
                    if (isDirectMenuGroup(group)) return;
                    // 延迟关闭，允许鼠标移动到弹出菜单
                    hoverTimeoutRef.current = setTimeout(() => {
                      setHoveredGroupIndex(null);
                    }, 100);
                  }}
                >
                  <div className={sidebarClass.elem("icon-button").toClassName()}>
                    {group.icon && <group.icon />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* 弹出菜单使用固定定位，渲染在菜单容器外部 */}
        {!sidebarOpened &&
          hoveredGroupIndex !== null &&
          MENU_CONFIG[hoveredGroupIndex] &&
          !isDirectMenuGroup(MENU_CONFIG[hoveredGroupIndex]) && (
          <div
            className={sidebarClass.elem("popup-menu").toClassName()}
            style={{
              top: `${popupPosition.top}px`,
              left: `${popupPosition.left}px`,
            }}
            onMouseEnter={() => {
              if (hoverTimeoutRef.current) {
                clearTimeout(hoverTimeoutRef.current);
                hoverTimeoutRef.current = null;
              }
            }}
            onMouseLeave={() => {
              hoverTimeoutRef.current = setTimeout(() => {
                setHoveredGroupIndex(null);
              }, 100);
            }}
          >
            <Menu>
              {MENU_CONFIG[hoveredGroupIndex].children.map((item, itemIndex) => (
                <Menu.Item
                  key={itemIndex}
                  to={item.path}
                  exact={item.path === "/tasks-center"}
                  icon={item.icon ? <item.icon /> : undefined}
                >
                  {item.title}
                </Menu.Item>
              ))}
            </Menu>
          </div>
        )}
        {/* 展开/收缩按钮 - 放在菜单右边，内容左边的中间区域 */}
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            sidebarToggle();
          }}
          aria-label={sidebarOpened ? "收起菜单" : "展开菜单"}
          className={sidebarClass
            .elem("toggle-button")
            .mod({ opened: sidebarOpened, closed: !sidebarOpened })
            .toClassName()}
          style={{
            // 移除左侧定位，使用CSS中定义的绝对定位
          }}
        >
          {/* 空内容，使用CSS伪元素显示图标 */}
        </button>
      </div>

      {/* 右侧区域：顶部菜单栏和内容 */}
      <div
        className={contentClass.elem("right-section").toClassName()}
        style={{
          "--sidebar-width": sidebarOpened ? "var(--menu-sidebar-width)" : "var(--menu-sidebar-collapsed-width, 64px)",
          marginLeft: sidebarOpened ? "var(--menu-sidebar-width)" : "var(--menu-sidebar-collapsed-width, 64px)",
          width: sidebarOpened
            ? "calc(100% - var(--menu-sidebar-width))"
            : "calc(100% - var(--menu-sidebar-collapsed-width, 64px))",
        }}
      >
        <div className={menubarClass}>
          <div className={menubarContext}>
            <div className={contextItem.mod({ left: true })}>
              <LeftContextMenu className={contextItem} />
            </div>

            <div className={contextItem.mod({ right: true })}>
              <RightContextMenu className={contextItem} />
            </div>
          </div>

          <div className={menubarClass.elem("spacer")} />

          <div className={menubarClass.elem("user")}>
            <DropdownTrigger
              ref={useMenuRef}
              alignment="bottom-right"
              syncWidth
              className="account-dropdown"
              dropdownClassName="account-dropdown"
              content={
                <Menu className="account-menu" closeDropdownOnItemClick>
                  <Menu.Item href={pages.AccountSettingsPage.path} icon={<IconPersonInCircle />}>
                    账户设置
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item
                    href={getDingoLogoutHref("/logout")}
                    onClick={(e) => navigateLogout(e, "/logout")}
                    icon={<IconDoor />}
                    isDangerous
                    data-external
                  >
                    退出登录
                  </Menu.Item>
                </Menu>
              }
            >
              <button className={menubarClass.elem("account-trigger").toClassName()} type="button">
                <Userpic
                  user={user}
                  size="medium"
                  showDropdown
                  badge={showNewsletterDot ? { topRight: <span className={menubarClass.elem("userpic-badge")} /> } : null}
                />
                <span className={menubarClass.elem("account-text").toClassName()}>
                  <span className={menubarClass.elem("account-name").toClassName()}>{userDisplayName}</span>
                  <span className={menubarClass.elem("account-role").toClassName()}>{userRoleName}</span>
                </span>
              </button>
            </DropdownTrigger>
          </div>
        </div>

        <VersionProvider>
          <MenubarContext.Provider value={providerValue}>
            <div
              className={contentClass
                .elem("content")
                .mod({ withSidebar: true, sidebarOpened: sidebarOpened })
                .toClassName()}
            >
              {children}
            </div>
          </MenubarContext.Provider>
          <VersionNotifier />
        </VersionProvider>
      </div>
    </div>
  );
};
