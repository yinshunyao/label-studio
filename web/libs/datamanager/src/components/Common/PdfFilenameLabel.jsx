import { getTaskPdfFilename, isTaskPdf } from "../../utils/helpers";

const defaultStyle = {
  display: "inline-block",
  maxWidth: "140px",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontSize: 12,
  lineHeight: "16px",
  color: "var(--color-neutral-content-subtle, #666)",
};

export const PdfFilenameLabel = ({ task, fallbackSrc, style, className, centered = false }) => {
  if (!isTaskPdf(task)) return null;

  const filename = getTaskPdfFilename(task, fallbackSrc);
  if (!filename) return null;

  const mergedStyle = centered
    ? {
        ...defaultStyle,
        maxWidth: "100%",
        whiteSpace: "normal",
        wordBreak: "break-all",
        textAlign: "center",
        ...style,
      }
    : { ...defaultStyle, ...style };

  return (
    <span title={filename} className={className} style={mergedStyle}>
      {filename}
    </span>
  );
};
