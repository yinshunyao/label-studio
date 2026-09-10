/**
 * Libraries
 */
import React, { Component } from "react";
import { Result } from "antd";
import { getEnv, getRoot } from "mobx-state-tree";
import { observer, Provider } from "mobx-react";

/**
 * Core
 */
import { CommentsOverlay } from "../InteractiveOverlays/CommentsOverlay";
import { TreeValidation } from "../TreeValidation/TreeValidation";

/**
 * Tags
 */
import "../../tags/object";
import "../../tags/control";
import "../../tags/visual";
import "../../tags/Custom";

/**
 * Utils and common components
 */
import { Space } from "../../common/Space/Space";
import { Button } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { isSelfServe } from "../../utils/billing";
import { FF_BULK_ANNOTATION, FF_DEV_3873, FF_LSDV_4620_3_ML, FF_SIMPLE_INIT, isFF } from "../../utils/feature-flags";
import { sanitizeHtml } from "../../utils/html";
import { reactCleaner } from "../../utils/reactCleaner";
import { guidGenerator } from "../../utils/unique";
import { isDefined, sortAnnotations } from "../../utils/utilities";
import { ToastProvider, ToastViewport } from "@humansignal/ui/lib/toast/toast";

/**
 * Components
 */
import { Annotation } from "./Annotation";
import { BottomBar } from "../BottomBar/BottomBar";
import Debug from "../Debug";
import { InstructionsModal } from "../InstructionsModal/InstructionsModal";
import { RelationsOverlay } from "../InteractiveOverlays/RelationsOverlay";
import Settings from "../Settings/Settings";
import { SidePanels } from "../SidePanels/SidePanels";
import { SideTabsPanels } from "../SidePanels/TabPanels/SideTabsPanels";
import { TopBar } from "../TopBar/TopBar";
import { ViewAll } from "./ViewAll";
import { TextInfoEditProvider } from "../TextInfoEdit/TextInfoEditContext";
import { TextInfoSplitLayout } from "../TextInfoEdit/TextInfoSplitLayout";

/**
 * Styles
 */
import "./App.scss";

/**
 * App
 */
class App extends Component {
  relationsRef = React.createRef();

  componentDidMount() {
    // Hack to activate app hotkeys
    window.blur();
    document.body.focus();
  }

  renderSuccess() {
    return (
      <div className={cn("editor").toClassName()}>
        <Result status="success" title={getEnv(this.props.store).messages.DONE} />
      </div>
    );
  }

  renderNoAnnotation() {
    return (
      <div className={cn("editor").toClassName()}>
        <Result status="success" title={getEnv(this.props.store).messages.NO_COMP_LEFT} />
      </div>
    );
  }

