import { inject } from "mobx-react";
import { useCallback, useEffect, useState } from "react";
import { Button, ButtonGroup } from "@humansignal/ui";
import { Dropdown } from "@humansignal/ui";
import { Toggle } from "../../Common/Form";
import { IconSettings, IconMinus, IconPlus } from "@humansignal/icons";
import debounce from "lodash/debounce";
import { GRID_LAYOUT_PRESETS, matchesGridLayoutPreset } from "../../../utils/gridLayoutPresets";

const injector = inject(({ store }) => {
  const view = store?.currentView;

  const cols = view.fieldsAsColumns ?? [];
  const hasImage = cols.some(({ type }) => type === "Image") ?? false;

  return {
    view,
    isGrid: view.type === "grid",
    gridWidth: view?.gridWidth,
    gridHeight: view?.gridHeight,
    fitImagesToWidth: view?.gridFitImagesToWidth,
    hasImage,
  };
});

export const GridWidthButton = injector(
  ({ view, isGrid, gridWidth, gridHeight, fitImagesToWidth, hasImage, size }) => {
    const [width, setWidth] = useState(gridWidth);
    const [rows, setRows] = useState(gridHeight);

    useEffect(() => {
      setWidth(gridWidth);
    }, [gridWidth]);

    useEffect(() => {
      setRows(gridHeight);
    }, [gridHeight]);

    const setGridWidthStore = debounce((value) => {
      view.setGridWidth(value);
    }, 200);

    const setGridHeightStore = debounce((value) => {
      view.setGridHeight(value);
    }, 200);

    const setGridWidth = useCallback(
      (nextWidth) => {
        const newWidth = Math.max(1, Math.min(nextWidth, 10));
        setWidth(newWidth);
        setGridWidthStore(newWidth);
      },
      [view],
    );

    const setGridHeight = useCallback(
      (nextRows) => {
        const newRows = Math.max(1, Math.min(nextRows, 10));
        setRows(newRows);
        setGridHeightStore(newRows);
      },
      [view],
    );

    const applyPreset = useCallback(
      (preset) => {
        setRows(preset.rows);
        setWidth(preset.cols);
        view.setGridLayout(preset.rows, preset.cols);
      },
      [view],
    );

    const handleFitImagesToWidthToggle = useCallback(
      (e) => {
        view.setFitImagesToWidth(e.target.checked);
      },
      [view],
    );

    const pageSize = Math.max(1, (rows ?? 1) * (width ?? 1));
    const activePreset = matchesGridLayoutPreset(rows, width);

    return isGrid ? (
      <Dropdown.Trigger
        content={
          <div className="p-tight min-w-wide space-y-base">
            <div className="text-xs text-neutral-content-subtle">每页 {pageSize} 张（{rows} 行 × {width} 列）</div>
            <div className="flex flex-wrap gap-tight">
              {GRID_LAYOUT_PRESETS.map((preset) => (
                <Button
                  key={preset.pageSize}
                  size="small"
                  variant={rows === preset.rows && width === preset.cols ? "primary" : "neutral"}
                  look={rows === preset.rows && width === preset.cols ? "filled" : "outlined"}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.pageSize}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_min-content] gap-base items-center">
              <span>行数: {rows}</span>
              <ButtonGroup collapsed={false}>
                <Button
                  onClick={() => setGridHeight(rows - 1)}
                  disabled={rows === 1}
                  variant="neutral"
                  look="outlined"
                  leading={<IconMinus />}
                  size="small"
                  aria-label="减少行数"
                />
                <Button
                  onClick={() => setGridHeight(rows + 1)}
                  disabled={rows === 10}
                  variant="neutral"
                  look="outlined"
                  leading={<IconPlus />}
                  size="small"
                  aria-label="增加行数"
                />
              </ButtonGroup>
            </div>
            <div className="grid grid-cols-[1fr_min-content] gap-base items-center">
              <span>列数: {width}</span>
              <ButtonGroup collapsed={false}>
                <Button
                  onClick={() => setGridWidth(width - 1)}
                  disabled={width === 1}
                  variant="neutral"
                  look="outlined"
                  leading={<IconMinus />}
                  size="small"
                  aria-label="减少列数"
                />
                <Button
                  onClick={() => setGridWidth(width + 1)}
                  disabled={width === 10}
                  variant="neutral"
                  look="outlined"
                  leading={<IconPlus />}
                  size="small"
                  aria-label="增加列数"
                />
              </ButtonGroup>
            </div>
            {hasImage && (
              <div className="grid grid-cols-[1fr_min-content] gap-base items-center">
                <span>适应图片宽度</span>
                <Toggle checked={fitImagesToWidth} onChange={handleFitImagesToWidthToggle} />
              </div>
            )}
          </div>
        }
      >
        <Button size={size} variant="neutral" look="outlined" aria-label="网格设置">
          <IconSettings />
          {!activePreset && <span className="ml-1 text-xs">{pageSize}</span>}
        </Button>
      </Dropdown.Trigger>
    ) : null;
  },
);
