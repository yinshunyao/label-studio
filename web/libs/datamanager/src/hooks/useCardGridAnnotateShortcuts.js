import { useEffect, useState } from "react";
import { batchSubmitSelectedClassification } from "../utils/classificationBatchSubmit";
import { getCardGridAnnotateMode } from "../utils/classificationQuickLabel";
import { isAnnotatorRole } from "../utils/userRole";
import { getCurrentPageTaskIds, isTypingFocusTarget, toggleSelectCurrentPage } from "../utils/gridLayoutPresets";

/**
 * 卡片网格快捷键：
 * - A/D 翻批：卡片视图下均可用（标注员浏览/标注视图，及其他角色 grid）。
 * - Ctrl/Cmd+A 全选、Ctrl/Cmd+S 提交：仅标注员标注视图。
 * @param {object} params
 * @param {import("../stores/AppStore").AppStore} params.store
 * @param {import("../stores/Tabs/tab").Tab} params.view
 * @param {(string|number)[]} params.pageIds
 * @param {() => void} params.onPrevPage
 * @param {() => void} params.onNextPage
 */
export function useCardGridAnnotateShortcuts({ store, view, pageIds, onPrevPage, onNextPage }) {
  const [annotateMode, setAnnotateMode] = useState(() => getCardGridAnnotateMode());

  useEffect(() => {
    const onModeChanged = (e) => {
      setAnnotateMode(e.detail === "annotate" ? "annotate" : "browse");
    };
    window.addEventListener("dm:card-grid-mode:changed", onModeChanged);
    return () => window.removeEventListener("dm:card-grid-mode:changed", onModeChanged);
  }, []);

  const isGrid = view?.type === "grid";
  const isAnnotator = isAnnotatorRole({ store });
  const pageNavEnabled = isGrid;
  const annotateShortcutsEnabled = isAnnotator && annotateMode === "annotate" && isGrid;

  useEffect(() => {
    if (!pageNavEnabled) return;

    const onKeyDown = (e) => {
      if (isTypingFocusTarget()) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key?.toLowerCase();

      if (!mod && key === "a") {
        e.preventDefault();
        onPrevPage?.();
        return;
      }

      if (!mod && key === "d") {
        e.preventDefault();
        onNextPage?.();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pageNavEnabled, onPrevPage, onNextPage]);

  useEffect(() => {
    if (!annotateShortcutsEnabled) return;

    const onKeyDown = (e) => {
      if (isTypingFocusTarget()) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key?.toLowerCase();

      if (mod && key === "a") {
        e.preventDefault();
        const currentPageIds = getCurrentPageTaskIds(store?.currentView?.dataStore);
        toggleSelectCurrentPage(view.selected, currentPageIds.length ? currentPageIds : pageIds);
        return;
      }

      if (mod && key === "s") {
        e.preventDefault();
        batchSubmitSelectedClassification(store);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [annotateShortcutsEnabled, store, view, pageIds]);
}
