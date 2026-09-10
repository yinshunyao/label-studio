import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ApiContext } from "../../providers/ApiProvider";
import { cn } from "../../utils/bem";
import { TASK_STATS_PATH, TaskStatsPanel } from "./TaskStatsPanel";
import "./TaskStatsPanel.scss";

const CLOSE_DELAY_MS = 180;
const POPOVER_WIDTH = 760;

const clampPosition = (anchorRect, width, height) => {
  const margin = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(width, vw - margin * 2);
  const h = Math.min(height, vh - margin * 2);
  let left = anchorRect.left + anchorRect.width / 2 - w / 2;
  let top = anchorRect.top + anchorRect.height / 2 - h / 2;
  left = Math.min(Math.max(margin, left), vw - w - margin);
  top = Math.min(Math.max(margin, top), vh - h - margin);
  return { left, top, width: w, height: h };
};

export const TaskStatsPopover = ({ taskId, anchorRef, open, onKeepOpen, onRequestClose }) => {
  const api = React.useContext(ApiContext);
  const popupRef = useRef(null);
  const root = cn("task-stats-popover");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [pos, setPos] = useState({ left: 0, top: 0, width: POPOVER_WIDTH, height: 0 });
  const [placed, setPlaced] = useState(false);

  const applyPosition = useCallback(() => {
    const anchor = anchorRef?.current;
    const popup = popupRef.current;
    if (!anchor || !popup) return false;
    const next = clampPosition(anchor.getBoundingClientRect(), popup.offsetWidth || POPOVER_WIDTH, popup.offsetHeight);
    setPos(next);
    return true;
  }, [anchorRef]);

  useEffect(() => {
    if (!open) {
      setStats(null);
      setError("");
      setPlaced(false);
      return undefined;
    }
    let cancelled = false;
    setError("");
    setPlaced(false);
    api
      .callApi("tasks-center-stats", { params: { pk: taskId }, suppressError: true })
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
      });
    return () => {
      cancelled = true;
    };
  }, [api, open, taskId]);

  const hasPayload = !!stats || !!error;

  useLayoutEffect(() => {
    if (!open || !hasPayload) {
      setPlaced(false);
      return undefined;
    }
    if (applyPosition()) {
      setPlaced(true);
    }
    return undefined;
  }, [open, hasPayload, stats, error, applyPosition]);

  useEffect(() => {
    if (!open || !placed) return undefined;
    const onWin = () => applyPosition();
    window.addEventListener("resize", onWin);
    window.addEventListener("scroll", onWin, true);
    return () => {
      window.removeEventListener("resize", onWin);
      window.removeEventListener("scroll", onWin, true);
    };
  }, [open, placed, applyPosition]);

  if (!open || !hasPayload) return null;

  const statsPath = stats?.detail_url || TASK_STATS_PATH(taskId);

  const body = (
    <div
      ref={popupRef}
      className={root.mod({ placed }).toClassName()}
      style={{
        left: placed ? pos.left : 0,
        top: placed ? pos.top : 0,
        maxWidth: pos.width,
      }}
      onMouseEnter={onKeepOpen}
      onMouseLeave={onRequestClose}
    >
      <div className={root.elem("header").toClassName()}>
        <span className={root.elem("title").toClassName()}>任务统计</span>
        {stats?.project_title ? <span className={root.elem("status").toClassName()}>{stats.project_title}</span> : null}
      </div>
      {error ? <div className={cn("task-stats-panel").elem("empty").toClassName()}>{error}</div> : null}
      {stats ? (
        <>
          <TaskStatsPanel stats={stats} variant="compact" />
          <a
            className={root.elem("detail").toClassName()}
            href={statsPath}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            查看完整统计
          </a>
        </>
      ) : null}
    </div>
  );

  return createPortal(body, document.body);
};

export const useStatsHover = () => {
  const closeTimer = useRef(null);
  const [open, setOpen] = useState(false);

  const clearClose = () => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const onKeepOpen = () => {
    clearClose();
    setOpen(true);
  };

  const onRequestClose = () => {
    clearClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  useEffect(
    () => () => {
      clearClose();
    },
    [],
  );

  return { open, onKeepOpen, onRequestClose };
};
