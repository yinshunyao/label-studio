import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { cn } from "../../utils/bem";
import { renderPdfToPageUrls, resolvePdfUrl } from "../../utils/pdfPages";
import { useTextInfoEdit } from "./TextInfoEditContext";
import { TextInfoEditPanel } from "./TextInfoEditPanel";
import { useLinkedScroll } from "./useLinkedScroll";
import "./TextInfoEdit.scss";

function isPdfMarkdownTask(store) {
  const dataObj = store?.task?.dataObj;
  if (!dataObj) return false;

  const renderType = String(dataObj.text_render_type || "").toLowerCase();
  return renderType === "markdown" && Boolean(dataObj.pdf || dataObj.pdf_data_file);
}

const PdfReferencePane = ({ store }) => {
  const dataObj = store?.task?.dataObj ?? {};
  const pdfUrl = resolvePdfUrl(dataObj);
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pdfUrl) {
      setPages([]);
      setError("");
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    setPages([]);

    renderPdfToPageUrls(pdfUrl)
      .then((pageUrls) => {
        if (cancelled) return;
        setPages(pageUrls || []);
        if (!pageUrls?.length) setError("未能渲染 PDF 页面");
      })
      .catch((err) => {
        if (!cancelled) setError(String(err?.message || err || "PDF 加载失败"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  return (
    <div className={cn("text-info-pdf-md").elem("pdf").toClassName()}>
      <div className={cn("text-info-pdf-md").elem("pane-header").toClassName()}>
        <span>原始 PDF</span>
      </div>
      <div className={cn("text-info-pdf-md").elem("pdf-body").toClassName()}>
        {!pdfUrl ? <div className={cn("text-info-pdf-md").elem("empty").toClassName()}>暂无 PDF 文件</div> : null}
        {loading ? <div className={cn("text-info-pdf-md").elem("empty").toClassName()}>正在加载 PDF...</div> : null}
        {error ? <div className={cn("text-info-pdf-md").elem("error").toClassName()}>{error}</div> : null}
        {pages.map((src, index) => (
          <img
            key={`${src}-${index}`}
            className={cn("text-info-pdf-md").elem("pdf-page").toClassName()}
            src={src}
            alt={`PDF 第 ${index + 1} 页`}
          />
        ))}
      </div>
    </div>
  );
};

export const TextInfoSplitLayout = observer(({ store, children }) => {
  const { isOpen } = useTextInfoEdit();
  const previewRef = useRef(null);
  const editorRef = useRef(null);
  const pdfMarkdownMode = isPdfMarkdownTask(store);

  const { syncFromEditor } = useLinkedScroll({
    enabled: isOpen && !pdfMarkdownMode,
    previewRef,
    editorRef,
  });

  if (!isOpen) {
    return children;
  }

  if (pdfMarkdownMode) {
    return (
      <div className={cn("text-info-pdf-md").toClassName()}>
        <PdfReferencePane store={store} />
        <div className={cn("text-info-pdf-md").elem("workspace").toClassName()}>
          <TextInfoEditPanel store={store} editorRef={editorRef} syncFromEditor={syncFromEditor} />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("text-info-split").toClassName()}>
      <div ref={previewRef} className={cn("text-info-split").elem("preview").toClassName()} data-text-info-preview-pane>
        {children}
      </div>
      <div className={cn("text-info-split").elem("editor").toClassName()}>
        <TextInfoEditPanel store={store} editorRef={editorRef} syncFromEditor={syncFromEditor} />
      </div>
    </div>
  );
});
