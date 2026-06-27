import { IconChevronDown } from "@humansignal/icons";
import { cn } from "../../../utils/bem";
import { FF_SELF_SERVE, isFF } from "../../../utils/feature-flags";
import { ErrorBox } from "../../Common/ErrorBox";
import { FieldsButton } from "../../Common/FieldsButton";
import { FiltersPane } from "../../Common/FiltersPane";
import { Icon } from "../../Common/Icon/Icon";
import { Interface } from "../../Common/Interface";
import { ExportButton, ImportButton } from "../../Common/SDKButtons";
import { Tooltip, Button, Checkbox } from "@humansignal/ui";
import { ActionsButton } from "./ActionsButton";
import { DensityToggle } from "./DensityToggle";
import { GridWidthButton } from "./GridWidthButton";
import { LabelButton } from "./LabelButton";
import { CardGridAnnotateModeButton } from "./CardGridAnnotateModeButton";
import { LoadingPossum } from "./LoadingPossum";
import { OrderButton } from "./OrderButton";
import { RefreshButton } from "./RefreshButton";
import { ViewToggle } from "./ViewToggle";
import { inject, observer } from "mobx-react";
import { useState, useCallback, useMemo, useEffect } from "react";
import {
  canUseClassificationQuickLabel,
  parseClassificationLabelConfig,
  shouldShowAnnotatorBatchWriteToolbar,
} from "../../../utils/classificationQuickLabel";
import { batchSubmitSelectedClassification } from "../../../utils/classificationBatchSubmit";
import { getSelectedTaskIds } from "../../../utils/getSelectedTaskIds";
import { useQualityCheckRejectPrompt } from "../../../hooks/useQualityCheckRejectPrompt";

const style = {
  minWidth: "80px",
  justifyContent: "space-between",
};

/**
 * Checks for Starter Cloud trial expiration.
 * If expired it renders disabled Import button with a tooltip.
 */
const ImportButtonWithChecks = ({ size }) => {
  const simpleButton = <ImportButton size={size}>导入</ImportButton>;
  const isOpenSource = !window.APP_SETTINGS.billing;
  // Check if user is self-serve; Enterprise flag === false is the main condition
  const isSelfServe = isFF(FF_SELF_SERVE) && window.APP_SETTINGS.billing?.enterprise === false;

  if (isOpenSource || !isSelfServe) return simpleButton;

  // Check if user is on trial
  const isTrialExpired = window.APP_SETTINGS.billing.checks?.is_license_expired;
  // Check the subscription period end date
  const subscriptionPeriodEnd = window.APP_SETTINGS.subscription?.current_period_end;
  // Check if user is self-serve and has expired trial
  const isSelfServeExpiredTrial = isSelfServe && isTrialExpired && !subscriptionPeriodEnd;
  // Check if user is self-serve and has expired subscription
  const isSelfServeExpiredSubscription =
    isSelfServe && subscriptionPeriodEnd && new Date(subscriptionPeriodEnd) < new Date();
  // Check if user is self-serve and has expired trial or subscription
  const isSelfServeExpired = isSelfServeExpiredTrial || isSelfServeExpiredSubscription;

  if (!isSelfServeExpired) return simpleButton;

  // Disabled buttons ignore hover, so we use wrapper to properly handle a tooltip
  return (
    <Tooltip
      title="您需要升级计划才能导入数据"
      style={{
        maxWidth: 200,
        textAlign: "center",
      }}
    >
      <div className={cn("button-wrapper").toClassName()}>
        <ImportButton disabled size={size}>
          导入
        </ImportButton>
      </div>
    </Tooltip>
  );
};

