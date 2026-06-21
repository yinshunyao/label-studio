import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  applyTextContentToStore,
  canAnnotatorEditTextInfo,
  getTextInfoEditableContent,
  saveTextInfoContent,
} from "../../utils/textInfoEdit";

const TextInfoEditContext = createContext(null);

export function TextInfoEditProvider({ store, children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [content, setContent] = useState("");
  const [baseline, setBaseline] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const taskId = store?.task?.id;
  const editable = canAnnotatorEditTextInfo(store);

  useEffect(() => {
    setIsOpen(false);
    setError("");
    const next = getTextInfoEditableContent(store?.task?.dataObj);
    setContent(next);
    setBaseline(next);
  }, [taskId]);

  const isDirty = content !== baseline;

  const openEditor = useCallback(() => {
    if (!editable) return;
    const next = getTextInfoEditableContent(store?.task?.dataObj);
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
      applyTextContentToStore(store, baseline);
    }
    setIsOpen(false);
    setError("");
  }, [isDirty, store, baseline]);

  useEffect(() => {
    if (!isOpen || !store) return undefined;

    const handle = window.setTimeout(() => {
      applyTextContentToStore(store, content);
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
      content,
      setContent,
      isDirty,
      saving,
      error,
      openEditor,
      closeEditor,
      save,
    }),
    [isOpen, editable, content, isDirty, saving, error, openEditor, closeEditor, save],
  );

  return <TextInfoEditContext.Provider value={value}>{children}</TextInfoEditContext.Provider>;
}

export function useTextInfoEdit() {
  return useContext(TextInfoEditContext);
}
