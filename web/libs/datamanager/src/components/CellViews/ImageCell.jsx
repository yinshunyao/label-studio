import { getRoot } from "mobx-state-tree";
import { AnnotationPreview } from "../Common/AnnotationPreview/AnnotationPreview";
import { resolveImagePreviewURLWithMode } from "../../utils/helpers";
import { getTaskPreviewAnnotation, taskHasPreviewResult } from "../../utils/preannotatePreview";

const imgDefaultProps = { crossOrigin: "anonymous" };

export const ImageCell = (column) => {
  const {
    original,
    value,
    column: { alias },
  } = column;
  const root = getRoot(original);

  const category = root.dataSourceCategory;
  if (category && category !== "image") return null;

  const previewAnnotation = getTaskPreviewAnnotation(original);
  const renderImagePreview = !taskHasPreviewResult(original) || !root.showPreviews;
  let imgSrc = Array.isArray(value) ? value[0] : value;

  if (!imgSrc && original.data) {
    imgSrc = original.data.data_file || null;
  }
  imgSrc = resolveImagePreviewURLWithMode(imgSrc, { imageMode: "minimal" }) ?? imgSrc;

  if (!imgSrc) return null;

  return renderImagePreview ? (
    <img
      {...imgDefaultProps}
      key={imgSrc}
      src={imgSrc}
      alt="Data"
      style={{
        maxHeight: "100%",
        maxWidth: "100px",
        objectFit: "contain",
        borderRadius: 3,
      }}
    />
  ) : (
    <AnnotationPreview
      task={original}
      annotation={previewAnnotation}
      config={getRoot(original).SDK}
      name={alias}
      variant="120x120"
      fallbackImage={imgSrc}
      style={{
        maxHeight: "100%",
        maxWidth: "100px",
        objectFit: "contain",
        borderRadius: 3,
      }}
    />
  );
};
