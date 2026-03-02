import { getRoot } from "mobx-state-tree";
import { AnnotationPreview } from "../Common/AnnotationPreview/AnnotationPreview";
import { AnnotationOverlay } from "./AnnotationOverlay";
import { cn } from "../../utils/bem";
import { useState, useEffect } from "react";
import { resolveImagePreviewURLWithMode } from "../../utils/helpers";

export const IMAGE_SIZE_COEFFICIENT = 8;

// 获取显示标注框设置
const getShowAnnotations = () => {
  const saved = localStorage.getItem("dm:show-annotations");
  return saved !== null ? saved === "true" : true; // 默认true
};

// 使用React组件来支持hooks
const ImageDataGroupComponent = ({ value, original, alias, columnCount }) => {
  const root = getRoot(original);
  const imageHeight = ImageDataGroup.height * Math.max(1, IMAGE_SIZE_COEFFICIENT - columnCount);

  // 监听显示标注框设置变化
  const [showAnnotations, setShowAnnotations] = useState(getShowAnnotations);

  useEffect(() => {
    const handleChange = (e) => {
      setShowAnnotations(e.detail);
    };
    window.addEventListener("dm:show-annotations:changed", handleChange);
    return () => window.removeEventListener("dm:show-annotations:changed", handleChange);
  }, []);

  // 判断是否显示标注框：需要同时满足：
  // 1. 有标注结果（original.total_annotations > 0）
  // 2. 用户设置了显示标注框（showAnnotations === true）
  // 3. root.showPreviews为true（原有逻辑）
  const shouldShowAnnotations = original.total_annotations > 0 && showAnnotations && root.showPreviews;

  // 如果有标注结果且需要显示标注框，使用自定义绘制组件
  const hasAnnotation = original.total_annotations > 0 && original.annotations && original.annotations[0];

  return !shouldShowAnnotations ? (
    <div className={cn("grid-image-wrapper").toClassName()} style={{ cursor: "pointer" }}>
      <img src={value} width="auto" style={{ height: imageHeight }} alt="" />
    </div>
  ) : hasAnnotation ? (
    <div style={{ cursor: "pointer", width: "100%", height: imageHeight, overflow: "hidden" }}>
      <AnnotationOverlay
        imageSrc={value}
        annotation={original.annotations[0]}
        style={{ width: "100%", height: imageHeight, objectFit: "contain" }}
      />
    </div>
  ) : (
    <div style={{ cursor: "pointer" }}>
      <AnnotationPreview
        task={original}
        annotation={original.annotations[0]}
        name={alias}
        width="100%"
        size="large"
        fallbackImage={value}
        height={ImageDataGroup.height}
      />
    </div>
  );
};

// 保持原有API兼容性
export const ImageDataGroup = (column) => {
  const {
    value,
    original,
    field: { alias },
    columnCount,
  } = column;

  let imgSrc = value;
  if (!imgSrc && original?.data) {
    imgSrc = original.data.data_file || null;
  }
  imgSrc = resolveImagePreviewURLWithMode(imgSrc, { imageMode: "preview" }) ?? imgSrc;

  return <ImageDataGroupComponent value={imgSrc} original={original} alias={alias} columnCount={columnCount} />;
};

ImageDataGroup.height = 150;
