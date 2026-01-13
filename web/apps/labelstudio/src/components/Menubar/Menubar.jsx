import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StaticContent } from "../../app/StaticContent/StaticContent";
import {
  IconBook,
  IconFolder,
  IconHome,
  IconHotkeys,
  IconPeople,
  IconPersonInCircle,
  IconPin,
  IconTerminal,
  IconDoor,
  IconGithub,
  IconSlack,
  IconChevronLeft,
  IconChevronRight,
  IconClipboardCheck,
  IconDatasets,
  IconStar,
  IconGear,
  IconCloudCustom,
  IconConfig,
  IconFolderOpen,
  IconDocument,
  IconUserEdit,
  IconUserAdd,
} from "@humansignal/icons";
import { LSLogo } from "../../assets/images";
import { Button, Userpic, ThemeToggle, DropdownTrigger } from "@humansignal/ui";
import { useConfig } from "../../providers/ConfigProvider";
import { useContextComponent, useFixedLocation } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { absoluteURL, isDefined } from "../../utils/helpers";
import { Breadcrumbs } from "../Breadcrumbs/Breadcrumbs";
import { Menu } from "../Menu/Menu";
import { VersionNotifier, VersionProvider } from "../VersionNotifier/VersionNotifier";
import { setPageTitle } from "@humansignal/core/hooks/usePageTitle";
import "./Menubar.scss";
import "./MenuContent.scss";
import "./MenuSidebar.scss";
import { FF_HOMEPAGE } from "../../utils/feature-flags";
import { Pages } from "../../pages";
import { pages } from "@humansignal/app-common";
import { isFF } from "../../utils/feature-flags";
import { ff } from "@humansignal/core";
import { openHotkeyHelp } from "@humansignal/app-common/pages/AccountSettings/sections/Hotkeys/Help";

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
const getMenuConfig = () => [
  {
    title: "任务管理",
    icon: IconClipboardCheck, // 任务清单图标
    children: [
      { title: "任务中心", path: "/tasks-center", page: "TasksCenterPage", icon: IconTerminal }, // 终端/任务中心图标
    ],
  },
  {
    title: "数据资产",
    icon: IconDatasets, // 数据集图标
    children: [
      { title: "数据源管理", path: "/data-sources", page: "DataSourcesPage", icon: IconCloudCustom }, // 云/数据源图标
      { title: "数据标准管理", path: "/data-standards", page: "DataStandardsPage", icon: IconConfig }, // 配置/标准图标
      { title: "数据集管理", path: "/datasets", page: "DatasetsPage", icon: IconFolderOpen }, // 打开的文件夹图标
    ],
  },
  {
    title: "高质量数据集",
    icon: IconStar, // 星标/高质量图标
    children: [
      { title: "数据集库", path: "/hq-dataset", page: "HQDatasetPage", icon: IconStar }, // 星标图标
      { title: "数据使用申请管理", path: "/data-usage-requests", page: "DataUsageRequestsPage", icon: IconDocument }, // 文档/申请图标
    ],
  },
  {
    title: "系统设置",
    icon: IconGear, // 齿轮/设置图标
    children: [
      { title: "角色管理", path: "/roles", page: "RoleManagementPage", icon: IconUserEdit }, // 用户编辑/角色图标
      { title: "用户管理", path: "/user-management", page: "UserManagementPage", icon: IconUserAdd }, // 用户添加图标
      { title: "质量基准库", path: "/quality-benchmark", page: "QualityBenchmarkPage", icon: IconBook }, // 书籍/基准图标
    ],
  },
];

