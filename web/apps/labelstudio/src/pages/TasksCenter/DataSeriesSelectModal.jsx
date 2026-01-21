import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./DataSeriesSelectModal.scss";

const rootClass = cn("data-series-select-modal");

export const DataSeriesSelectModal = ({ open, onClose, onSelect }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [dataStandards, setDataStandards] = useState([]);
  const [standardSeries, setStandardSeries] = useState([]);
  const [selectedStandardId, setSelectedStandardId] = useState(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState(null);
  const [networkState, setNetworkState] = useState("loading");
  const [seriesNetworkState, setSeriesNetworkState] = useState(null);

  // 获取数据标准列表
  const fetchDataStandards = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const data = await api.callApi("dataStandardsList", {
        params: {},
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      let standardsList = [];
      if (data && typeof data === "object") {
        standardsList = data.results || (Array.isArray(data) ? data : []);
      }
      setDataStandards(standardsList);
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch data standards:", error);
      setNetworkState("error");
    }
  }, [api, abortController]);

  // 获取标准系列列表
  const fetchStandardSeries = useCallback(
    async (standardId) => {
      if (!standardId) {
        setStandardSeries([]);
        setSeriesNetworkState(null);
        return;
      }

      setSeriesNetworkState("loading");
      abortController.renew();

      try {
        const data = await api.callApi("standardSeriesList", {
          params: { standardId },
          signal: abortController.controller.current.signal,
          errorFilter: (e) => e.error && e.error.includes("aborted"),
        });

        let seriesList = [];
        if (data && typeof data === "object") {
          seriesList = data.results || (Array.isArray(data) ? data : []);
        }
        setStandardSeries(seriesList);
        setSeriesNetworkState("loaded");
      } catch (error) {
        console.error("Failed to fetch standard series:", error);
        setSeriesNetworkState("error");
      }
    },
    [api, abortController],
  );

  useEffect(() => {
    if (open) {
      fetchDataStandards();
      setSelectedStandardId(null);
      setSelectedSeriesId(null);
      setStandardSeries([]);
    }
  }, [open, fetchDataStandards]);

  useEffect(() => {
    if (selectedStandardId) {
      fetchStandardSeries(selectedStandardId);
      setSelectedSeriesId(null); // 重置选中的系列
    } else {
      setStandardSeries([]);
      setSeriesNetworkState(null);
    }
  }, [selectedStandardId, fetchStandardSeries]);

  // 处理数据标准选择
  const handleStandardSelect = (standard) => {
    setSelectedStandardId(standard.id);
  };

  // 处理标准系列行点击选择
  const handleSeriesRowClick = (row) => {
    setSelectedSeriesId(row.original.id);
  };

  // 处理确定
  const handleConfirm = () => {
    if (selectedSeriesId) {
      const selectedSeries = standardSeries.find((s) => s.id === selectedSeriesId);
      if (selectedSeries) {
        onSelect(selectedSeries);
        onClose();
      }
    }
  };

  // 获取系列类型显示文本
  const getSeriesTypeText = (seriesType) => {
    const typeMap = {
      standard: "标准类型",
    };
    return typeMap[seriesType] || seriesType || "-";
  };

  // 标准系列列表表格列定义
  const seriesColumns = [
    {
      accessorKey: "english_name",
      header: "英文名称",
      cell: ({ row }) => row.original?.english_name || row.original?.englishName || "-",
    },
    {
      accessorKey: "chinese_name",
      header: "中文名称",
      cell: ({ row }) => row.original?.chinese_name || row.original?.chineseName || "-",
    },
    {
      accessorKey: "series_type",
      header: "系列类型",
      cell: ({ row }) => {
        const seriesType = row.original?.series_type || row.original?.seriesType;
        return getSeriesTypeText(seriesType);
      },
    },
    {
      accessorKey: "item_count",
      header: "标准数量",
      cell: ({ row }) => row.original?.item_count || row.original?.itemCount || 0,
    },
  ];

  if (!open) return null;

  return (
    <div
      className={rootClass.elem("overlay")}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={rootClass.elem("modal")} onClick={(e) => e.stopPropagation()}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">选择数据系列</Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          <div className={rootClass.elem("two-column-layout")}>
            {/* 左侧：数据标准列表 */}
            <div className={rootClass.elem("left-panel")}>
              <div className={rootClass.elem("panel-header")}>
                <Typography variant="body1" style={{ fontWeight: "bold" }}>
                  数据标准
                </Typography>
              </div>
              <div className={rootClass.elem("panel-content")}>
                {networkState === "loading" && <div className={rootClass.elem("loading")}>加载中...</div>}
                {networkState === "error" && <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>}
                {networkState === "loaded" && (
                  <div className={rootClass.elem("tree-list")}>
                    {dataStandards.length === 0 ? (
                      <div className={rootClass.elem("empty")}>暂无数据标准</div>
                    ) : (
                      dataStandards.map((standard) => (
                        <div
                          key={standard.id}
                          className={rootClass
                            .elem("tree-item")
                            .mod({ active: selectedStandardId === standard.id })
                            .toClassName()}
                          onClick={() => handleStandardSelect(standard)}
                        >
                          <span className={rootClass.elem("tree-item-text")}>
                            {standard.name} ({standard.version?.startsWith("v") ? standard.version : `v${standard.version}`})
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 右侧：标准系列列表 */}
            <div className={rootClass.elem("right-panel")}>
              <div className={rootClass.elem("panel-header")}>
                <Typography variant="body1" style={{ fontWeight: "bold" }}>
                  标准系列
                </Typography>
              </div>
              <div className={rootClass.elem("panel-content")}>
                {!selectedStandardId ? (
                  <div className={rootClass.elem("empty")}>请先选择数据标准</div>
                ) : (
                  <>
                    {seriesNetworkState === "loading" && <div className={rootClass.elem("loading")}>加载中...</div>}
                    {seriesNetworkState === "error" && (
                      <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>
                    )}
                    {(seriesNetworkState === "loaded" || seriesNetworkState === null) && (
                      <DataTable
                        data={standardSeries}
                        columns={seriesColumns}
                        selectable={false}
                        onRowClick={handleSeriesRowClick}
                        rowSelection={selectedSeriesId ? { [selectedSeriesId]: true } : {}}
                        emptyState={{
                          title: "暂无标准系列",
                          description: "该数据标准下暂无标准系列",
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className={rootClass.elem("footer")}>
          <Button variant="ghost" size="medium" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="medium" onClick={handleConfirm} disabled={!selectedSeriesId}>
            确定
          </Button>
        </div>
      </div>
    </div>
  );
};
