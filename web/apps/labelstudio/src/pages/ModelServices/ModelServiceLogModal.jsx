import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Typography } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { MODEL_STARTUP_PHASE_LABELS, SERVICE_STATUS_LABELS } from "./modelServiceFormShared";
import { cn } from "../../utils/bem";
import "./ModelServices.scss";

const rootClass = cn("model-services");

const DEFAULT_POLL_MS = 3000;
const DEFAULT_MAX_LINES = 400;
const MAX_LINES_OPTIONS = [200, 400, 800, 1200];

export const ModelServiceLogModal = ({
  open,
  onClose,
  serviceId,
  serviceName = "",
  pollIntervalMs = DEFAULT_POLL_MS,
}) => {
  const api = React.useContext(ApiContext);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [maxLines, setMaxLines] = useState(DEFAULT_MAX_LINES);
  const [lines, setLines] = useState([]);
  const [lineStart, setLineStart] = useState(0);
  const [lineEnd, setLineEnd] = useState(0);
  const [totalLines, setTotalLines] = useState(0);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [logPath, setLogPath] = useState("");
  const [logSize, setLogSize] = useState(0);
  const [startup, setStartup] = useState(null);
  const [error, setError] = useState("");

  const logBodyRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const loadingOlderRef = useRef(false);

  const applyPayload = useCallback((data, { prepend = false, appendToBottom = false } = {}) => {
    const incoming = Array.isArray(data?.lines) ? data.lines : [];
    setLogPath(data?.log_path || "");
    setLogSize(data?.log_size || 0);
    setStartup(data?.startup || null);
    setLineStart(data?.line_start || 0);
    setLineEnd(data?.line_end || 0);
    setTotalLines(data?.total_lines || 0);
    setHasMoreBefore(!!data?.has_more_before);

    if (prepend) {
      setLines((prev) => [...incoming, ...prev]);
    } else {
      setLines(incoming);
    }

    if (appendToBottom || stickToBottomRef.current) {
      requestAnimationFrame(() => {
        const el = logBodyRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    }
  }, []);

  const fetchTail = useCallback(async () => {
    if (!serviceId) return;
    setLoading(true);
    try {
      const response = await api.callApi("model-services-logs", {
        params: { pk: serviceId, max_lines: maxLines },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (data?.error) {
        setError(data.error);
        return;
      }
      setError("");
      applyPayload(data, { appendToBottom: stickToBottomRef.current });
    } catch (err) {
      console.error("fetch model service logs failed:", err);
      setError("加载日志失败");
    } finally {
      setLoading(false);
    }
  }, [api, serviceId, maxLines, applyPayload]);

  const fetchOlder = useCallback(async () => {
    if (!serviceId || !hasMoreBefore || lineStart <= 1 || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    const el = logBodyRef.current;
    const prevScrollHeight = el?.scrollHeight || 0;

    try {
      const response = await api.callApi("model-services-logs", {
        params: { pk: serviceId, max_lines: maxLines, before_line: lineStart },
        suppressError: true,
      });
      const data = response?.response || response || {};
      if (data?.error) return;
      const incoming = Array.isArray(data?.lines) ? data.lines : [];
      if (incoming.length === 0) {
        setHasMoreBefore(false);
        return;
      }
      setLines((prev) => [...incoming, ...prev]);
      setLineStart(data.line_start || lineStart);
      setHasMoreBefore(!!data.has_more_before);
      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop = el.scrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      console.error("fetch older logs failed:", err);
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [api, serviceId, maxLines, lineStart, hasMoreBefore]);

  useEffect(() => {
    if (!open || !serviceId) return undefined;
    setAutoRefresh(true);
    stickToBottomRef.current = true;
    setLines([]);
    fetchTail();
    return undefined;
  }, [open, serviceId, fetchTail]);

  useEffect(() => {
    if (!open || !serviceId) return undefined;
    fetchTail();
  }, [maxLines]);

  useEffect(() => {
    if (!open || !serviceId || !autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      stickToBottomRef.current = true;
      fetchTail();
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [open, serviceId, autoRefresh, pollIntervalMs, fetchTail]);

  const handleScroll = () => {
    const el = logBodyRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (el.scrollTop < 32 && hasMoreBefore && !loadingOlderRef.current) {
      fetchOlder();
    }
  };

  if (!open) return null;

  const statusLabel = SERVICE_STATUS_LABELS[startup?.service_status] || startup?.service_status || "-";
  const phaseLabel = MODEL_STARTUP_PHASE_LABELS[startup?.startup_phase] || startup?.startup_phase_label || "";

  return (
    <div
      className={rootClass.elem("log-overlay").toClassName()}
      onClick={onClose}
    >
      <div
        className={rootClass.elem("log-panel").toClassName()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={rootClass.elem("log-header").toClassName()}>
          <div>
            <Typography variant="headline" size="small">
              服务启动日志
              {serviceName ? ` · ${serviceName}` : serviceId ? ` #${serviceId}` : ""}
            </Typography>
            <div className={rootClass.elem("log-header-sub").toClassName()}>
              {logPath && <span title={logPath}>{logPath}</span>}
              {logSize > 0 && <span>{` · ${logSize} 字节`}</span>}
              {totalLines > 0 && (
                <span>
                  {` · 显示 ${lineStart || "?"}–${lineEnd || "?"} / 共 ${totalLines} 行`}
                </span>
              )}
            </div>
          </div>
          <button type="button" className={rootClass.elem("log-close").toClassName()} onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        <div className={rootClass.elem("log-status-bar").toClassName()}>
          <span className={rootClass.elem("log-chip").toClassName()}>{statusLabel}</span>
          {phaseLabel && (
            <span className={rootClass.elem("log-chip").mod({ phase: true }).toClassName()}>{phaseLabel}</span>
          )}
          {startup?.health_ready && (
            <span className={rootClass.elem("log-chip").mod({ ok: true }).toClassName()}>health 就绪</span>
          )}
          {startup?.process_alive === false && (
            <span className={rootClass.elem("log-chip").mod({ warn: true }).toClassName()}>进程未存活</span>
          )}
        </div>

        <div className={rootClass.elem("log-toolbar").toClassName()}>
          <label className={rootClass.elem("log-toolbar-item").toClassName()}>
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            自动刷新（{pollIntervalMs / 1000}s）
          </label>
          <label className={rootClass.elem("log-toolbar-item").toClassName()}>
            窗口行数
            <select
              value={maxLines}
              onChange={(e) => setMaxLines(Number(e.target.value))}
            >
              {MAX_LINES_OPTIONS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className={rootClass.elem("log-toolbar-actions").toClassName()}>
            {hasMoreBefore && (
              <Button size="small" variant="secondary" onClick={fetchOlder} disabled={loadingOlder}>
                {loadingOlder ? "加载中…" : "加载更早"}
              </Button>
            )}
            <Button size="small" variant="secondary" onClick={fetchTail} disabled={loading}>
              {loading ? "刷新中…" : "刷新尾部"}
            </Button>
          </div>
        </div>

        {error && <div className={rootClass.elem("log-error").toClassName()}>{error}</div>}

        <div
          ref={logBodyRef}
          className={rootClass.elem("log-body").toClassName()}
          onScroll={handleScroll}
        >
          {loadingOlder && (
            <div className={rootClass.elem("log-load-hint").toClassName()}>正在加载更早日志…</div>
          )}
          {hasMoreBefore && !loadingOlder && (
            <div className={rootClass.elem("log-load-hint").toClassName()}>
              向上滚动或点击「加载更早」查看第 {lineStart - 1} 行之前的日志
            </div>
          )}
          {lines.length === 0 ? (
            <div className={rootClass.elem("log-empty").toClassName()}>
              {loading ? "加载中…" : "（暂无日志）"}
            </div>
          ) : (
            lines.map((line, index) => {
              const lineNo = (lineStart || 1) + index;
              return (
                <div key={`${lineNo}-${index}`} className={rootClass.elem("log-line").toClassName()}>
                  <span className={rootClass.elem("log-line-no").toClassName()}>{lineNo}</span>
                  <span className={rootClass.elem("log-line-text").toClassName()}>{line || " "}</span>
                </div>
              );
            })
          )}
        </div>

        <div className={rootClass.elem("log-footer").toClassName()}>
          <Button variant="secondary" onClick={onClose}>关闭</Button>
        </div>
      </div>
    </div>
  );
};
