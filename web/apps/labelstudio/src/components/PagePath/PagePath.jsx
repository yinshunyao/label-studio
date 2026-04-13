import { useFixedLocation } from "../../providers/RoutesProvider";
import { Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "./PagePath.scss";

const rootClass = cn("page-path");

// 路由到页面提示文案（单段，与侧栏选中项一致；若某页不再使用 PagePath 组件可仍保留作备用）
const routeToPageTitle = {
  "/tasks-center": "任务中心",
  "/roles": "角色管理",
  "/user-management": "用户管理",
  "/quality-benchmark": "质量基准库",
  "/data-sources": "数据源管理",
  "/data-standards": "数据标准管理",
  "/datasets": "数据集管理",
  "/hq-dataset": "标注成果数据集管理",
  "/data-usage-requests": "数据使用申请管理",
};

export const PagePath = () => {
  const location = useFixedLocation();
  const pathname = location.pathname || "";

  const menuPath = Object.keys(routeToPageTitle).find((route) => {
    if (route === "/") {
      return pathname === "/";
    }
    return pathname.startsWith(route);
  });

  const title = menuPath ? routeToPageTitle[menuPath] : null;

  if (!title) {
    return null;
  }

  return (
    <div className={rootClass.toClassName()}>
      <Typography variant="body2" className={rootClass.elem("text")}>
        {title}
      </Typography>
    </div>
  );
};
