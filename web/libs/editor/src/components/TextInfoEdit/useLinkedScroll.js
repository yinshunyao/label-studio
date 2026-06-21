import { useCallback, useEffect, useRef } from "react";

const LOCK_MS = 50;

function getScrollRatio(el) {
  if (!el) return 0;
  const max = Math.max(0, el.scrollHeight - el.clientHeight);
  if (max <= 0) return 0;
  return el.scrollTop / max;
}

function setScrollRatio(el, ratio) {
  if (!el) return;
  const max = Math.max(0, el.scrollHeight - el.clientHeight);
  el.scrollTop = Math.max(0, Math.min(1, ratio)) * max;
}

function getPreviewScroller(previewPane) {
  if (!previewPane) return null;
  return previewPane;
}

export function useLinkedScroll({ enabled, previewRef, editorRef }) {
  const syncLockRef = useRef(null);
  const lockTimerRef = useRef(0);

  const setLock = useCallback((source) => {
    syncLockRef.current = source;
    window.clearTimeout(lockTimerRef.current);
    lockTimerRef.current = window.setTimeout(() => {
      syncLockRef.current = null;
    }, LOCK_MS);
  }, []);

  const syncFromEditor = useCallback(() => {
    if (syncLockRef.current === "preview") return;

    const editor = editorRef.current;
    const preview = previewRef.current;
    const scroller = getPreviewScroller(preview);
    if (!editor || !scroller) return;

    setLock("editor");
    setScrollRatio(scroller, getScrollRatio(editor));
  }, [previewRef, editorRef, setLock]);

  const syncFromPreview = useCallback(() => {
    if (syncLockRef.current === "editor") return;

    const editor = editorRef.current;
    const preview = previewRef.current;
    const scroller = getPreviewScroller(preview);
    if (!editor || !scroller) return;

    setLock("preview");
    setScrollRatio(editor, getScrollRatio(scroller));
  }, [previewRef, editorRef, setLock]);

  useEffect(() => {
    if (!enabled) return undefined;

    let disposed = false;
    let previewEl = null;
    let editorEl = null;

    const onEditorScroll = () => syncFromEditor();
    const onPreviewScroll = () => syncFromPreview();

    const attach = () => {
      if (disposed) return;

      previewEl = previewRef.current;
      editorEl = editorRef.current;

      if (!previewEl || !editorEl) {
        requestAnimationFrame(attach);
        return;
      }

      previewEl.addEventListener("scroll", onPreviewScroll, { passive: true });
      editorEl.addEventListener("scroll", onEditorScroll, { passive: true });
    };

    attach();

    return () => {
      disposed = true;
      window.clearTimeout(lockTimerRef.current);
      previewEl?.removeEventListener("scroll", onPreviewScroll);
      editorEl?.removeEventListener("scroll", onEditorScroll);
    };
  }, [enabled, previewRef, editorRef, syncFromEditor, syncFromPreview]);

  return { syncFromEditor, syncFromPreview };
}
