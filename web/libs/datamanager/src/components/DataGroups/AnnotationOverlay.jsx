import { useRef, useEffect, useState } from "react";

/**
 * 在图片上绘制标注框和标签的组件
 * 只绘制边框，不填充，并显示标签文本
 */
export const AnnotationOverlay = ({ imageSrc, annotation, imageWidth, imageHeight, style }) => {
  const canvasRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imgElement, setImgElement] = useState(null);

  // 加载图片
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setImageLoaded(true);
      setImgElement(img);
    };
    img.onerror = () => {
      console.warn("Failed to load image for annotation overlay:", imageSrc);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // 绘制标注框和标签
  useEffect(() => {
    if (!imageLoaded || !imgElement || !annotation || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    // 使用图片的自然尺寸或指定的显示尺寸
    const displayWidth = imageWidth && typeof imageWidth === "number" ? imageWidth : imgElement.naturalWidth;
    const displayHeight = imageHeight && typeof imageHeight === "number" ? imageHeight : imgElement.naturalHeight;

    canvas.width = displayWidth;
    canvas.height = displayHeight;

    // 计算缩放比例
    const scaleX = displayWidth / imgElement.naturalWidth;
    const scaleY = displayHeight / imgElement.naturalHeight;

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 绘制图片
    ctx.drawImage(imgElement, 0, 0, displayWidth, displayHeight);

    // 解析标注结果
    const result = annotation.result || [];

    result.forEach((item) => {
      if (!item.value || !item.type) return;

      // 只处理矩形相关的标注类型
      const isRectangle =
        item.type === "rectanglelabels" || item.type === "rectangle" || item.type === "rectangleregion";

      if (!isRectangle) return;

      const value = item.value;
      const x = value.x || 0;
      const y = value.y || 0;
      const width = value.width || 0;
      const height = value.height || 0;

      // 获取标签文本
      const labels = value.rectanglelabels || value.labels || value.label || [];
      const labelText = Array.isArray(labels) ? labels.join(", ") : labels;

      // 获取原始图片尺寸（用于百分比转换）
      const originalWidth = value.original_width || imgElement.naturalWidth;
      const originalHeight = value.original_height || imgElement.naturalHeight;

      // 将百分比坐标转换为像素坐标（基于原始图片尺寸，然后缩放）
      const pixelX = (x / 100) * originalWidth * scaleX;
      const pixelY = (y / 100) * originalHeight * scaleY;
      const pixelWidth = (width / 100) * originalWidth * scaleX;
      const pixelHeight = (height / 100) * originalHeight * scaleY;

      // 获取颜色（从value中获取，或使用默认值）
      const strokeColor = value.strokeColor || value.strokecolor || "#f48a42";
      const strokeWidth = value.strokeWidth || value.strokewidth || 2;

      // 绘制矩形框（只绘制边框，不填充）
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeRect(pixelX, pixelY, pixelWidth, pixelHeight);

      // 绘制标签文本
      if (labelText) {
        ctx.fillStyle = strokeColor;
        ctx.font =
          "bold 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

        // 计算文本尺寸
        const textMetrics = ctx.measureText(labelText);
        const textWidth = textMetrics.width;
        const textHeight = 16;
        const padding = 4;

        // 绘制标签背景
        ctx.fillStyle = strokeColor;
        ctx.fillRect(pixelX, pixelY - textHeight - padding * 2, textWidth + padding * 2, textHeight + padding * 2);

        // 绘制标签文本
        ctx.fillStyle = "#ffffff";
        ctx.fillText(labelText, pixelX + padding, pixelY - padding);
      }
    });
  }, [imageLoaded, imgElement, annotation, imageWidth, imageHeight]);

  if (!imageLoaded) {
    return <img src={imageSrc} alt="" style={{ ...style, width: "100%", height: "auto", objectFit: "contain" }} />;
  }

  return (
    <canvas
      ref={canvasRef}
      style={{
        ...style,
        display: "block",
        maxWidth: "100%",
        height: "auto",
      }}
    />
  );
};
