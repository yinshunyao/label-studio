import { getRoot } from "mobx-state-tree";
import { AnnotationOverlay } from "./AnnotationOverlay";
import { cn } from "../../utils/bem";
import { useState, useEffect } from "react";
import { isTaskPdf, resolveImagePreviewURLWithMode } from "../../utils/helpers";
import { PdfFilenameLabel } from "../Common/PdfFilenameLabel";
import {
  getTaskPreviewAnnotation,
  getClassificationCornerLines,
  getTaskImageFilename,
  taskHasPreviewResult,
} from "../../utils/preannotatePreview";

export const IMAGE_SIZE_COEFFICIENT = 8;

const getShowAnnotations = () => {
  const saved = localStorage.getItem("dm:show-annotations");
  return saved !== null ? saved === "true" : true;
};

const ImageDataGroupComponent = ({ value, original, columnCount }) => {
  const root = getRoot(original);
  const minHeight = ImageDataGroup.height * Math.max(1, IMAGE_SIZE_COEFFICIENT - columnCount);

  const [showAnnotations, setShowAnnotations] = useState(getShowAnnotations);

  useEffect(() => {
    const handleChange = (e) => {
      setShowAnnotations(e.detail);
    };
    window.addEventListener("dm:show-annotations:changed", handleChange);
    return () => window.removeEventListener("dm:show-annotations:changed", handleChange);
  }, []);

  const previewAnnotation = getTaskPreviewAnnotation(original);
  const hasPreview = taskHasPreviewResult(original);
  const imageFilename = getTaskImageFilename(original, value);
  const showGeometry = hasPreview && showAnnotations && root.showPreviews;
  const classificationLines = showAnnotations ? getClassificationCornerLines(original) : [];

  return (
    <div
      className={cn("grid-image-wrapper").toClassName()}
      style={{
        cursor: "pointer",
        width: "100%",
        height: "100%",
        flex: 1,
        minHeight: 0,
      }}
    >
      <AnnotationOverlay
        imageSrc={value}
        annotation={previewAnnotation}
        imageFilename={imageFilename}
        showGeometry={showGeometry}
        classificationLines={classificationLines}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
};

export const ImageDataGroup = (column) => {
  const {
    value,
    original,
    field: { alias },
    columnCount,
  } = column;

  let imgSrc = value;
  if (!imgSrc && original?.data) {
    imgSrc = original.data.data_file || original.data.pdf || null;
  }

  if (isTaskPdf(original)) {
    const minHeight = ImageDataGroup.height * Math.max(1, IMAGE_SIZE_COEFFICIENT - columnCount);
    return (
      <div
        className={cn("grid-image-wrapper").toClassName()}
        style={{
          width: "100%",
          height: "100%",
          flex: 1,
          minHeight,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 8,
        }}
      >
        <PdfFilenameLabel task={original} fallbackSrc={imgSrc} centered />
      </div>
    );
  }

  imgSrc = resolveImagePreviewURLWithMode(imgSrc, { imageMode: "preview" }) ?? imgSrc;

  return <ImageDataGroupComponent value={imgSrc} original={original} columnCount={columnCount} />;
};

ImageDataGroup.height = 150;
