import { inject, observer } from "mobx-react";
import { type FC, type ReactNode, useCallback, useEffect, useState } from "react";
import { Tooltip, Userpic } from "@humansignal/ui";
import { IconAnnotationAccepted, IconAnnotationRejected, IconAnnotationSubmitted } from "@humansignal/icons";
import { Space } from "../../common/Space/Space";
import { cn } from "../../utils/bem";
import { humanDateDiff } from "../../utils/utilities";
import { EmptyState } from "../SidePanels/Components/EmptyState";
import "./OperationLogs.scss";

interface OperationLogItem {
  id: number;
  action: string;
  action_display: string;
  user: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
  } | null;
  reject_reason: string | null;
  extra_data: Record<string, any>;
  created_at: string;
}

const OperationLogGlyphFrame = ({ children }: { children: ReactNode }) => (
  <svg className="empty-state-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const OperationLogGlyph = () => (
  <OperationLogGlyphFrame>
    <path d="M7 5.5h10" />
    <path d="M7 10h10" />
    <path d="M7 14.5h6.5" />
    <path d="M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v14.5l-3-2-3 2-3-2-3 2-3-2-3 2V5A1.5 1.5 0 0 1 5 3.5Z" />
  </OperationLogGlyphFrame>
);

const ACTION_COLORS: Record<string, string> = {
  annotation_pre_annotated: "#617ADA",
  annotation_submitted: "#617ADA",
  annotation_updated: "#617ADA",
  annotation_correction: "#FA8C16",
  annotation_deleted_preannotation: "#DD0000",
  text_content_saved: "#2368D9",
  qc_approved: "#2AA000",
  qc_approved_with_modification: "#FA8C16",
  qc_rejected: "#dd0000",
};

const ACTION_ICONS: Record<string, FC<any>> = {
  annotation_pre_annotated: (props: any) => <IconAnnotationSubmitted {...props} />,
  annotation_submitted: (props: any) => <IconAnnotationSubmitted {...props} />,
  annotation_updated: (props: any) => <IconAnnotationSubmitted {...props} />,
  annotation_correction: (props: any) => <IconAnnotationAccepted {...props} />,
  annotation_deleted_preannotation: (props: any) => <IconAnnotationRejected {...props} />,
  text_content_saved: (props: any) => <IconAnnotationSubmitted {...props} />,
  qc_approved: (props: any) => <IconAnnotationAccepted {...props} />,
  qc_approved_with_modification: (props: any) => <IconAnnotationAccepted {...props} />,
  qc_rejected: (props: any) => <IconAnnotationRejected {...props} />,
};

const OperationLogItemComponent: FC<{ log: OperationLogItem }> = ({ log }) => {
  const color = ACTION_COLORS[log.action] || "#617ADA";
  const IconComp = ACTION_ICONS[log.action];
  const userName = log.user
    ? `${log.user.first_name || ""} ${log.user.last_name || ""}`.trim() || log.user.email
    : "未知用户";

  return (
    <div className={cn("operation-log-item").toClassName()}>
      <Space spread size="medium" truncated>
        <Space size="small" truncated>
          <Userpic
            className={cn("operation-log-item").elem("userpic").toClassName()}
            user={log.user || { email: "?" }}
            showUsernameTooltip
          />
          <span className={cn("operation-log-item").elem("name").toClassName()}>{userName}</span>
        </Space>
        <Space size="small">
          {log.created_at && (
            <div className={cn("operation-log-item").elem("date").toClassName()}>
              <Tooltip alignment="top-right" title={new Date(log.created_at).toLocaleString()}>
                <span>{humanDateDiff(log.created_at)}</span>
              </Tooltip>
            </div>
          )}
        </Space>
      </Space>
      <Space className={cn("operation-log-item").elem("action").toClassName()} size="small">
        {IconComp && (
          <div className={cn("operation-log-item").elem("icon").toClassName()}>
            {IconComp({ style: { color, width: 16, height: 16 } })}
          </div>
        )}
        <span className={cn("operation-log-item").elem("action-tag").toClassName()} style={{ color }}>
          {log.action_display}
        </span>
      </Space>
      {log.reject_reason && (
        <div className={cn("operation-log-item").elem("reason").toClassName()}>
          <span className={cn("operation-log-item").elem("reason-label").toClassName()}>整改原因：</span>
          {log.reject_reason}
        </div>
      )}
    </div>
  );
};

const OperationLogsComponent: FC<{ store?: any; inline?: boolean }> = ({ store, inline = false }) => {
  const [logs, setLogs] = useState<OperationLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    if (!store?.task) return;

    let taskId: number | null = null;
    let projectId: number | null = null;

    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const taskParam = urlParams.get("task");
      if (taskParam) taskId = Number.parseInt(taskParam, 10);
      const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
      if (pathMatch?.[1]) projectId = Number.parseInt(pathMatch[1], 10);
    }

    if (!taskId) taskId = store.task?.id || (store.task as any)?.pk || null;
    if (!projectId) projectId = store.project?.id || (store.project as any)?.pk || null;

    if (!taskId || !projectId) return;

    setLoading(true);
    setError(null);

    try {
      const api = (window as any)?.APP_SETTINGS?.hostname || "";
      const response = await fetch(`${api}/api/tasks-center/${projectId}/files/${taskId}/operation-logs/`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setLogs(data.results || []);
      } else {
        setError("加载操作记录失败");
      }
    } catch (_e) {
      setError("加载操作记录失败");
    } finally {
      setLoading(false);
    }
  }, [store?.task?.id, store?.project?.id]);

  useEffect(() => {
    fetchLogs();
    window.addEventListener("text-info-content-saved", fetchLogs);
    return () => window.removeEventListener("text-info-content-saved", fetchLogs);
  }, [fetchLogs]);

  if (loading) {
    return (
      <div className={cn("operation-logs").mod({ inline }).toClassName()}>
        <div className={cn("operation-logs").elem("loading").toClassName()}>加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={cn("operation-logs").mod({ inline }).toClassName()}>
        <div className={cn("operation-logs").elem("error").toClassName()}>{error}</div>
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className={cn("operation-logs").mod({ inline, empty: true }).toClassName()}>
        <EmptyState
          icon={<OperationLogGlyph />}
          header="暂无操作记录"
          description={<>此子任务尚无标注或质检操作记录</>}
        />
      </div>
    );
  }

  return (
    <div className={cn("operation-logs").mod({ inline }).toClassName()}>
      {logs.map((log) => (
        <OperationLogItemComponent key={log.id} log={log} />
      ))}
    </div>
  );
};

export const OperationLogs = inject("store")(observer(OperationLogsComponent));
OperationLogs.displayName = "OperationLogs";
