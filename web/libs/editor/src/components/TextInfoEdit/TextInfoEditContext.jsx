import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import {
  applyAnnotationMarkdownPreview,
  applyTextContentToStore,
  canAnnotatorEditTextInfo,
  getTextInfoEditableContent,
  isPdfMarkdownEditorTask,
  refreshTextInfoContentForSelectedAnnotation,
  saveTextInfoContent,
  shouldAutoOpenMarkdownEditor,
} from "../../utils/textInfoEdit";

const TextInfoEditContext = createContext(null);

export const TextInfoEditProvider = observer(function TextInfoEditProvider({ store, children }) {
  const [isOpen, setIsOpen] = useState(() => shouldAutoOpenMarkdownEditor(store));
  const [content, setContent] = useState("");
  const [baseline, setBaseline] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const taskId = store?.task?.id;
  const selectedAnnotationId = store?.annotationStore?.selected?.id;
  const selectedAnnotationPk = store?.annotationStore?.selected?.pk;
  const editable = canAnnotatorEditTextInfo(store);
  const pdfMdEditorMode = isPdfMarkdownEditorTask(store);
  const autoOpen = shouldAutoOpenMarkdownEditor(store);

  const reloadContent = useCallback(() => {
    setError("");
    const next = getTextInfoEditableContent(store?.task?.dataObj, store);
    setContent(next);
    setBaseline(next);
    if (store && isPdfMarkdownEditorTask(store)) {
      refreshTextInfoContentForSelectedAnnotation(store);
    }
    return next;
  }, [store]);

  useEffect(() => {
    setIsOpen(autoOpen);
    reloadContent();
  }, [taskId, autoOpen, reloadContent]);

  useEffect(() => {
    if (taskId == null) return;
    reloadContent();
  }, [taskId, selectedAnnotationId, selectedAnnotationPk, reloadContent]);

  useEffect(() => {
    const syncBaselineAfterSave = (event) => {
      setError("");
      let next = getTextInfoEditableContent(store?.task?.dataObj, store);
      const saved = event?.detail?.markdownContent;
      if (!next && typeof saved === "string" && saved.length > 0) {
        next = saved;
      }
      setContent(next);
      setBaseline(next);
      if (store && isPdfMarkdownEditorTask(store)) {
        applyAnnotationMarkdownPreview(store, next);
      }
      if (store) store._textInfoEditDirty = false;
    };

    window.addEventListener("annotation-content-saved", syncBaselineAfterSave);
    return () => window.removeEventListener("annotation-content-saved", syncBaselineAfterSave);
  }, [store, reloadContent]);

  const isDirty = content !== baseline;

  const openEditor = useCallback(() => {
    if (!editable) return;
    const next = getTextInfoEditableContent(store?.task?.dataObj, store);
    setContent(next);
    setBaseline(next);
    setError("");
    setIsOpen(true);
  }, [editable, store]);

  const closeEditor = useCallback(() => {
    if (isDirty && !window.confirm("有未保存的修改，确定关闭编辑窗口吗？")) {
      return;
    }
    if (store && isDirty) {
      applyAnnotationMarkdownPreview(store, baseline);
    }
    setIsOpen(false);
    setError("");
  }, [isDirty, store, baseline]);

  useEffect(() => {
    if (store) {
      store._textInfoEditContent = isOpen ? content : null;
      store._textInfoEditDirty = isOpen && content !== baseline;
    }
  }, [store, isOpen, content, baseline]);

  useEffect(() => {
    if (!store || !isOpen || content === baseline) return;
    const annotation = store.annotationStore?.selected;
    if (annotation && typeof annotation.setLocalUpdate === "function") {
      annotation.setLocalUpdate(true);
    }
  }, [store, isOpen, content, baseline]);

  useEffect(() => {
    if (!isOpen || !store) return undefined;

    const handle = window.setTimeout(() => {
      applyAnnotationMarkdownPreview(store, content);
    }, 50);

    return () => window.clearTimeout(handle);
  }, [isOpen, content, store]);

  const save = useCallback(async () => {
    if (!store || saving) return;
    setSaving(true);
    setError("");
    try {
      await saveTextInfoContent(store, content);
      setBaseline(content);
    } catch (e) {
      setError(e?.message || "保存失败");
      throw e;
    } finally {
      setSaving(false);
    }
  }, [store, content, saving]);

  const value = useMemo(
    () => ({
      isOpen,
      editable,
      pdfMdEditorMode,
      autoOpen,
      content,
      setContent,
      isDirty,
      saving,
      error,
      openEditor,
      closeEditor,
      save,
    }),
    [isOpen, editable, pdfMdEditorMode, autoOpen, content, isDirty, saving, error, openEditor, closeEditor, save],
  );

  return <TextInfoEditContext.Provider value={value}>{children}</TextInfoEditContext.Provider>;
});

export function useTextInfoEdit() {
  return useContext(TextInfoEditContext);
}
