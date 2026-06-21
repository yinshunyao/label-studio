import { observer } from "mobx-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@humansignal/ui";
import {
  clearPendingClassificationLabels,
  getCardGridAnnotateMode,
  setCardGridAnnotateMode,
} from "../../../utils/classificationQuickLabel";
import { isAnnotatorRole } from "../../../utils/userRole";

/**
 * 标注员：浏览视图 / 标注视图切换（须在 observer 组件内读取 currentView.type）。
 */
export const CardGridAnnotateModeButton = observer(({ store, size }) => {
  const [mode, setMode] = useState(() => getCardGridAnnotateMode());

  const urlParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const isViewMode = urlParams.get("view") === "1";
  const isQualityCheckMode = urlParams.get("quality_check") === "1";

  useEffect(() => {
    const onModeChanged = (e) => setMode(e.detail === "annotate" ? "annotate" : getCardGridAnnotateMode());
    window.addEventListener("dm:card-grid-mode:changed", onModeChanged);
    return () => window.removeEventListener("dm:card-grid-mode:changed", onModeChanged);
  }, []);

  const handleToggle = useCallback(() => {
    const next = mode === "annotate" ? "browse" : "annotate";
    setCardGridAnnotateMode(next);
    setMode(next);
    clearPendingClassificationLabels();
    if (next === "annotate" && store?.currentView?.type !== "grid") {
      store?.currentView?.setType?.("grid");
    }
    store?.currentView?.setGridPage?.(1);
    store?.currentView?.clearSelection?.();
  }, [mode, store]);

  if (!isAnnotatorRole({ store }) || isViewMode || isQualityCheckMode) return null;

  const enteringAnnotate = mode !== "annotate";
  return (
    <Button size={size} variant={enteringAnnotate ? "primary" : "neutral"} look="outlined" onClick={handleToggle}>
      {enteringAnnotate ? "标注视图" : "浏览视图"}
    </Button>
  );
});
