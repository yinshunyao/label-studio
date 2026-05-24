import { useRef, useEffect, useState, useCallback } from "react";
import { formatPreannotateLabel } from "../../utils/preannotatePreview";
import { formatImagePixelSize, resolveImagePixelDimensions } from "../../utils/imageDimensions";

/**
 * contain：完整显示（可上下/左右留白）；cover：铺满画布（裁剪溢出部分）
 */
function computeImageFit(naturalW, naturalH, boxW, boxH, mode = "contain") {
  if (!naturalW || !naturalH || !boxW || !boxH) {
    return { drawW: boxW, drawH: boxH, offsetX: 0, offsetY: 0, scale: 1 };
  }
  const scale =
    mode === "cover"
      ? Math.max(boxW / naturalW, boxH / naturalH)
      : Math.min(boxW / naturalW, boxH / naturalH);
  const drawW = naturalW * scale;
  const drawH = naturalH * scale;
  return {
    drawW,
    drawH,
    offsetX: (boxW - drawW) / 2,
    offsetY: (boxH - drawH) / 2,
    scale,
  };
}

function drawLabelOnBox(ctx, text, pixelX, pixelY, strokeColor) {
  if (!text) return;
  const font = "bold 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.font = font;
  const textMetrics = ctx.measureText(text);
  const textWidth = textMetrics.width;
  const textHeight = 14;
  const padding = 3;
  const labelY = Math.max(pixelY - textHeight - padding * 2, 0);

  ctx.fillStyle = strokeColor;
  ctx.fillRect(pixelX, labelY, textWidth + padding * 2, textHeight + padding * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, pixelX + padding, labelY + textHeight - 2);
}

function drawTextBlock(ctx, lines, boxW, boxH, align = "right", vertical = "bottom") {
  if (!lines?.length) return;

  const padding = 6;
  const lineHeight = 14;
  const font = "11px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.font = font;

  let maxWidth = 0;
  lines.forEach((line) => {
    maxWidth = Math.max(maxWidth, ctx.measureText(line).width);
  });

  const blockHeight = lines.length * lineHeight + padding;
  const blockWidth = maxWidth + padding * 2;
  const blockX = align === "left" ? padding : boxW - blockWidth - padding;
  const blockY = vertical === "top" ? padding : boxH - blockHeight - padding;

  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(blockX, blockY, blockWidth, blockHeight);

  ctx.fillStyle = "#ffffff";
  lines.forEach((line, index) => {
    const textY = blockY + padding + (index + 1) * lineHeight - 3;
    const textX = align === "left" ? blockX + padding : blockX + padding;
    ctx.fillText(line, textX, textY);
  });
}

