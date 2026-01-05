import { useState, useEffect, useMemo } from "react";
import { useHistory } from "react-router";
import { useFixedLocation } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { IconBell, IconHelp, IconPersonInCircle, IconDoor, IconSearch } from "@humansignal/icons";
import { DropdownTrigger } from "@humansignal/ui";
import { Menu } from "../Menu/Menu";
import { pages } from "@humansignal/app-common";
import { absoluteURL } from "../../utils/helpers";
import { getUserMenuPermissions } from "../../utils/rolePermissions";
import "./Titlebar.scss";

// Logo图标组件
const BrandMark = () => (
  <div className="brandMark" aria-hidden="true">
    <svg 
      viewBox="0 0 24 24" 
      fill="none" 
      strokeLinecap="round" 
      strokeLinejoin="round"
      style={{ width: '16px', height: '16px', display: 'block' }}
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
  const [currentFlowState, setCurrentFlowState] = useState(currentFlow || "tasks");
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

  // 根据用户角色构建导航菜单项
  const flowItems = useMemo(() => {
    const items = [];
    
    if (menuPermissions.tasksCenter) {
      items.push({ value: "tasks", label: "任务中心", path: "/tasks-center" });
    }
    // 数据资产页面暂时未实现，先注释
    // if (menuPermissions.dataAssets) {
    //   items.push({ value: "data", label: "数据资产", path: "/data-sources" });
    // }
    // 高质量数据集页面暂时未实现，先注释
    // if (menuPermissions.hqDataset) {
    //   items.push({ value: "hq_dataset", label: "高质量数据集", path: "/hq-dataset" });
    // }
    // 审核发布页面暂时未实现，先注释
    // if (menuPermissions.reviewPublish) {
    //   items.push({ value: "review", label: "审核发布", path: "/review" });
    // }
    // 资源库页面暂时未实现，先注释
    // if (menuPermissions.resourceLibrary) {
    //   items.push({ value: "resource", label: "资源库", path: "/resource-library" });
    // }
    if (menuPermissions.systemSettings) {
      items.push({ value: "settings", label: "系统设置", path: "/roles" });
    }
    
    return items;
  }, [menuPermissions.tasksCenter, menuPermissions.systemSettings]);

  // 根据当前路径确定激活的导航项
  useEffect(() => {
    if (!location || !location.pathname) return;
    
    const path = location.pathname;
    const activeItem = flowItems.find(item => path.startsWith(item.path));
    if (activeItem) {
      setCurrentFlowState(activeItem.value);
      onFlowChange?.(activeItem.value);
    }
  }, [location?.pathname, flowItems, onFlowChange]);

  const handleFlowChange = (flowValue) => {
    const item = flowItems.find(i => i.value === flowValue);
    if (item) {
      setCurrentFlowState(flowValue);
      onFlowChange?.(flowValue);
      history.push(item.path);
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
            <div className="title">高质量数据集建设系统</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="titlebar">
      <div className="brand">
        <BrandMark />
        <div className="brandText">
          <div className="title">高质量数据集建设系统</div>
          <div className="sub" title="数据集">
            {/* 数据集名称可以在这里显示 */}
          </div>
        </div>
      </div>

      {flowItems.length > 0 && (
        <SegmentedControl
          items={flowItems}
          activeValue={currentFlowState}
          onChange={handleFlowChange}
        />
      )}

      <div className="topSearch" aria-label="全局搜索">
        <form className="searchBox" onSubmit={handleSearchSubmit}>
          <IconSearch className="searchIcon" />
          <input
            id="globalSearch"
            placeholder="搜索任务、数据、标注…"
            value={searchValue}
            onChange={handleSearch}
          />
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
              <Menu.Item
                icon={<IconPersonInCircle />}
                label="账户设置"
                href={pages.AccountSettingsPage.path}
              />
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

