import { useState, useEffect, useMemo } from "react";
import { useHistory } from "react-router";
import { useFixedLocation } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import {
  IconBell,
  IconHelp,
  IconPersonInCircle,
  IconDoor,
  IconSearch,
  IconTerminal,
  IconFolder,
  IconPeople,
} from "@humansignal/icons";
import { DropdownTrigger } from "@humansignal/ui";
import { Menu } from "../Menu/Menu";
import { pages } from "@humansignal/app-common";
import { absoluteURL } from "../../utils/helpers";
import { getUserMenuPermissions } from "../../utils/rolePermissions";
import "./Titlebar.scss";

// 菜单配置 - 与 Menubar 保持一致；高质量数据集仅对管理员和超级管理员可见
const getMenuConfig = () => [
  {
    title: "任务管理",
    icon: IconTerminal,
    children: [{ title: "任务中心", path: "/tasks-center", page: "TasksCenterPage" }],
  },
  {
    title: "数据资产",
    icon: IconFolder,
    children: [
      { title: "业务场景管理", path: "/business-scenarios", page: "BusinessScenariosPage" },
      { title: "数据源管理", path: "/data-sources", page: "DataSourcesPage" },
      // 数据集管理菜单隐藏
      // { title: "数据集管理", path: "/datasets", page: "DatasetsPage" },
    ],
  },
  {
    title: "高质量数据集",
    icon: IconFolder,
    children: [
      { title: "数据集库", path: "/hq-dataset", page: "HQDatasetPage" },
      // 临时隐藏“数据使用申请管理”菜单
      // { title: "数据使用申请管理", path: "/data-usage-requests", page: "DataUsageRequestsPage" },
    ],
  },
  {
    title: "系统设置",
    icon: IconPeople,
    children: [
      { title: "角色管理", path: "/roles", page: "RoleManagementPage" },
      { title: "用户管理", path: "/user-management", page: "UserManagementPage" },
      { title: "质量基准库", path: "/quality-benchmark", page: "QualityBenchmarkPage" },
    ],
  },
];

// Logo图标组件
const BrandMark = () => (
  <div className="brandMark" aria-hidden="true">
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ width: "16px", height: "16px", display: "block" }}
    >
      <path d="M4 10.5 12 4l8 6.5v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M9 20v-7h6v7" />
    </svg>
  </div>
);

