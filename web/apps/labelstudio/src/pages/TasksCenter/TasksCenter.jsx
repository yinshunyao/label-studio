import React, { useState, useEffect } from "react";
import { Button, Select, Typography } from "@humansignal/ui";
import { Oneof } from "../../components/Oneof/Oneof";
import { Spinner } from "../../components/Spinner/Spinner";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { TasksList, EmptyTasksList } from "./TasksList";
import { PagePath } from "../../components/PagePath/PagePath";
import "./TasksCenter.scss";

const getCurrentPage = () => {
  const pageNumberFromURL = new URLSearchParams(location.search).get("page");
  return pageNumberFromURL ? Number.parseInt(pageNumberFromURL) : 1;
};

export const TasksCenterPage = () => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [tasksList, setTasksList] = React.useState([]);
  const [networkState, setNetworkState] = React.useState(null);
  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [totalItems, setTotalItems] = useState(0);
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [userRole, setUserRole] = useState("admin");
  const [statusFilters, setStatusFilters] = useState({});
  const defaultPageSize = Number.parseInt(localStorage.getItem("pages:tasks-center-list") ?? 30);

  useUpdatePageTitle("任务中心");

  // 获取状态筛选选项（根据用户角色）
  const getStatusFilterOptions = () => {
    const options = Object.entries(statusFilters).map(([value, label]) => ({
      value,
      label,
    }));
    return options;
  };

  const fetchTasks = async (page = currentPage, pageSize = defaultPageSize) => {
    setNetworkState("loading");
    abortController.renew();

    const requestParams = {
      page,
      page_size: pageSize,
    };

    // 添加搜索参数
    if (searchValue) {
      requestParams.search = searchValue;
    }

    // 添加状态筛选参数
    if (statusFilter && statusFilter !== "all") {
      requestParams.status = statusFilter;
    }

    try {
      const data = await api.callApi("tasks-center", {
        params: requestParams,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      setTotalItems(data?.count ?? 0);
      setTasksList(data.results ?? []);
      
      // 更新用户角色和状态筛选选项
      if (data?.user_role) {
        setUserRole(data.user_role);
      }
      if (data?.status_filters) {
        setStatusFilters(data.status_filters);
      }
      
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch tasks:", error);
      // 输出更详细的错误信息用于调试
      if (error?.error) {
        console.error("API Error details:", error.error);
      }
      if (error?.$meta) {
        console.error("Response meta:", error.$meta);
      }
      setNetworkState("error");
    }
  };

  const loadNextPage = async (page, pageSize) => {
    setCurrentPage(page);
    await fetchTasks(page, pageSize);
  };

  // 处理搜索
  const handleSearch = () => {
    setCurrentPage(1);
    fetchTasks(1, defaultPageSize);
  };

  // 处理状态筛选变化
  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
    setCurrentPage(1);
    fetchTasks(1, defaultPageSize);
  };

  // 处理搜索输入框回车
  const handleSearchKeyPress = (e) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  return (
    <div className={cn("tasks-center-page").toClassName()}>
      <Oneof value={networkState}>
        <div className={cn("tasks-center-page").elem("loading").toClassName()} case="loading">
          <Spinner size={64} />
        </div>
        <div className={cn("tasks-center-page").elem("content").toClassName()} case="loaded">
          <PagePath />
          {/* 页面头部 */}
          <div className={cn("tasks-center-page").elem("header").toClassName()}>
            <Typography variant="body" size="medium" className={cn("tasks-center-page").elem("count").toClassName()}>
              任务：{totalItems}个
            </Typography>
          </div>

          {/* 筛选和搜索区域 */}
          <div className={cn("tasks-center-page").elem("filters").toClassName()}>
            <div className={cn("tasks-center-page").elem("filter-group").toClassName()}>
              <label className={cn("tasks-center-page").elem("filter-label").toClassName()}>
                状态筛选：
              </label>
              <Select
                value={statusFilter}
                onChange={handleStatusFilterChange}
                options={getStatusFilterOptions()}
                style={{ width: 200 }}
              />
            </div>
            <div className={cn("tasks-center-page").elem("filter-group").toClassName()}>
              <Input
                placeholder="搜索任务名称/ID"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyPress={handleSearchKeyPress}
                style={{ width: 300 }}
              />
              <Button onClick={handleSearch} style={{ marginLeft: 8 }}>
                搜索
              </Button>
            </div>
          </div>

          {/* 任务列表 */}
          {tasksList.length ? (
            <TasksList
              tasks={tasksList}
              currentPage={currentPage}
              totalItems={totalItems}
              loadNextPage={loadNextPage}
              pageSize={defaultPageSize}
              userRole={userRole}
            />
          ) : (
            <EmptyTasksList />
          )}
        </div>
        <div className={cn("tasks-center-page").elem("error").toClassName()} case="error">
          <Typography variant="body" size="medium">
            加载任务列表失败，请稍后重试
          </Typography>
        </div>
      </Oneof>
    </div>
  );
};

TasksCenterPage.title = "任务中心";
TasksCenterPage.path = "/tasks-center";
TasksCenterPage.exact = true;

