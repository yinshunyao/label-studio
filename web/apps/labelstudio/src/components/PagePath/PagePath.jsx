import React from "react";
import { useFixedLocation } from "../../providers/RoutesProvider";
import { Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "./PagePath.scss";

const rootClass = cn("page-path");

// 路由到菜单路径的映射
const routeToMenuPath = {
  "/tasks-center": { parent: "任务管理", current: "任务中心" },
  "/roles": { parent: "系统设置", current: "角色管理" },
  "/user-management": { parent: "系统设置", current: "用户管理" },
  "/quality-benchmark": { parent: "系统设置", current: "质量基准库" },
  "/data-sources": { parent: "数据资产", current: "数据源管理" },
  "/data-standards": { parent: "数据资产", current: "数据标准管理" },
  "/datasets": { parent: "数据资产", current: "数据集管理" },
  "/hq-dataset": { parent: "高质量数据集", current: "数据集库" },
  "/data-usage-requests": { parent: "高质量数据集", current: "数据使用申请管理" },
};

export const PagePath = () => {
  const location = useFixedLocation();
  const pathname = location.pathname || "";

  // 查找匹配的菜单路径
  const menuPath = Object.keys(routeToMenuPath).find((route) => {
    if (route === "/") {
      return pathname === "/";
    }
    return pathname.startsWith(route);
  });

  const pathInfo = menuPath ? routeToMenuPath[menuPath] : null;

  if (!pathInfo) {
    return null;
  }

  return (
    <div className={rootClass.toClassName()}>
      <Typography variant="body2" className={rootClass.elem("text")}>
        {pathInfo.parent} <span className={rootClass.elem("separator")}> &gt; </span> {pathInfo.current}
      </Typography>
    </div>
  );
};

