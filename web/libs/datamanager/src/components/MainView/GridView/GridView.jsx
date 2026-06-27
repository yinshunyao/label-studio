import { observer } from "mobx-react";
import { useCallback, useContext, useMemo, useEffect, useState } from "react";
import AutoSizer from "react-virtualized-auto-sizer";
import { FixedSizeGrid } from "react-window";
import { cn } from "../../../utils/bem";
import { Pagination } from "../../Common/Pagination/Pagination";
import { useCardGridAnnotateShortcuts } from "../../../hooks/useCardGridAnnotateShortcuts";
import { useGridBatchLock } from "../../../hooks/useGridBatchLock";
import { getCardGridAnnotateMode, canSelectInCardGrid } from "../../../utils/classificationQuickLabel";
import { fetchGridPage, getGridPageSize } from "../../../utils/gridPagination";
import { isGridListRefreshInFlight } from "../../../utils/classificationBatchSubmit";
import { Checkbox, cnm, Button } from "@humansignal/ui";
import { Space } from "../../Common/Space/Space";
import { getProperty, prepareColumns } from "../../Common/Table/utils";
import * as DataGroups from "../../DataGroups";
import { isTaskPdf } from "../../../utils/helpers";
import { FF_LOPS_E_3, isFF } from "../../../utils/feature-flags";
import { SkeletonLoader } from "../../Common/SkeletonLoader";
import { GridViewContext, GridViewProvider } from "./GridPreview";
import { GridClassificationSelect } from "./GridClassificationSelect";
import "./GridView.scss";
import { groupBy } from "../../../utils/utils";
import { IMAGE_SIZE_COEFFICIENT } from "../../DataGroups/ImageDataGroup";
import {
  canUseClassificationQuickLabel,
  parseClassificationLabelConfig,
} from "../../../utils/classificationQuickLabel";
import { inject } from "mobx-react";
import { formatGridLockBadge } from "../../../utils/gridBatchLock";
import { useQualityCheckRejectPrompt } from "../../../hooks/useQualityCheckRejectPrompt";

const NO_IMAGE_CELL_HEIGHT = 250;
const CELL_HEADER_HEIGHT = 32;

const gridHeaderInjector = inject(({ store }) => {
  const { isClassificationOnly, control } = parseClassificationLabelConfig(store?.project);
  return {
    classificationControl: isClassificationOnly ? control : null,
    taskList: store?.currentView?.dataStore?.list ?? [],
    projectId: store?.project?.id,
    store,
    refreshProjectLabels: () => store?.fetchProject?.({ force: true }),
  };
});

