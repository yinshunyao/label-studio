import React, { useEffect, useState } from "react";
import { Typography } from "@humansignal/ui";
import { useUpdatePageTitle } from "@humansignal/core";
import { Spinner } from "../../components/Spinner/Spinner";
import { ApiContext } from "../../providers/ApiProvider";
import { useParams } from "../../providers/RoutesProvider";
import { cn } from "../../utils/bem";
import { TaskStatsPanel } from "./TaskStatsPanel";
import "./TaskStatsPanel.scss";

export const TaskStatsPage = () => {
  const api = React.useContext(ApiContext);
  const params = useParams();
  const pathMatch = typeof window !== "undefined" ? window.location.pathname.match(/\/tasks-center\/(\d+)\/stats/) : null;
  const pk = params?.pk || pathMatch?.[1];
  const root = cn("task-stats-page");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useUpdatePageTitle(stats?.project_title ? `任务统计 · ${stats.project_title}` : "任务统计");

  useEffect(() => {
    if (!pk) {
      setLoading(false);
      setError("缺少任务 ID");
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .callApi("tasks-center-stats", { params: { pk }, suppressError: true })
      .then((result) => {
        if (cancelled) return;
        if (result?.error) {
          setError(result?.response?.error || result?.error || "统计加载失败");
          setStats(null);
        } else {
          setStats(result);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || "统计加载失败");
        setStats(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, pk]);

  return (
    <div className={root.toClassName()}>
      <div className={root.elem("content").toClassName()}>
        <div className={root.elem("header").toClassName()}>
          <div className={root.elem("kicker").toClassName()}>任务中心</div>
          <Typography variant="headline" size="small" className={root.elem("title").toClassName()}>
            {stats?.project_title || "任务统计"}
          </Typography>
          <div className={root.elem("meta").toClassName()}>
            {pk ? `任务 ID：${pk}` : ""}
            {stats?.total_tasks != null ? `　样本数：${stats.total_tasks}` : ""}
          </div>
        </div>
        <div className={root.elem("body").toClassName()}>
          {loading ? (
            <div className={root.elem("state").toClassName()}>
              <Spinner size={48} />
            </div>
          ) : null}
          {!loading && error ? <div className={root.elem("state").toClassName()}>{error}</div> : null}
          {!loading && !error && stats ? <TaskStatsPanel stats={stats} variant="page" /> : null}
        </div>
      </div>
    </div>
  );
};

TaskStatsPage.title = "任务统计";
TaskStatsPage.path = "/tasks-center/:pk/stats";
TaskStatsPage.exact = true;
