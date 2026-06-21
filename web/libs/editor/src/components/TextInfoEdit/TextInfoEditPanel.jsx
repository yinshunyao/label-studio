import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Markdown } from "../Markdown/Markdown";
import { rewriteMarkdownImageUrls } from "../../utils/textInfoMarkdown";
import { useTextInfoEdit } from "./TextInfoEditContext";
import "./TextInfoEdit.scss";

export const TextInfoEditPanel = observer(({ store, editorRef: editorRefProp, syncFromEditor }) => {
  const { isOpen, content, setContent, isDirty, saving, error, closeEditor, save } = useTextInfoEdit();
  const [mode, setMode] = useState("source");
  const localEditorRef = useRef(null);
  const editorRef = editorRefProp || localEditorRef;
  const gutterRef = useRef(null);

  useEffect(() => {
    const editor = editorRef.current;
    const gutter = gutterRef.current;
    if (!editor || !gutter) return undefined;

    const syncGutter = () => {
      gutter.scrollTop = editor.scrollTop;
    };

    editor.addEventListener("scroll", syncGutter, { passive: true });
    return () => editor.removeEventListener("scroll", syncGutter);
  }, [isOpen, content, editorRef, mode]);

  if (!isOpen) return null;

  const lineCount = Math.max(1, content.split("\n").length);
  const previewContent = rewriteMarkdownImageUrls(content, store?.task?.dataObj ?? {});

  const handleSave = async () => {
    try {
      await save();
    } catch {
      // error shown in panel
    }
  };

  return (
    <div className={cn("text-info-edit").toClassName()}>
      <div className={cn("text-info-edit").elem("header").toClassName()}>
        <span className={cn("text-info-edit").elem("title").toClassName()}>Markdown 校对</span>
        <span className={cn("text-info-edit").elem("meta").toClassName()}>{lineCount} 行</span>
        <div
          className={cn("text-info-edit").elem("mode-switch").toClassName()}
          role="tablist"
          aria-label="Markdown 工作区模式"
        >
          <button
            type="button"
            className={cn("text-info-edit")
              .elem("mode-button")
              .mod({ active: mode === "source" })
              .toClassName()}
            onClick={() => setMode("source")}
            aria-selected={mode === "source"}
            role="tab"
          >
            源码编辑
          </button>
          <button
            type="button"
            className={cn("text-info-edit")
              .elem("mode-button")
              .mod({ active: mode === "preview" })
              .toClassName()}
            onClick={() => setMode("preview")}
            aria-selected={mode === "preview"}
            role="tab"
          >
            阅读器预览
          </button>
        </div>
        <div className={cn("text-info-edit").elem("actions").toClassName()}>
          <Button size="small" look="string" variant="neutral" onClick={closeEditor} disabled={saving}>
            关闭
          </Button>
          <Button size="small" variant="primary" onClick={handleSave} waiting={saving} disabled={!isDirty || saving}>
            保存
          </Button>
        </div>
      </div>
      {error ? <div className={cn("text-info-edit").elem("error").toClassName()}>{error}</div> : null}
      {mode === "source" ? (
        <div className={cn("text-info-edit").elem("body").toClassName()}>
          <div ref={gutterRef} className={cn("text-info-edit").elem("gutter").toClassName()} aria-hidden="true">
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i + 1} className={cn("text-info-edit").elem("gutter-line").toClassName()}>
                {i + 1}
              </div>
            ))}
          </div>
          <textarea
            ref={editorRef}
            className={cn("text-info-edit").elem("textarea").toClassName()}
            value={content}
            spellCheck={false}
            aria-label="Markdown 源码编辑"
            onChange={(e) => setContent(e.target.value)}
            onKeyUp={syncFromEditor}
            onClick={syncFromEditor}
          />
        </div>
      ) : (
        <div className={cn("text-info-edit").elem("preview").toClassName()} role="tabpanel">
          <Markdown text={previewContent || ""} allowHtml />
        </div>
      )}
    </div>
  );
});
