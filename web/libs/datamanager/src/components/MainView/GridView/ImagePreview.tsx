import { useState, useRef, useEffect, type CSSProperties, useCallback } from "react";
import { observer } from "mobx-react";
import { IconZoomIn, IconZoomOut } from "@humansignal/icons";
import { Button, cn } from "@humansignal/ui";
import styles from "./GridPreview.module.scss";
import { resolveImagePreviewURLWithMode } from "../../../utils/helpers";

const MAX_ZOOM = 12;
const ZOOM_STEP = 1.15;

type Task = {
  id: number;
  data: Record<string, string>;
};

type ImagePreviewProps = {
  task: Task;
  field: string;
};

type Point = { x: number; y: number };
type Size = { width: number; height: number };

const clampScale = (value: number) => Math.min(Math.max(value, 1), MAX_ZOOM);

const formatScalePercent = (scale: number) => `${Math.round(scale * 100)}%`;

const ImagePreview = observer(({ task, field }: ImagePreviewProps) => {
  const rawSrc = task.data?.[field] || task.data?.data_file || "";
  const src = resolveImagePreviewURLWithMode(rawSrc, { imageMode: "preview" }) ?? rawSrc;

  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const [imageLoaded, setImageLoaded] = useState(false);
  const [containerSize, setContainerSize] = useState<Size>({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState<Size>({ width: 0, height: 0 });

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  const naturalSizeRef = useRef<Size>({ width: 0, height: 0 });
  const initialOffsetRef = useRef<Point>({ x: 0, y: 0 });

  const dragParams = useRef({
    dragAnchor: { x: 0, y: 0 },
    startOffset: { x: 0, y: 0 },
  });

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const computeFitLayout = useCallback((container: Size, natural: Size): { imageSize: Size; offset: Point } => {
    if (!container.width || !container.height || !natural.width || !natural.height) {
      return { imageSize: { width: 0, height: 0 }, offset: { x: 0, y: 0 } };
    }

    const fitScale = Math.min(container.width / natural.width, container.height / natural.height);
    const fittedWidth = natural.width * fitScale;
    const fittedHeight = natural.height * fitScale;

    return {
      imageSize: { width: fittedWidth, height: fittedHeight },
      offset: {
        x: (container.width - fittedWidth) / 2,
        y: (container.height - fittedHeight) / 2,
      },
    };
  }, []);

  const constrainOffset = useCallback(
    (newOffset: Point, nextScale = scaleRef.current) => {
      const { width, height } = imageSize;
      const { width: containerWidth, height: containerHeight } = containerSize;

      if (!width || !height || !containerWidth || !containerHeight) {
        return newOffset;
      }

      const scaledWidth = width * nextScale;
      const scaledHeight = height * nextScale;

      let x = newOffset.x;
      let y = newOffset.y;

      if (scaledWidth <= containerWidth) {
        x = (containerWidth - scaledWidth) / 2;
      } else {
        const minX = containerWidth - scaledWidth;
        x = Math.min(Math.max(x, minX), 0);
      }

      if (scaledHeight <= containerHeight) {
        y = (containerHeight - scaledHeight) / 2;
      } else {
        const minY = containerHeight - scaledHeight;
        y = Math.min(Math.max(y, minY), 0);
      }

      return { x, y };
    },
    [imageSize, containerSize],
  );

  const getCenteredOffset = useCallback(
    (nextScale: number): Point => {
      const { width, height } = imageSize;
      const { width: containerWidth, height: containerHeight } = containerSize;

      return {
        x: (containerWidth - width * nextScale) / 2,
        y: (containerHeight - height * nextScale) / 2,
      };
    },
    [imageSize, containerSize],
  );

  const applyZoom = useCallback(
    (nextScale: number) => {
      const clampedScale = clampScale(nextScale);
      if (clampedScale === scaleRef.current) return;

      setScale(clampedScale);
      setOffset(constrainOffset(getCenteredOffset(clampedScale), clampedScale));
    },
    [constrainOffset, getCenteredOffset],
  );

  const syncContainerSize = useCallback(() => {
    const container = containerRef.current;
    if (!container) return null;

    const rect = container.getBoundingClientRect();
    const nextSize = {
      width: rect.width,
      height: rect.height,
    };

    setContainerSize(nextSize);
    return nextSize;
  }, []);

  const resetView = useCallback(() => {
    setScale(1);
    setOffset(initialOffsetRef.current);
    setIsDragging(false);
  }, []);

  // Reset on task change
  // biome-ignore lint/correctness/useExhaustiveDependencies: those are setStates, not values
  useEffect(() => {
    setScale(1);
    setIsDragging(false);
    setImageLoaded(false);
    setImageSize({ width: 0, height: 0 });
    setOffset({ x: 0, y: 0 });
  }, [task, src]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const nextSize = syncContainerSize();
      if (!nextSize || !naturalSizeRef.current.width) return;

      if (scaleRef.current <= 1) {
        const layout = computeFitLayout(nextSize, naturalSizeRef.current);
        if (layout.imageSize.width) {
          setImageSize(layout.imageSize);
          initialOffsetRef.current = layout.offset;
          setOffset(layout.offset);
        }
      } else {
        setOffset(constrainOffset(getCenteredOffset(scaleRef.current), scaleRef.current));
      }
    };

    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [syncContainerSize, computeFitLayout, constrainOffset, getCenteredOffset, imageLoaded]);

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      naturalSizeRef.current = {
        width: img.naturalWidth,
        height: img.naturalHeight,
      };

      const container = syncContainerSize() ?? containerSize;
      const layout = computeFitLayout(container, naturalSizeRef.current);

      setImageSize(layout.imageSize);
      initialOffsetRef.current = layout.offset;
      setOffset(layout.offset);
      setScale(1);
      setImageLoaded(true);
    },
    [syncContainerSize, containerSize, computeFitLayout],
  );

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      if (!containerRef.current || !imageLoaded) return;

      e.preventDefault();

      const zoomFactor = Math.pow(ZOOM_STEP, -e.deltaY / 100);
      applyZoom(scaleRef.current * zoomFactor);
    },
    [applyZoom, imageLoaded],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !imageLoaded) return;

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [handleWheel, imageLoaded]);

  const handleZoomIn = useCallback(() => {
    applyZoom(scaleRef.current * ZOOM_STEP);
  }, [applyZoom]);

  const handleZoomOut = useCallback(() => {
    applyZoom(scaleRef.current / ZOOM_STEP);
  }, [applyZoom]);

  const canPan = useCallback(() => {
    const { width, height } = imageSize;
    const { width: containerWidth, height: containerHeight } = containerSize;
    const currentScale = scaleRef.current;

    return (
      width * currentScale > containerWidth + 1 || height * currentScale > containerHeight + 1
    );
  }, [imageSize, containerSize]);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      const { x: oldX, y: oldY } = dragParams.current.dragAnchor;
      const { x: offsetX, y: offsetY } = dragParams.current.startOffset;

      setOffset(
        constrainOffset({
          x: offsetX + (e.clientX - oldX),
          y: offsetY + (e.clientY - oldY),
        }),
      );
    },
    [constrainOffset],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    window.removeEventListener("mousemove", handleMouseMove);
    window.removeEventListener("mouseup", handleMouseUp);
  }, [handleMouseMove]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0 || !containerRef.current || !canPan()) return;

      e.preventDefault();
      setIsDragging(true);
      dragParams.current.dragAnchor = { x: e.clientX, y: e.clientY };
      dragParams.current.startOffset = { ...offsetRef.current };

      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [canPan, handleMouseMove, handleMouseUp],
  );

  const panEnabled = canPan();

  const imageStyle: CSSProperties = imageLoaded
    ? {
        width: imageSize.width,
        height: imageSize.height,
        transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
        transformOrigin: "0 0",
      }
    : {
        visibility: "hidden",
        width: 0,
        height: 0,
      };

  return (
    <div
      ref={containerRef}
      className={styles.imageContainer}
      onMouseDown={handleMouseDown}
      style={{
        cursor: panEnabled ? (isDragging ? "grabbing" : "grab") : "default",
        userSelect: "none",
      }}
    >
      {src && (
        <img
          ref={imageRef}
          src={src}
          alt="Task Preview"
          style={imageStyle}
          className={cn(styles.image, imageLoaded && styles.imageLoaded)}
          onLoad={handleImageLoad}
          draggable={false}
        />
      )}
      {imageLoaded && (
        <div className={styles.zoomControls} onMouseDown={(e) => e.stopPropagation()}>
          <Button
            type="button"
            variant="primary"
            look="string"
            className={styles.zoomButton}
            onClick={handleZoomOut}
            disabled={scale <= 1}
            aria-label="缩小"
            title="缩小"
          >
            <IconZoomOut />
          </Button>
          <span className={styles.zoomLabel}>{formatScalePercent(scale)}</span>
          <Button
            type="button"
            variant="primary"
            look="string"
            className={styles.zoomButton}
            onClick={handleZoomIn}
            disabled={scale >= MAX_ZOOM}
            aria-label="放大"
            title="放大"
          >
            <IconZoomIn />
          </Button>
          {scale > 1 && (
            <Button
              type="button"
              variant="neutral"
              look="string"
              className={styles.zoomReset}
              onClick={resetView}
              aria-label="重置缩放"
              title="重置缩放"
            >
              重置
            </Button>
          )}
        </div>
      )}
    </div>
  );
});

const ImagePreviewWrapper = observer(({ task, field }: ImagePreviewProps) => {
  if (!task || !field) return null;
  return <ImagePreview task={task} field={field} />;
});

export { ImagePreviewWrapper as ImagePreview };