export const Menubar = ({ enabled, defaultOpened, defaultPinned, children, onSidebarToggle, onSidebarPin }) => {
  const menuDropdownRef = useRef();
  const useMenuRef = useRef();
  const { user, isLoading } = useAuth();
  const location = useFixedLocation();

  const config = useConfig();
  // 恢复侧边栏展开/收起功能
  // 如果是项目页面（从任务中心跳转过来的），默认收起
  const isProjectPage = location.pathname.match(/^\/projects\/\d+\//);
  const defaultSidebarOpened = isProjectPage ? false : (defaultOpened !== false);
  const [sidebarOpened, setSidebarOpened] = useState(defaultSidebarOpened);
  const [PageContext, setPageContext] = useState({
    Component: null,
    props: {},
  });

  // 获取菜单配置
  const MENU_CONFIG = useMemo(() => {
    return getMenuConfig();
  }, []);

  const menubarClass = cn("menu-header");
  const menubarContext = menubarClass.elem("context");
  const sidebarClass = cn("sidebar");
  const contentClass = cn("content-wrapper");
  const contextItem = menubarClass.elem("context-item");
  const showNewsletterDot = !isDefined(user?.allow_newsletters);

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

  // 当路径变化时，自动展开对应的菜单组（但保留用户手动展开的菜单组）
  useEffect(() => {
    const path = location.pathname;
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      // 确保当前路径对应的菜单组被展开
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
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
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
      for (const item of group.children) {
        if (path.startsWith(item.path)) {
          return `${group.title} > ${item.title}`;
        }
      }
    }
    return "";
  }, [location.pathname, MENU_CONFIG]);

  // 获取当前菜单项信息（包括标题和图标）
  const getCurrentMenuItemInfo = useCallback(() => {
    const path = location.pathname;
    for (const group of MENU_CONFIG) {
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
  }, [location.pathname, MENU_CONFIG]);

  // 根据当前菜单项更新页面标题
  useEffect(() => {
    const menuItemInfo = getCurrentMenuItemInfo();
    if (menuItemInfo) {
      // 格式：菜单名称|高质量数据集建设系统
      setPageTitle(menuItemInfo.title, true);
    } else {
      // 如果没有匹配的菜单项，使用默认标题
      setPageTitle("高质量数据集建设系统", false);
    }
  }, [location.pathname, getCurrentMenuItemInfo]);

  return (
    <div className={contentClass}>
      <div className={menubarClass}>
        <div className={menubarClass.elem("trigger")}>
          <div className={menubarClass.elem("logo-container")}>
            <LSLogo className={menubarClass.elem("logo")} alt="高质量数据集建设系统" />
            <div className={menubarClass.elem("logo-text-container")}>
              <span className={menubarClass.elem("logo-text")}>高质量数据集</span>
              <span className={menubarClass.elem("logo-text")}>建设系统</span>
            </div>
          </div>
        </div>

        <div className={menubarContext}>
          <div className={contextItem.mod({ left: true })}>
            <LeftContextMenu className={contextItem} />
          </div>

          <div className={contextItem.mod({ right: true })}>
            <RightContextMenu className={contextItem} />
          </div>
        </div>

        <div className={menubarClass.elem("spacer")} />

        {/* 隐藏快捷键帮助按钮 */}

        <ThemeToggle />

        <div className={menubarClass.elem("user")}>
          <DropdownTrigger
            ref={useMenuRef}
            content={
              <Menu>
                <Menu.Item
                  icon={<IconPersonInCircle />}
                  label="账户设置"
                  href={pages.AccountSettingsPage.path}
                />
                {/* 隐藏 API、Docs、GitHub、Slack Community */}
                <Menu.Divider />
                <Menu.Item
                  icon={<IconDoor />}
                  label="退出登录"
                  href={absoluteURL("/logout")}
                  data-external
                  isDangerous
                />
              </Menu>
            }
          >
            <Userpic
              user={user}
              size="medium"
              showDropdown
              style={{ cursor: "pointer" }}
            >
              {showNewsletterDot && <span className={menubarClass.elem("userpic-badge")} />}
            </Userpic>
          </DropdownTrigger>
        </div>
      </div>

      {/* 左侧菜单侧边栏，支持展开/收起 */}
      <div className={sidebarClass.mod({ opened: sidebarOpened, closed: !sidebarOpened }).toClassName()}>
        <div className={sidebarClass.elem("menu").toClassName()}>
          {sidebarOpened && (
            <Menu>
              {MENU_CONFIG.map((group, groupIndex) => (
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
                      icon={item.icon ? <item.icon /> : (group.icon ? <group.icon /> : undefined)}
                    >
                      {item.title}
                    </Menu.Item>
                  ))}
                </Menu.GroupItem>
              ))}
            </Menu>
          )}
        </div>
        <div className={sidebarClass.elem("footer").toClassName()}>
          <Button
            look="string"
            onClick={sidebarToggle}
            tooltip={sidebarOpened ? "收起菜单" : "展开菜单"}
            aria-label={sidebarOpened ? "收起菜单" : "展开菜单"}
            className={sidebarClass.elem("toggle-button").toClassName()}
          >
            {sidebarOpened ? (
              <IconChevronLeft width={18} height={18} />
            ) : (
              <IconChevronRight width={18} height={18} />
            )}
          </Button>
        </div>
      </div>

      <VersionProvider>
        <MenubarContext.Provider value={providerValue}>
          <div 
            className={contentClass.elem("content").mod({ withSidebar: true, sidebarOpened: sidebarOpened }).toClassName()}
            style={{
              "--sidebar-width": sidebarOpened ? "var(--menu-sidebar-width)" : "var(--menu-sidebar-collapsed-width)",
            }}
          >
            {children}
          </div>
        </MenubarContext.Provider>
        <VersionNotifier />
      </VersionProvider>
    </div>
  );
};