// 分段控制器组件
const SegmentedControl = ({ items, activeValue, onChange }) => {
  return (
    <div className="segmented" role="group" aria-label="导航">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          data-flow={item.value}
          aria-pressed={activeValue === item.value}
          onClick={() => onChange?.(item.value)}
          className={activeValue === item.value ? "active" : ""}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export const Titlebar = ({ currentFlow, onFlowChange }) => {
  const { user, isLoading } = useAuth();
  const history = useHistory();
  const location = useFixedLocation();
  const [currentFlowState, setCurrentFlowState] = useState(null);
  const [searchValue, setSearchValue] = useState("");

  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[Titlebar] Rendering - user:", user);
    console.log("[Titlebar] Rendering - isLoading:", isLoading);
    console.log("[Titlebar] Rendering - currentFlow:", currentFlow);
  }

  const userRoleCode = user?.role_code;

  // 安全地获取菜单权限
  let menuPermissions = {};
  try {
    menuPermissions = getUserMenuPermissions(userRoleCode);
  } catch (error) {
    console.error("Error getting menu permissions:", error);
    // 默认权限：至少显示任务中心
    menuPermissions = { tasksCenter: true };
  }

  // 获取菜单配置
  const MENU_CONFIG = useMemo(() => {
    return getMenuConfig();
  }, []);

  // 根据当前路径找到对应的菜单项，只显示当前页面对应的"一级菜单 > 二级菜单"
  const currentMenuItem = useMemo(() => {
    if (!location || !location.pathname) return null;

    const path = location.pathname;
    const permissionMap = {
      任务管理: menuPermissions.tasksCenter,
      数据资产: menuPermissions.dataAssets,
      高质量数据集: menuPermissions.hqDataset,
      系统设置: menuPermissions.systemSettings,
    };

    // 遍历菜单配置，找到匹配当前路径的菜单项
    for (const group of MENU_CONFIG) {
      if (!permissionMap[group.title]) continue;

      for (const child of group.children) {
        // 精确匹配或前缀匹配（确保匹配完整路径段）
        if (
          path === child.path ||
          (path.startsWith(child.path) && (path[child.path.length] === undefined || path[child.path.length] === "/"))
        ) {
          return {
            value: `${group.title}-${child.title}`,
            label: `${group.title} > ${child.title}`,
            path: child.path,
            parentTitle: group.title,
            childTitle: child.title,
          };
        }
      }
    }

    return null;
  }, [
    location?.pathname,
    menuPermissions.tasksCenter,
    menuPermissions.dataAssets,
    menuPermissions.hqDataset,
    menuPermissions.systemSettings,
    MENU_CONFIG,
  ]);

  // 根据当前菜单项更新状态
  useEffect(() => {
    if (currentMenuItem) {
      setCurrentFlowState(currentMenuItem.value);
      onFlowChange?.(currentMenuItem.value);
    } else {
      setCurrentFlowState(null);
    }
  }, [currentMenuItem, onFlowChange]);

  const handleFlowChange = (flowValue) => {
    if (currentMenuItem && currentMenuItem.value === flowValue) {
      // 如果点击的是当前项，导航到对应的路径
      history.push(currentMenuItem.path);
    }
  };

  const handleSearch = (e) => {
    setSearchValue(e.target.value);
    // TODO: 实现全局搜索功能
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    // TODO: 实现全局搜索功能
    console.log("搜索:", searchValue);
  };

  // 获取用户显示名称
  const getUserDisplayName = () => {
    if (!user) return "用户";
    return user.first_name || user.email || user.username || "用户";
  };

  // 获取用户头像字符
  const getUserAvatarChar = () => {
    const name = getUserDisplayName();
    if (name && name.length > 0) {
      return name.charAt(0).toUpperCase();
    }
    return "U";
  };

  // 获取角色显示名称
  const getRoleDisplayName = () => {
    const roleMap = {
      admin: "管理员",
      super_admin: "超级管理员",
      annotator: "标注员",
      qc: "质检员",
      reviewer: "审核员",
      external: "外部用户",
      other: "外部用户",
    };
    return roleMap[userRoleCode] || "用户";
  };

  // 如果用户数据还在加载，显示一个占位符而不是返回 null
  if (isLoading) {
    return (
      <div className="titlebar" style={{ opacity: 0.7 }}>
        <div className="brand">
          <BrandMark />
          <div className="brandText">
            <div className="titleLine">
              <span className="titleFirst">高质量数据集</span>
            </div>
            <div className="titleLine">
              <span className="titleSecond">建设系统</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleBrandClick = () => {
    history.push("/tasks-center");
  };

  return (
    <div className="titlebar">
      <div className="brand" onClick={handleBrandClick} style={{ cursor: "pointer" }}>
        <BrandMark />
        <div className="brandText">
          <div className="titleLine">
            <span className="titleFirst">高质量数据集</span>
          </div>
          <div className="titleLine">
            <span className="titleSecond">建设系统</span>
          </div>
          <div className="sub" title="数据集">
            {/* 数据集名称可以在这里显示 */}
          </div>
        </div>
      </div>

      {currentMenuItem && (
        <SegmentedControl items={[currentMenuItem]} activeValue={currentFlowState} onChange={handleFlowChange} />
      )}

      <div className="topSearch" aria-label="全局搜索">
        <form className="searchBox" onSubmit={handleSearchSubmit}>
          <IconSearch className="searchIcon" />
          <input id="globalSearch" placeholder="搜索任务、数据、标注…" value={searchValue} onChange={handleSearch} />
          <button type="submit" className="searchButton" title="搜索">
            <IconSearch />
          </button>
        </form>
      </div>

      <div className="userArea">
        <button className="titleIconBtn" id="titleBell" type="button" title="消息">
          <IconBell />
        </button>
        <button className="titleIconBtn" id="titleHelp" type="button" title="帮助">
          <IconHelp />
        </button>

        <DropdownTrigger
          align="right"
          content={
            <Menu>
              <Menu.Item icon={<IconPersonInCircle />} label="账户设置" href={pages.AccountSettingsPage.path} />
              <Menu.Item icon={<IconDoor />} label="退出登录" href={absoluteURL("/logout")} data-external />
            </Menu>
          }
        >
          <div className="userChip" title={`${getUserDisplayName()} - ${getRoleDisplayName()}`}>
            <span className="avatar">{getUserAvatarChar()}</span>
            <span className="userName">{getUserDisplayName()}</span>
            <span className="badge">{getRoleDisplayName()}</span>
          </div>
        </DropdownTrigger>
      </div>
    </div>
  );
};