export const instruments = {
  "view-toggle": ({ size }) => {
    return <ViewToggle size={size} style={style} />;
  },
  "density-toggle": ({ size }) => {
    return <DensityToggle size={size} />;
  },
  columns: ({ size }) => {
    const iconProps = {
      style: {
        marginRight: 4,
      },
      icon: IconChevronDown,
    };
    return (
      <FieldsButton
        wrapper={FieldsButton.Checkbox}
        trailingIcon={<Icon {...iconProps} />}
        title={"字段"}
        size={size}
        style={style}
        openUpwardForShortViewport={false}
      />
    );
  },
  filters: ({ size }) => {
    return <FiltersPane size={size} style={style} />;
  },
  ordering: ({ size }) => {
    return <OrderButton size={size} style={style} />;
  },
  // 标注任务数据管理页：展示 标注进度、质检进度、质检分数（质检未启动不展示分数）
  "progress-stats": ({ size }) => {
    const ProgressStats = inject(({ store }) => {
      const project = store.project ?? {};
      const totalTasks = project.total_tasks;
      const hasTaskStats = typeof totalTasks === "number" && totalTasks > 0;
      if (!hasTaskStats) return null;
      const annotationProgress = project.annotation_progress ?? 0;
      const qualityProgress = project.quality_progress ?? 0;
      const qualityScore = project.quality_score;
      const minQualityScore = project.min_quality_score;
      const showQualityScore = qualityProgress > 0 && qualityScore != null;
      const qualityScorePass = showQualityScore && (minQualityScore == null || qualityScore >= minQualityScore);
      return (
        <span
          className={cn("progress-stats").toClassName()}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "12px",
            fontSize: 13,
            color: "#64748b",
            marginLeft: 4,
          }}
        >
          <span title="标注进度">
            标注进度：{annotationProgress} / {totalTasks}
          </span>
          <span title="质检进度">
            质检进度：{qualityProgress} / {totalTasks}
          </span>
          {showQualityScore && (
            <span
              title={minQualityScore != null ? `最低要求 ${minQualityScore}%` : "质量分数"}
              style={{ fontWeight: 500, color: qualityScorePass ? "#52c41a" : "#ff4d4f" }}
            >
              质检分数：{Number(qualityScore).toFixed(2)}%
            </span>
          )}
        </span>
      );
    })(observer(() => null));
    return <ProgressStats />;
  },
  "grid-size": ({ size }) => {
    return <GridWidthButton size={size} />;
  },
  refresh: ({ size }) => {
    return <RefreshButton size={size} />;
  },
  "loading-possum": () => {
    return <LoadingPossum />;
  },
  "label-button": ({ size }) => {
    return <LabelButton size={size} />;
  },
  actions: ({ size }) => {
    return <ActionsButton size={size} style={style} />;
  },
  "error-box": () => {
    return <ErrorBox />;
  },
  "import-button": ({ size }) => {
    return (
      <Interface name="import">
        <ImportButtonWithChecks size={size} />
      </Interface>
    );
  },
  "export-button": ({ size }) => {
    return (
      <Interface name="export">
        <ExportButton size={size}>导出</ExportButton>
      </Interface>
    );
  },
  // 显示标注框勾选项
  "show-annotations-toggle": ({ size }) => {
    const ShowAnnotationsToggle = inject(({ store }) => {
      const [showAnnotations, setShowAnnotations] = useState(() => {
        // 从localStorage或用户设置获取
        const saved = localStorage.getItem("dm:show-annotations");
        return saved !== null ? saved === "true" : true; // 默认true
      });

      const handleToggle = useCallback(async () => {
        const newValue = !showAnnotations;
        setShowAnnotations(newValue);
        localStorage.setItem("dm:show-annotations", String(newValue));

        // 保存到后端用户设置
        if (window.APP_SETTINGS?.user?.id) {
          try {
            const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
            if (api) {
              await fetch(`${api}/api/tasks-center/user-display-settings/`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({ show_annotations: newValue }),
              });
            }
          } catch (error) {
            console.warn("Failed to save display settings:", error);
          }
        }

        // 触发事件通知其他组件
        window.dispatchEvent(new CustomEvent("dm:show-annotations:changed", { detail: newValue }));

        // 更新DataManager的showPreviews设置
        if (store?.SDK) {
          store.SDK.showPreviews = newValue;
          // 触发store更新，让组件重新渲染
          if (store.currentView?.dataStore) {
            store.currentView.dataStore.reload();
          }
        }
      }, [showAnnotations, store]);

      // 根据用户角色或URL参数显示不同的标签文字
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isQualityInspector =
        userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
      const urlParams = new URLSearchParams(window.location.search);
      const isQualityCheckMode = urlParams.get("quality_check") === "1";
      const labelText = isQualityInspector || isQualityCheckMode ? "显示质检框" : "显示标注框";

      return <Checkbox checked={showAnnotations} onChange={handleToggle} label={labelText} size={size} />;
    })(observer(() => null));

    return <ShowAnnotationsToggle />;
  },
  // 标注员：浏览/标注视图切换（observer 组件，避免视图从 list→grid 后不刷新）
  "card-grid-mode-toggle": ({ size }) => {
    const Toggle = inject(({ store }) => <CardGridAnnotateModeButton store={store} size={size} />)(observer(() => null));
    return <Toggle />;
  },
  // 全部标注按钮（标注员）；查看模式(view=1)下不展示、不可操作
  "annotate-all-button": ({ size }) => {
    const AnnotateAllButton = inject(({ store }) => {
      const [loading, setLoading] = useState(false);
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isAnnotator = userRole === "annotator" || userRole === "AN";
      const isViewMode =
        typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "1";

      const handleAnnotateAll = useCallback(async () => {
        if (!isAnnotator || !store.project?.id) return;

        const selectedTasks = getSelectedTaskIds(store);
        if (selectedTasks.length === 0) {
          alert("请先选择要标注的文件");
          return;
        }

        setLoading(true);
        try {
          const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
          const response = await fetch(`${api}/api/tasks-center/${store.project.id}/files/batch-annotate/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              action: "annotate_all",
              task_ids: selectedTasks,
            }),
          });

          if (response.ok) {
            const data = await response.json();
            alert(data.message || "全部标注成功");
            store.currentView?.dataStore?.reload();
          } else {
            const error = await response.json();
            alert(error.error || "标注失败");
          }
        } catch (error) {
          console.error("Annotate all failed:", error);
          alert("标注失败，请稍后重试");
        } finally {
          setLoading(false);
        }
      }, [isAnnotator, store]);

      if (isViewMode || !isAnnotator || !shouldShowAnnotatorBatchWriteToolbar({ store })) return null;

      return (
        <Button size={size} onClick={handleAnnotateAll} disabled={loading}>
          {loading ? "标注中..." : "全部标注"}
        </Button>
      );
    })(observer(() => null));

    return <AnnotateAllButton />;
  },
  // 批量提交（分类任务卡片视图）；位于「标注所有任务」右侧
  "submit-selected-button": ({ size }) => {
    const SubmitSelectedButton = inject(({ store }) => {
      const [loading, setLoading] = useState(false);
      const canQuickLabel = canUseClassificationQuickLabel();
      const { isClassificationOnly } = useMemo(
        () => parseClassificationLabelConfig(store?.project),
        [store?.project?.label_config, store?.project?.parsed_label_config],
      );

      const handleSubmitSelected = useCallback(async () => {
        if (!canQuickLabel || !store.project?.id || !isClassificationOnly) return;

        setLoading(true);
        try {
          await batchSubmitSelectedClassification(store);
        } finally {
          setLoading(false);
        }
      }, [canQuickLabel, isClassificationOnly, store]);

      if (!canQuickLabel || !isClassificationOnly) return null;

      return (
        <Button size={size} variant="primary" onClick={handleSubmitSelected} disabled={loading}>
          {loading ? "提交中..." : "提交"}
        </Button>
      );
    })(observer(() => null));

    return <SubmitSelectedButton />;
  },
  // 全部撤销按钮（标注员）；查看模式(view=1)下不展示、不可操作
  "revoke-all-button": ({ size }) => {
    const RevokeAllButton = inject(({ store }) => {
      const [loading, setLoading] = useState(false);
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isAnnotator = userRole === "annotator" || userRole === "AN";
      const isViewMode =
        typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "1";

      const handleRevokeAll = useCallback(async () => {
        if (!isAnnotator || !store.project?.id) return;

        const selectedTasks = getSelectedTaskIds(store);
        if (selectedTasks.length === 0) {
          alert("请先选择要撤销的文件");
          return;
        }

        if (!confirm("确定要撤销选中文件的标注吗？")) return;

        setLoading(true);
        try {
          const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
          const response = await fetch(`${api}/api/tasks-center/${store.project.id}/files/batch-annotate/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              action: "revoke_all",
              task_ids: selectedTasks,
            }),
          });

          if (response.ok) {
            const data = await response.json();
            alert(data.message || "全部撤销成功");
            store.currentView?.dataStore?.reload();
          } else {
            const error = await response.json();
            alert(error.error || "撤销失败");
          }
        } catch (error) {
          console.error("Revoke all failed:", error);
          alert("撤销失败，请稍后重试");
        } finally {
          setLoading(false);
        }
      }, [isAnnotator, store]);

      if (isViewMode || !isAnnotator || !shouldShowAnnotatorBatchWriteToolbar({ store })) return null;

      return (
        <Button size={size} onClick={handleRevokeAll} disabled={loading}>
          {loading ? "撤销中..." : "全部撤销"}
        </Button>
      );
    })(observer(() => null));

    return <RevokeAllButton />;
  },
  // 全部通过按钮（质检员）
  "approve-all-button": ({ size }) => {
    const ApproveAllButton = inject(({ store }) => {
      const [loading, setLoading] = useState(false);
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isQualityInspector =
        userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
      const urlParams = new URLSearchParams(window.location.search);
      const isQualityCheckMode = urlParams.get("quality_check") === "1";
      const showButton = isQualityInspector || isQualityCheckMode;

      const handleApproveAll = useCallback(async () => {
        if (!showButton || !store.project?.id) return;

        const selectedTasks = getSelectedTaskIds(store);
        if (selectedTasks.length === 0) {
          alert("请先选择要通过的文件");
          return;
        }

        setLoading(true);
        try {
          const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
          const response = await fetch(`${api}/api/tasks-center/${store.project.id}/files/batch-quality-check/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              action: "approve_all",
              task_ids: selectedTasks,
            }),
          });

          if (response.ok) {
            const data = await response.json();
            alert(data.message || "全部通过成功");
            store.currentView?.dataStore?.reload();
          } else {
            const error = await response.json();
            alert(error.error || "操作失败");
          }
        } catch (error) {
          console.error("Approve all failed:", error);
          alert("操作失败，请稍后重试");
        } finally {
          setLoading(false);
        }
      }, [showButton, store]);

      if (!showButton) return null;

      return (
        <Button size={size} onClick={handleApproveAll} disabled={loading}>
          {loading ? "处理中..." : "全部通过"}
        </Button>
      );
    })(observer(() => null));

    return <ApproveAllButton />;
  },
  // 全部驳回按钮（质检员）
  "reject-all-button": ({ size }) => {
    const RejectAllButton = inject(({ store }) => {
      const [loading, setLoading] = useState(false);
      const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
      const isQualityInspector =
        userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
      const urlParams = new URLSearchParams(window.location.search);
      const isQualityCheckMode = urlParams.get("quality_check") === "1";
      const showButton = isQualityInspector || isQualityCheckMode;
      const { requestReject, rejectModal } = useQualityCheckRejectPrompt(store.project?.id, store.project);

      const executeRejectAll = useCallback(
        async (rejectReason = "") => {
          if (!showButton || !store.project?.id) return;

          const selectedTasks = getSelectedTaskIds(store);
          if (selectedTasks.length === 0) {
            alert("请先选择要驳回的文件");
            return;
          }

          setLoading(true);
          try {
            const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
            const pageSearch =
              typeof window !== "undefined" && window.location.search ? window.location.search : "";
            const response = await fetch(
              `${api}/api/tasks-center/${store.project.id}/files/batch-quality-check/${pageSearch}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({
                  action: "reject_all",
                  task_ids: selectedTasks,
                  reject_reason: rejectReason,
                }),
              },
            );

            if (response.ok) {
              const data = await response.json();
              alert(data.message || "全部驳回成功");
              store.currentView?.dataStore?.reload();
            } else {
              const error = await response.json();
              alert(error.error || "操作失败");
            }
          } catch (error) {
            console.error("Reject all failed:", error);
            alert("操作失败，请稍后重试");
          } finally {
            setLoading(false);
          }
        },
        [showButton, store],
      );

      const handleRejectAll = useCallback(() => {
        const selectedTasks = getSelectedTaskIds(store);
        if (selectedTasks.length === 0) {
          alert("请先选择要驳回的文件");
          return;
        }

        requestReject((rejectReason) => {
          executeRejectAll(rejectReason);
        });
      }, [executeRejectAll, requestReject, store]);

      if (!showButton) return null;

      return (
        <>
          <Button size={size} onClick={handleRejectAll} disabled={loading}>
            {loading ? "处理中..." : "全部驳回"}
          </Button>
          {rejectModal}
        </>
      );
    })(observer(() => null));

    return <RejectAllButton />;
  },
};