export const AnnotationOverlay = ({
  imageSrc,
  annotation,
  classificationLines = [],
  imageFilename = "",
  showGeometry = true,
  imageFit = "contain",
  style,
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imgElement, setImgElement] = useState(null);
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
  const [pixelSizeLabel, setPixelSizeLabel] = useState("");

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

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;

    const update = () => {
      setBoxSize({ w: el.clientWidth, h: el.clientHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPixelSizeLabel("");

    (async () => {
      const natural =
        imageLoaded && imgElement
          ? { width: imgElement.naturalWidth, height: imgElement.naturalHeight }
          : null;
      const dims = await resolveImagePixelDimensions(imageSrc, natural);
      if (!cancelled && dims) {
        setPixelSizeLabel(formatImagePixelSize(dims.width, dims.height));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [imageSrc, imageLoaded, imgElement]);

  const paint = useCallback(() => {
    if (!imageLoaded || !imgElement || !canvasRef.current || !boxSize.w || !boxSize.h) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const boxW = boxSize.w;
    const boxH = boxSize.h;

    canvas.width = boxW;
    canvas.height = boxH;

    const { drawW, drawH, offsetX, offsetY, scale } = computeImageFit(
      imgElement.naturalWidth,
      imgElement.naturalHeight,
      boxW,
      boxH,
      imageFit,
    );

    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(0, 0, boxW, boxH);
    ctx.drawImage(imgElement, offsetX, offsetY, drawW, drawH);

    const result = annotation?.result || [];
    const naturalW = imgElement.naturalWidth;
    const naturalH = imgElement.naturalHeight;

    const toPixel = (xPct, yPct, originalWidth, originalHeight) => {
      const ow = originalWidth || naturalW;
      const oh = originalHeight || naturalH;
      const xNat = (xPct / 100) * ow;
      const yNat = (yPct / 100) * oh;
      return {
        x: offsetX + xNat * scale,
        y: offsetY + yNat * scale,
      };
    };

    if (showGeometry && result.length) {
      result.forEach((item) => {
        if (!item?.value || !item?.type) return;

        const type = String(item.type).toLowerCase();
        if (type === "choices" || type === "taxonomy") return;

        const value = item.value;
        const score = item.score;
        const strokeColor = value.strokeColor || value.strokecolor || "#f48a42";
        const strokeWidth = value.strokeWidth || value.strokewidth || 2;
        const originalWidth = value.original_width || naturalW;
        const originalHeight = value.original_height || naturalH;

        const labels =
          value.rectanglelabels ||
          value.polygonlabels ||
          value.keypointlabels ||
          value.brushlabels ||
          value.labels ||
          value.label ||
          [];
        const labelText = formatPreannotateLabel(labels, score);

        if (type === "rectanglelabels" || type === "rectangle" || type === "rectangleregion") {
          const x = value.x || 0;
          const y = value.y || 0;
          const width = value.width || 0;
          const height = value.height || 0;
          const { x: pixelX, y: pixelY } = toPixel(x, y, originalWidth, originalHeight);
          const pixelWidth = (width / 100) * (originalWidth || naturalW) * scale;
          const pixelHeight = (height / 100) * (originalHeight || naturalH) * scale;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidth;
          ctx.strokeRect(pixelX, pixelY, pixelWidth, pixelHeight);
          drawLabelOnBox(ctx, labelText, pixelX, pixelY, strokeColor);
          return;
        }

        if (type === "polygonlabels" || type === "polygon") {
          const points = value.points;
          if (!Array.isArray(points) || points.length < 4) return;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidth;
          ctx.beginPath();
          for (let i = 0; i < points.length; i += 2) {
            const { x: px, y: py } = toPixel(points[i], points[i + 1], originalWidth, originalHeight);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          if (value.closed !== false) ctx.closePath();
          ctx.stroke();
          const { x: anchorX, y: anchorY } = toPixel(points[0], points[1], originalWidth, originalHeight);
          drawLabelOnBox(ctx, labelText, anchorX, anchorY, strokeColor);
          return;
        }

        if (type === "keypointlabels" || type === "keypoint") {
          const x = value.x ?? 0;
          const y = value.y ?? 0;
          const { x: pixelX, y: pixelY } = toPixel(x, y, originalWidth, originalHeight);
          const radius = Math.max(3, ((value.width || 1) / 100) * (originalWidth || naturalW) * scale * 0.5);
          ctx.fillStyle = strokeColor;
          ctx.beginPath();
          ctx.arc(pixelX, pixelY, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1;
          ctx.stroke();
          drawLabelOnBox(ctx, labelText, pixelX, pixelY, strokeColor);
          return;
        }

        if (type === "brushlabels" || type === "brush") {
          const points = value.points;
          if (!Array.isArray(points) || points.length < 4) return;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidth;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          for (let i = 0; i < points.length; i += 2) {
            const { x: px, y: py } = toPixel(points[i], points[i + 1], originalWidth, originalHeight);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          const { x: anchorX, y: anchorY } = toPixel(points[0], points[1], originalWidth, originalHeight);
          drawLabelOnBox(ctx, labelText, anchorX, anchorY, strokeColor);
        }
      });
    }

    // 图像尺寸：左上；文件名：左下；分类：右上
    if (pixelSizeLabel) {
      drawTextBlock(ctx, [pixelSizeLabel], boxW, boxH, "left", "top");
    }
    if (imageFilename) {
      drawTextBlock(ctx, [imageFilename], boxW, boxH, "left", "bottom");
    }
    if (classificationLines?.length) {
      drawTextBlock(ctx, classificationLines, boxW, boxH, "right", "top");
    }
  }, [
    imageLoaded,
    imgElement,
    annotation,
    boxSize,
    showGeometry,
    classificationLines,
    imageFilename,
    pixelSizeLabel,
    imageFit,
  ]);

  useEffect(() => {
    paint();
  }, [paint]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        ...style,
      }}
    >
      {!imageLoaded ? (
        <img
          src={imageSrc}
          alt=""
          style={{
            width: "100%",
            height: "100%",
            objectFit: imageFit,
            objectPosition: "center",
            display: "block",
            background: "#f4f4f5",
          }}
        />
      ) : (
        <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "100%" }} />
      )}
    </div>
  );
};
