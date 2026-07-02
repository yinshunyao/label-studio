import React, { useState, useEffect } from "react";
import { Button, Select, Typography } from "@humansignal/ui";
import { Oneof } from "../../components/Oneof/Oneof";
import { Spinner } from "../../components/Spinner/Spinner";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { TasksList, EmptyTasksList } from "./TasksList";
import { TaskConfigWizard } from "./TaskConfigWizard";
import "./TasksCenter.scss";

const getCurrentPage = () => {
  const pageNumberFromURL = new URLSearchParams(location.search).get("page");
  return pageNumberFromURL ? Number.parseInt(pageNumberFromURL) : 1;
};

export const TasksCenterPage = () => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [tasksList, setTasksList] = React.useState([]);
  const [networkState, setNetworkState] = React.useState("loading"); // 初始状态改为 "loading" 而不是 null
  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [totalItems, setTotalItems] = useState(0);
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [userRole, setUserRole] = useState("admin");
  const [statusFilters, setStatusFilters] = useState({});
  const [wizardOpen, setWizardOpen] = useState(false);
  const [configTaskId, setConfigTaskId] = useState(null); // 要配置的任务ID，null表示创建新任务
  const [configReadOnly, setConfigReadOnly] = useState(false); // 配置是否为只读模式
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

  const fetchTasks = async (page = currentPage, pageSize = defaultPageSize, statusOverride) => {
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

    // 添加状态筛选参数（优先使用显式传入的值，避免 stale closure）
    const effectiveStatus = statusOverride !== undefined ? statusOverride : statusFilter;
    if (effectiveStatus && effectiveStatus !== "all") {
      requestParams.status = effectiveStatus;
    }

    try {
      const data = await api.callApi("tasks-center", {
        params: requestParams,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      console.log("[TasksCenter] API Response:", data);
      console.log("[TasksCenter] Results:", data?.results);
      console.log("[TasksCenter] Count:", data?.count);

      setTotalItems(data?.count ?? 0);
      setTasksList(data.results ?? []);

      // 更新用户角色和状态筛选选项
      if (data?.user_role) {
        setUserRole(data.user_role);
      }
      if (data?.status_filters) {
        setStatusFilters(data.status_filters);
      }

      console.log("[TasksCenter] Setting networkState to 'loaded'");
      console.log("[TasksCenter] tasksList after setState:", data.results ?? []);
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
    fetchTasks(1, defaultPageSize, value);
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

  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[TasksCenter] Render - networkState:", networkState);
    console.log("[TasksCenter] Render - tasksList:", tasksList);
    console.log("[TasksCenter] Render - tasksList.length:", tasksList?.length);
    console.log("[TasksCenter] Render - totalItems:", totalItems);
  }

  // 处理创建任务
  const handleCreateTask = () => {
    setConfigTaskId(null);
    setConfigReadOnly(false);
    setWizardOpen(true);
  };

  // 处理配置任务
  const handleConfigTask = (taskId, readOnly = false) => {
    setConfigTaskId(taskId);
    setConfigReadOnly(readOnly);
    setWizardOpen(true);
  };

  // 处理关闭配置向导
  const handleCloseWizard = () => {
    setWizardOpen(false);
    setConfigTaskId(null);
    setConfigReadOnly(false);
  };

  // 处理配置成功
  const handleConfigSuccess = () => {
    setWizardOpen(false);
    setConfigTaskId(null);
    setConfigReadOnly(false);
    fetchTasks();
  };

  // 如果打开了配置向导，显示配置向导而不是任务列表
  if (wizardOpen) {
    return (
      <div className={cn("tasks-center-page").toClassName()}>
        <TaskConfigWizard
          key={configTaskId ?? "new"}
          open={true}
          onClose={handleCloseWizard}
          taskId={configTaskId}
          onSuccess={handleConfigSuccess}
          readOnly={configReadOnly}
        />
      </div>
    );
  }

  return (
    <div className={cn("tasks-center-page").toClassName()}>
      <Oneof value={networkState}>
        <div className={cn("tasks-center-page").elem("loading").toClassName()} case="loading">
          <Spinner size={64} />
        </div>
        <div className={cn("tasks-center-page").elem("content").toClassName()} case="loaded">
          {/* 筛选和搜索区域 */}
          <div className={cn("tasks-center-page").elem("filters").toClassName()}>
            <div className={cn("tasks-center-page").elem("filter-group").toClassName()}>
              <label className={cn("tasks-center-page").elem("filter-label").toClassName()}>状态筛选：</label>
              <Select
                value={statusFilter}
                onChange={handleStatusFilterChange}
                options={getStatusFilterOptions()}
                style={{ width: 200 }}
              />
            </div>
            <div className={cn("tasks-center-page").elem("filter-group").toClassName()}>
              <Input
                placeholder={
                  userRole === "annotator" || userRole === "quality_inspector" ? "搜索任务名称" : "搜索任务名称/ID"
                }
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                onKeyPress={handleSearchKeyPress}
                style={{ width: 300 }}
              />
              <Button onClick={handleSearch} variant="primary" look="outlined" size="small" style={{ marginLeft: 8 }}>
                搜索
              </Button>
              {userRole !== "annotator" && userRole !== "quality_inspector" && (
                <Button onClick={handleCreateTask} variant="primary" size="small" style={{ marginLeft: 8 }}>
                  创建任务
                </Button>
              )}
            </div>
            {/* 任务数量显示 - 放在最右侧 */}
            <div className={cn("tasks-center-page").elem("count").toClassName()}>
              <Typography variant="body" size="medium">
                任务：{totalItems}个
              </Typography>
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
              onConfigTask={handleConfigTask}
              onTaskStart={(taskId) => {
                // 启动任务后，重置到第一页并刷新列表
                setCurrentPage(1);
                fetchTasks(1, defaultPageSize);
              }}
              onTaskDeleted={() => {
                // 删除任务后刷新当前页列表
                fetchTasks(currentPage, defaultPageSize);
              }}
              onTaskCloned={() => {
                // 克隆成功后回到第一页，展示新创建草稿任务
                setCurrentPage(1);
                fetchTasks(1, defaultPageSize);
              }}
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