export const GridHeader = gridHeaderInjector(
  observer(({ row, selected, onSelect, view, classificationControl, taskList, projectId, store, refreshProjectLabels }) => {
  const isSelected = selected.isSelected(row.id);
  const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
  const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";

  // 检查URL参数，确定是否为质检模式
  const urlParams = new URLSearchParams(window.location.search);
  const isQualityCheckMode = urlParams.get("quality_check") === "1";

  // 确定是否显示质检相关UI（质检模式或质检员）
  const showQualityCheckUI = isQualityCheckMode || isQualityInspector;

  // 获取子任务状态：直接从 task.task_status 字段获取
  // 后端现在直接返回中文状态值，不需要映射
  const taskStatus = row.task_status;

  // 直接使用中文状态值，不需要映射
  const taskStatusDisplay = taskStatus || null;

  const showClassificationSelect =
    canUseClassificationQuickLabel() &&
    !showQualityCheckUI &&
    classificationControl &&
    (taskStatusDisplay === "标注中" || taskStatusDisplay === "整改中");

  const selectionEnabled = canSelectInCardGrid({ store });

  const ensureCardSelected = useCallback(
    (id) => {
      view?.selectItem?.(id);
    },
    [view],
  );

  // 质检中/复检中状态列表（支持中文和英文状态值）
  const allowedTaskStatuses = [
    // 中文状态值（新系统使用）
    "质检中",
    "复检中",
    // 英文状态值（兼容旧数据）
    "QUALITY_CHECKING",
    "RECHECK",
    "quality_checking",
    "recheck",
  ];

  // 判断 task.task_status 是否为质检中或复检中（用于判断按钮是否可用）
  const isTaskInQualityCheckState = taskStatus
    ? allowedTaskStatuses.some((status) => {
        const statusStr = String(taskStatus).trim();
        const checkStr = String(status).trim();
        // 精确匹配（中文需要精确匹配，英文忽略大小写）
        if (statusStr === checkStr) return true;
        if (statusStr.toLowerCase() === checkStr.toLowerCase()) return true;
        return false;
      })
    : false;

  // 获取标注状态和质检状态（用于显示，但不再用于判断按钮可用性）
  const annotationStatus = row.annotation_status || {};
  const qualityStatus = row.quality_status || {};
  const fileAnnotationStatus = annotationStatus.file_status || "pending";
  const fileQualityStatus = qualityStatus.status || qualityStatus.file_status || "pending";

  const [processing, setProcessing] = useState(false);
  const { requestReject, rejectModal } = useQualityCheckRejectPrompt(projectId, store?.project);

  const executeQualityCheck = useCallback(
    async (action, rejectReason = "") => {
      if ((!isQualityInspector && !isQualityCheckMode) || !isTaskInQualityCheckState || processing) return;

      setProcessing(true);
      try {
        const currentProjectId = view?.root?.project?.id;
        if (!currentProjectId) return;

        const api = window.APP_SETTINGS?.hostname || "";
        const pageSearch =
          typeof window !== "undefined" && window.location.search ? window.location.search : "";
        const response = await fetch(
          `${api}/api/tasks-center/${currentProjectId}/files/${row.id}/quality-check/${pageSearch}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              action,
              reject_reason: action === "reject" ? rejectReason : "",
            }),
          },
        );

        if (response.ok) {
          // 操作成功后，同时勾选该文件
          if (!isSelected) {
            onSelect?.(row.id);
          }
          view?.dataStore?.reload();
        } else {
          const error = await response.json();
          alert(error.error || "操作失败");
        }
      } catch (error) {
        console.error("Quality check failed:", error);
        alert("操作失败，请稍后重试");
      } finally {
        setProcessing(false);
      }
    },
    [
      isQualityInspector,
      isQualityCheckMode,
      isTaskInQualityCheckState,
      processing,
      row.id,
      view,
      isSelected,
      onSelect,
    ],
  );

  const handleQualityCheck = useCallback(
    (action) => {
      if (action === "reject") {
        requestReject((rejectReason) => {
          executeQualityCheck("reject", rejectReason);
        });
        return;
      }
      executeQualityCheck(action);
    },
    [executeQualityCheck, requestReject],
  );

  return (
    <div
      className={cn("grid-view").elem("cell-header").toClassName()}
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "32px" }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <Space style={{ flex: 1, alignItems: "center" }}>
        {selectionEnabled && (
          <Checkbox
            checked={isSelected}
            ariaLabel={`${isSelected ? "取消选择" : "选择"} 任务 ${row.id}`}
            onChange={() => onSelect?.(row.id)}
          />
        )}
        <span style={{ marginRight: "8px" }}>{row.id}</span>
        {/* 显示子任务状态：使用 task.task_status（中文值） */}
        {taskStatusDisplay && (
          <span
            style={{
              fontSize: "12px",
              color:
                taskStatusDisplay === "已完成"
                  ? "#52c41a"
                  : taskStatusDisplay === "质检中" || taskStatusDisplay === "复检中"
                    ? "#1890ff"
                    : taskStatusDisplay === "整改中"
                      ? "#ff9800"
                      : "#666",
            }}
          >
            {taskStatusDisplay}
          </span>
        )}
        {formatGridLockBadge(row.grid_lock) && (
          <span
            style={{
              fontSize: "11px",
              marginLeft: "6px",
              padding: "0 4px",
              borderRadius: "3px",
              color: row.grid_lock?.is_mine ? "#1677ff" : "#d46b08",
              background: row.grid_lock?.is_mine ? "#e6f4ff" : "#fff7e6",
              border: `1px solid ${row.grid_lock?.is_mine ? "#91caff" : "#ffd591"}`,
            }}
            title={row.grid_lock?.expires_at ? `锁定至 ${row.grid_lock.expires_at}` : undefined}
          >
            {formatGridLockBadge(row.grid_lock)}
          </span>
        )}
        {showClassificationSelect && (
          <GridClassificationSelect
            row={row}
            control={classificationControl}
            tasks={taskList}
            projectId={projectId}
            store={store}
            onProjectLabelsUpdated={refreshProjectLabels}
            onEnsureSelect={ensureCardSelected}
          />
        )}
      </Space>
      {/* 质检员或质检模式：只有在 task.task_status 为"质检中"（QUALITY_CHECKING）或"复检中"（RECHECK）时才显示通过/驳回按钮 */}
      {showQualityCheckUI && isTaskInQualityCheckState && (
        <Space size="small" style={{ alignItems: "center" }}>
          <Button
            size="small"
            variant="primary"
            onClick={() => handleQualityCheck("approve")}
            disabled={processing || fileQualityStatus === "passed"}
            style={{ height: "24px", padding: "0 8px", fontSize: "12px" }}
          >
            通过
          </Button>
          <Button
            size="small"
            variant="danger"
            onClick={() => handleQualityCheck("reject")}
            disabled={processing || fileQualityStatus === "rejected"}
            style={{ height: "24px", padding: "0 8px", fontSize: "12px" }}
          >
            驳回
          </Button>
        </Space>
      )}
      {rejectModal}
    </div>
  );
  }),
);

export const GridBody = observer(({ row, fields, columnCount }) => {
  const { hasImage } = useContext(GridViewContext);
  const dataFields = fields.filter((f) => f.parent?.alias === "data");
  // 有图像时仅渲染 Image 字段：文件名/分类已叠在 canvas 上，避免 String 组占半高留白
  const visibleDataFields = hasImage ? dataFields.filter((f) => f.currentType === "Image") : dataFields;
  const group = groupBy(visibleDataFields, (f) => f.currentType);

  return Object.entries(group).map(([type, fields]) => {
    return (
      <div
        key={type}
        className={cnm("h-full w-full", {
          "overflow-x-auto scrollbar-thin scrollbar-thumb-neutral-border scrollbar-track-transparent":
            type !== "Image" || type === "Unknown",
          "flex flex-1 flex-col min-h-0": hasImage,
        })}
      >
        {fields.map((field, index) => {
          const valuePath = field.id.split(":")[1] ?? field.id;
          const field_type = field.currentType;
          let value = getProperty(row, valuePath);

          /**
           * The value is an array...
           * In this case, we take the first element of the array
           */
          if (Array.isArray(value)) {
            value = value[0];
          }

          return (
            <GridDataGroup
              key={`${row.id}-${index}`}
              type={field_type}
              value={value}
              hasImage={hasImage}
              field={field}
              row={row}
              columnCount={columnCount}
            />
          );
        })}
      </div>
    );
  });
});

export const GridDataGroup = observer(({ type, value, field, row, columnCount, hasImage }) => {
  const DataTypeComponent = DataGroups[type];

  return isFF(FF_LOPS_E_3) && row.loading === field.alias ? (
    <SkeletonLoader />
  ) : DataTypeComponent ? (
    <DataTypeComponent value={value} field={field} original={row} columnCount={columnCount} hasImage={hasImage} />
  ) : (
    <DataGroups.TextDataGroup value={value} field={field} original={row} hasImage={hasImage} />
  );
});

export const GridCell = observer(({ view, selected, row, fields, onClick, columnCount, selectionEnabled = true, ...props }) => {
  const { setCurrentTaskId, imageField, hasImage } = useContext(GridViewContext);

  const handleBodyClick = useCallback(
    (e) => {
      // 如果点击的是按钮或其他交互元素，不触发大图预览
      if (e.target.closest("button") || e.target.closest("input") || e.target.closest("select")) {
        return;
      }
      // 如果有图片字段，点击卡片主体区域进入大图模式
      if (hasImage && imageField && setCurrentTaskId && !isTaskPdf(row)) {
        e.stopPropagation();
        setCurrentTaskId(row.id);
      }
    },
    [hasImage, imageField, row.id, setCurrentTaskId],
  );

  return (
    <div
      {...props}
      className={cn("grid-view")
        .elem("cell")
        .mod({ selected: selectionEnabled && selected.isSelected(row.id) })
        .toClassName()}
      onClick={onClick}
    >
      <div className={cn("grid-view").elem("cell-content").toClassName()}>
        <GridHeader view={view} row={row} selected={view.selected} onSelect={(id) => view.toggleSelected(id)} />
        <div
          className={`${cn("grid-view").elem("cell-body").mod({ responsive: !view.gridFitImagesToWidth }).toClassName()} ${cnm({ "overflow-auto": !hasImage })}`}
          onClick={handleBodyClick}
          style={hasImage ? { cursor: "pointer" } : {}}
        >
          <GridBody view={view} row={row} fields={fields} columnCount={columnCount} />
        </div>
      </div>
    </div>
  );
});

export const GridView = observer(({ data, view, fields, onChange, hiddenFields }) => {
  const columnCount = view.gridWidth ?? 4;
  const rowCount = view.gridHeight ?? 2;
  const store = view.root;
  const [annotateMode, setAnnotateMode] = useState(() => getCardGridAnnotateMode());
  const pageSize = getGridPageSize(view);
  const currentPage = view.gridPage ?? 1;
  const itemCount = view.dataStore?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(itemCount / pageSize));
  const pageData = data;
  const listVersion = view.dataStore?.updated;
  const pageIds = useMemo(
    () => pageData.map((row) => row?.id).filter((id) => id != null),
    [pageData, listVersion],
  );
  const selectionEnabled = canSelectInCardGrid({ store });

  useEffect(() => {
    const onModeChanged = (e) => {
      setAnnotateMode(e.detail === "annotate" ? "annotate" : "browse");
    };
    window.addEventListener("dm:card-grid-mode:changed", onModeChanged);
    return () => window.removeEventListener("dm:card-grid-mode:changed", onModeChanged);
  }, []);

  // 服务端分页：按 gridPage × 行列数拉取当前页（提交/刷新期间由 refreshAnnotatorGridAfterSubmit 独占请求）。
  useEffect(() => {
    if (view?.type !== "grid") return;
    if (isGridListRefreshInFlight()) return;
    fetchGridPage(view, view.dataStore, { page: currentPage, interaction: "grid-page" });
  }, [view, currentPage, pageSize, annotateMode]);

  useGridBatchLock({ store, pageIds, annotateMode });

  const goPrevPage = useCallback(() => {
    view.setGridPage(currentPage - 1);
  }, [view, currentPage]);

  const goNextPage = useCallback(() => {
    view.setGridPage(currentPage + 1);
  }, [view, currentPage]);

  useCardGridAnnotateShortcuts({
    store,
    view,
    pageIds,
    onPrevPage: goPrevPage,
    onNextPage: goNextPage,
  });

  useEffect(() => {
    if (currentPage > totalPages) {
      view.setGridPage(totalPages);
    }
  }, [currentPage, totalPages, view]);

  const getCellIndex = useCallback((row, column) => columnCount * row + column, [columnCount]);

  const fieldsData = useMemo(() => {
    return prepareColumns(fields, hiddenFields);
  }, [fields, hiddenFields]);
  const hasImage = fieldsData.some((f) => f.currentType === "Image");

  const rowHeight = hasImage
    ? fieldsData
        .filter((f) => f.parent?.alias === "data" && f.currentType === "Image")
        .reduce((res, f) => {
          const height = (DataGroups[f.currentType] ?? DataGroups.TextDataGroup).height;

          return res + height;
        }, 16)
    : NO_IMAGE_CELL_HEIGHT;
  const finalRowHeight =
    CELL_HEADER_HEIGHT + rowHeight * (hasImage ? Math.max(1, (IMAGE_SIZE_COEFFICIENT - columnCount) * 0.5) : 1);

  const gridRowCount = rowCount;

  const renderItem = useCallback(
    ({ style, rowIndex, columnIndex }) => {
      const index = getCellIndex(rowIndex, columnIndex);
      const row = pageData[index];
      if (!row) return null;

      const props = {
        style: {
          ...style,
          marginLeft: "1em",
        },
      };

      return (
        <GridCell
          {...props}
          view={view}
          row={row}
          fields={fieldsData}
          columnCount={columnCount}
          selected={view.selected}
          selectionEnabled={selectionEnabled}
          onClick={() => {
            if (selectionEnabled) onChange?.(row.id);
          }}
        />
      );
    },
    [pageData, columnCount, fieldsData, view, onChange, getCellIndex, selectionEnabled],
  );

  return (
    <GridViewProvider data={data} view={view} fields={fieldsData}>
      <div className={cn("grid-view").mod({ columnCount }).toClassName()}>
        <AutoSizer className={cn("grid-view").elem("resize").toClassName()}>
          {({ width, height }) => {
            const footerHeight = 48;
            const gridHeightPx = Math.max(finalRowHeight, height - footerHeight);

            return (
              <>
                <FixedSizeGrid
                  key={listVersion}
                  className={cn("grid-view").elem("list").toClassName()}
                  width={width}
                  height={gridHeightPx}
                  rowHeight={finalRowHeight}
                  overscanRowCount={0}
                  columnCount={columnCount}
                  rowCount={gridRowCount}
                  columnWidth={width / columnCount - 9.5}
                  style={{ overflowX: "hidden" }}
                >
                  {renderItem}
                </FixedSizeGrid>
                <div className={cn("grid-view").elem("pagination").toClassName()}>
                  <Pagination
                    page={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={itemCount}
                    showPageSize={false}
                    showTitle={false}
                    label={`第 ${currentPage} / ${totalPages} 批`}
                    onChange={(page) => view.setGridPage(page)}
                  />
                </div>
              </>
            );
          }}
        </AutoSizer>
      </div>
    </GridViewProvider>
  );
});
