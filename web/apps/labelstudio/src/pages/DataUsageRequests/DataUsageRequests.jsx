import React from "react";
import { Typography } from "@humansignal/ui";
import { useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";

const rootClass = cn("data-usage-requests-page");

export const DataUsageRequestsPage = () => {
  useUpdatePageTitle("高质量数据集 > 数据使用申请管理");

  return (
    <div className={rootClass.toClassName()} style={{ padding: 24 }}>
      <Typography variant="h4">数据使用申请管理</Typography>
      <Typography variant="body2" style={{ marginTop: 8 }}>
        当前版本为占位页面，业务功能后续建设。
      </Typography>
    </div>
  );
};

DataUsageRequestsPage.title = "数据使用申请管理";
DataUsageRequestsPage.path = "/data-usage-requests";
DataUsageRequestsPage.exact = true;