  renderNothingToLabel(store) {
    const hasNavigateToDataList = typeof getEnv(store).events?.invoke === "function" && getEnv(store).events?.hasEvent?.("navigateToDataList");
    const isQualityCheckMode =
      typeof window !== "undefined" && new URLSearchParams(window.location.search).get("quality_check") === "1";
    console.log("[完成页] renderNothingToLabel", {
      noTask: store.noTask,
      isQualityCheckMode,
      dailyLimitReached: store.dailyLimitReached,
      search: typeof window !== "undefined" ? window.location.search : "",
      queuePosition: store.queuePosition,
      queueTotal: store.queueTotal,
      qcManualCheckPercentage: store.qcManualCheckPercentage,
    });

    if (store.dailyLimitReached) {
      return (
        <div
          className={cn("editor").toClassName()}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            paddingBottom: "30vh",
          }}
        >
          <Result status="warning" title="今日标注任务已达上限" />
          <div className={cn("sub__result").toClassName()}>
            您今日已经标注 {store.dailyLimitCompletedToday} 个，明日才能领取新的标注子任务
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap", justifyContent: "center" }}>
            {hasNavigateToDataList && (
              <Button
                onClick={() => getEnv(store).events.invoke("navigateToDataList")}
                variant="neutral"
                className="mx-0 my-4"
                aria-label="返回任务数据列表"
              >
                返回任务数据列表
              </Button>
            )}
          </div>
        </div>
      );
    }

    let subTitle = "队列中的所有任务已完成";
    if (isQualityCheckMode) {
      const totalTasks = Number(store.queueTotal) || 0;
      const qualityProgress = Number(store.queuePosition) ?? 0; // 无任务时 store 中为已质检数
      const ratioPct = totalTasks > 0 ? (qualityProgress / totalTasks) * 100 : 0;
      let thresholdPct = Number(store.qcManualCheckPercentage);
      if (Number.isNaN(thresholdPct)) thresholdPct = 0;
      if (thresholdPct > 0 && thresholdPct <= 1) thresholdPct = thresholdPct * 100;
      const reachedSampling = totalTasks > 0 && ratioPct >= thresholdPct - 0.01;
      console.log("[QC 完成页]", {
        qualityProgress: store.queuePosition,
        totalTasks: store.queueTotal,
        qcManualCheckPercentage: store.qcManualCheckPercentage,
        ratioPct: ratioPct.toFixed(2),
        thresholdPct,
        reachedSampling,
        subTitle: reachedSampling ? "已达到抽样检查比例" : "当前暂无待质检任务",
      });
      subTitle = reachedSampling
        ? "队列中的任务已达到抽样检查比例"
        : "当前暂无待质检任务";
    }

    return (
      <div
        className={cn("editor").toClassName()}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          paddingBottom: "30vh",
        }}
      >
        <Result status="success" title={getEnv(this.props.store).messages.NO_NEXT_TASK} />
        <div className={cn("sub__result").toClassName()}>{subTitle}</div>
        <div style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap", justifyContent: "center" }}>
          {store.taskHistory.length > 0 && (
            <Button
              onClick={(e) => store.prevTask(e, true)}
              variant="neutral"
              className="mx-0 my-4"
              aria-label="上一个任务"
            >
              前往上一个任务
            </Button>
          )}
          {hasNavigateToDataList && (
            <Button
              onClick={() => getEnv(store).events.invoke("navigateToDataList")}
              variant="neutral"
              className="mx-0 my-4"
              aria-label="返回任务数据列表"
            >
              返回任务数据列表
            </Button>
          )}
        </div>
      </div>
    );
  }

  renderNoAccess() {
    return (
      <div className={cn("editor").toClassName()}>
        <Result status="warning" title={getEnv(this.props.store).messages.NO_ACCESS} />
      </div>
    );
  }

  renderConfigValidationException(store) {
    return (
      <div className={cn("main-view").toClassName()}>
        <div className={cn("main-view").elem("annotation").toClassName()}>
          <TreeValidation errors={this.props.store.annotationStore.validation} />
        </div>
        {!isFF(FF_DEV_3873) && store.hasInterface("infobar") && (
          <div className={cn("main-view").elem("infobar").toClassName()}>任务 #{store.task.id}</div>
        )}
      </div>
    );
  }

  renderLoader() {
    const loadingTitle = getEnv(this.props.store).messages.DATA_LOADING || "数据加载等待标注";

    return (
      <div
        className={cn("editor").toClassName()}
        data-testid="data-loading-wait-label"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          paddingBottom: "30vh",
        }}
      >
        <div className={cn("data-loading").toClassName()}>
          <div className={cn("data-loading").elem("bar").mod({ animated: true }).toClassName()} />
          <div className={cn("data-loading").elem("text").toClassName()}>{loadingTitle}</div>
        </div>
      </div>
    );
  }

  _renderUI(root, as) {
    if (as.viewingAll && getRoot(as).hasInterface("annotations:view-all")) {
      return this.renderAllAnnotations();
    }

    const store = this.props.store;

    return (
      <div
        key={(as.selectedHistory ?? as.selected)?.id}
        className={cn("main-view").toClassName()}
        onScrollCapture={this._notifyScroll}
      >
        <TextInfoSplitLayout store={store}>
          <div className={cn("main-view").elem("annotation").toClassName()}>
            {<Annotation root={root} annotation={as.selected} />}
            {this.renderRelations(as.selected)}
            {this.renderCommentsOverlay(as.selected)}
          </div>
        </TextInfoSplitLayout>
        {!isFF(FF_DEV_3873) && getRoot(as).hasInterface("infobar") && this._renderInfobar(as)}
      </div>
    );
  }

  _renderInfobar(as) {
    const { id, queue } = getRoot(as).task;

    return (
      <Space className={cn("main-view").elem("infobar").toClassName()} size="small">
        <span>任务 #{id}</span>

        {queue && <span>{queue}</span>}
      </Space>
    );
  }

  renderAllAnnotations() {
    const as = this.props.store.annotationStore;
    const entities = [...as.annotations, ...as.predictions];

    if (isFF(FF_SIMPLE_INIT)) {
      // the same sorting we have in AnnotationsCarousel, so we'll see the same order in both places
      sortAnnotations(entities);
    }

    return <ViewAll store={as} annotations={entities} root={as.root} />;
  }

  renderRelations(selectedStore) {
    const store = selectedStore.relationStore;
    const taskData = this.props.store.task?.data;

    return (
      <RelationsOverlay
        key={guidGenerator()}
        store={store}
        ref={this.relationsRef}
        tags={selectedStore.names}
        taskData={taskData}
      />
    );
  }

  renderCommentsOverlay(selectedAnnotation) {
    const { store } = this.props;
    const { commentStore } = store;

    if (!store.hasInterface("annotations:comments") || !commentStore.isCommentable) return null;
    return <CommentsOverlay commentStore={commentStore} annotation={selectedAnnotation} />;
  }

  render() {
    const { store } = this.props;
    const as = store.annotationStore;
    const selectedRoot = as.selected?.root;
    const storeRoot = as.root;
    const rootHasTags = (node) =>
      !!(node && (node.type !== "view" || (node.children && node.children.length > 0)));
    const root = rootHasTags(selectedRoot) ? selectedRoot : storeRoot || selectedRoot;
    const { settings } = store;

    console.log("[LSF App render]", { noTask: store.noTask, isLoading: store.isLoading, hasRoot: !!root });

    if (store.isLoading) return this.renderLoader();

    if (store.noTask) return this.renderNothingToLabel(store);

    // 质检模式：已达到抽样检查比例时也跳转到「任务质检完成页面」（与标注完成页一致）
    const isQualityCheckMode =
      typeof window !== "undefined" && new URLSearchParams(window.location.search).get("quality_check") === "1";
    if (isQualityCheckMode) {
      const totalTasks = Number(store.queueTotal) || 0;
      const qualityProgressForRatio = Math.max(0, (Number(store.queuePosition) || 0) - 1);
      const ratioPct = totalTasks > 0 ? (qualityProgressForRatio / totalTasks) * 100 : 0;
      let thresholdPct = Number(store.qcManualCheckPercentage);
      if (Number.isNaN(thresholdPct)) thresholdPct = 0;
      if (thresholdPct > 0 && thresholdPct <= 1) thresholdPct = thresholdPct * 100;
      if (totalTasks > 0 && ratioPct >= thresholdPct - 0.01) return this.renderNothingToLabel(store);
    }

    if (store.noAccess) return this.renderNoAccess();

    if (store.labeledSuccess) return this.renderSuccess();

    // 标注树尚未就绪时：只要还在领题/已有当前 task，一律显示加载，禁止「没有更多标注」。
    // 「标注所有任务」路径上 expandJson / 初始化可能早于 isLoading，或 isLoading 被并发 load 提前关掉。
    if (!root) {
      const hasAssignedTask = !!store.task?.id;
      if (store.noTask && !hasAssignedTask) return this.renderNoAnnotation();
      return this.renderLoader();
    }

    const viewingAll = as.viewingAll;

    // tags can be styled in config when user is awaiting for suggestions from ML backend
    const mainContent = (
      <div
        className={cn("main-content")
          .mix(...(store.awaitingSuggestions ? ["requesting"] : []))
          .toClassName()}
      >
        {as.validation === null
          ? this._renderUI(as.selectedHistory?.root ?? root, as)
          : this.renderConfigValidationException(store)}
      </div>
    );

    const isBulkMode = isFF(FF_BULK_ANNOTATION) && !isSelfServe() && store.hasInterface("annotation:bulk");
    const newUIEnabled = isFF(FF_DEV_3873);

    return (
      <div
        className={cn("editor").mod({ fullscreen: settings.fullscreen }).toClassName()}
        ref={isFF(FF_LSDV_4620_3_ML) ? reactCleaner(this) : null}
      >
        <Settings store={store} />
        <Provider store={store}>
          <TextInfoEditProvider store={store}>
            <ToastProvider>
            {newUIEnabled ? (
              <InstructionsModal
                visible={store.showingDescription}
                onCancel={() => store.toggleDescription()}
                title={store.hasInterface("review") ? "审核说明" : "标注说明"}
              >
                {store.description}
              </InstructionsModal>
            ) : (
              <>
                {store.showingDescription && (
                  <div className="p-base mb-base">
                    {/* biome-ignore lint/security/noDangerouslySetInnerHtml: we need html here and it's sanitized */}
                    <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(store.description) }} />
                  </div>
                )}
              </>
            )}

            {isDefined(store) && store.hasInterface("topbar") && <TopBar store={store} />}
            <div
              className={cn("wrapper")
                .mod({
                  viewAll: viewingAll,
                  bsp: settings.effectiveBottomSidePanel,
                  showingBottomBar: newUIEnabled,
                })
                .toClassName()}
            >
              {newUIEnabled ? (
                isBulkMode || !store.hasInterface("side-column") ? (
                  <>
                    {mainContent}
                    {store.hasInterface("topbar") && <BottomBar store={store} />}
                  </>
                ) : (
                  <SideTabsPanels
                    panelsHidden={viewingAll}
                    currentEntity={as.selectedHistory ?? as.selected}
                    regions={as.selected.regionStore}
                    showComments={store.hasInterface("annotations:comments")}
                    focusTab={store.commentStore.tooltipMessage ? "comments" : null}
                  >
                    {mainContent}
                    {store.hasInterface("topbar") && <BottomBar store={store} />}
                  </SideTabsPanels>
                )
              ) : isBulkMode || !store.hasInterface("side-column") ? (
                mainContent
              ) : (
                <SidePanels
                  panelsHidden={viewingAll}
                  currentEntity={as.selectedHistory ?? as.selected}
                  regions={as.selected.regionStore}
                >
                  {mainContent}
                </SidePanels>
              )}
            </div>
            <ToastViewport />
          </ToastProvider>
          </TextInfoEditProvider>
        </Provider>
        {store.hasInterface("debug") && <Debug store={store} />}
      </div>
    );
  }

  _notifyScroll = () => {
    if (this.relationsRef.current) {
      this.relationsRef.current.onResize();
    }
  };
}

export default observer(App);
