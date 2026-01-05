import React from "react";
import { useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { PagePath } from "../../components/PagePath/PagePath";
import "./DataSources.scss";

const rootClass = cn("data-sources");

export const DataSourcesPage = () => {
  useUpdatePageTitle("数据资产");

  return (
    <div className={rootClass.toClassName()}>
      <PagePath />
      <div className={rootClass.elem("content")}>
        <div className={rootClass.elem("header")}>
          <h1>数据资产</h1>
          <p>数据源管理页面（待完善）</p>
        </div>
      </div>
    </div>
  );
};

DataSourcesPage.path = "/data-sources";
DataSourcesPage.exact = true;
DataSourcesPage.title = "数据资产";

