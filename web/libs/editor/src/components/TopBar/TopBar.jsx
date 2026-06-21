import { getEnv } from "mobx-state-tree";
import { observer } from "mobx-react";

import { IconViewAll, IconPlus } from "@humansignal/icons";
import { Button } from "@humansignal/ui";
import { ff } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { isSelfServe } from "../../utils/billing";
import { FF_BULK_ANNOTATION, FF_DEV_3873, isFF } from "../../utils/feature-flags";
import { AnnotationsCarousel } from "../AnnotationsCarousel/AnnotationsCarousel";
import { DynamicPreannotationsToggle } from "../AnnotationTab/DynamicPreannotationsToggle";
import { TaskStatusTag } from "../BottomBar/TaskStatusTag";
import { TextInfoEditButton } from "../TextInfoEdit/TextInfoEditButton";
import { Actions } from "./Actions";
import { Annotations } from "./Annotations";
import { Controls } from "./Controls";
import { CurrentTask } from "./CurrentTask";

import "./TopBar.scss";

export const TopBar = observer(({ store }) => {
  const annotationStore = store.annotationStore;
  const entity = annotationStore?.selected;
  const isPrediction = entity?.type === "prediction";

  const isViewAll = annotationStore?.viewingAll === true;
  const isBulkMode = isFF(FF_BULK_ANNOTATION) && !isSelfServe() && store.hasInterface("annotation:bulk");

  const hasNavigateToDataList =
    typeof getEnv(store).events?.invoke === "function" && getEnv(store).events?.hasEvent?.("navigateToDataList");

  if (isFF(FF_DEV_3873) && isBulkMode) return null;

  return store ? (
    <div
      className={cn("topbar")
        .mod({ newLabelingUI: isFF(FF_DEV_3873) })
        .toClassName()}
    >
      {isFF(FF_DEV_3873) ? (
        <>
          <div className={cn("topbar").elem("group").toClassName()}>
            <CurrentTask store={store} />
            {hasNavigateToDataList && (
              <div className={cn("topbar").elem("section").mod({ textTools: true }).toClassName()}>
                <TaskStatusTag store={store} />
                <TextInfoEditButton store={store} />
              </div>
            )}
            {store.hasInterface("annotations:view-all") && (
              <Button
                className={"topbar__button"}
                type={isViewAll ? undefined : "string"}
                aria-label="比较所有标注"
                onClick={annotationStore.toggleViewingAllAnnotations}
                variant={isViewAll ? "primary" : "neutral"}
                look={isViewAll ? "filled" : "string"}
                tooltip="比较所有标注"
                size="small"
              >
                <IconViewAll />
              </Button>
            )}
            {store.hasInterface("annotations:add-new") && (
              <Button
                className={"topbar__button"}
                type={isViewAll ? undefined : "text"}
                aria-label="创建标注"
                variant="neutral"
                size="small"
                look="string"
                tooltip="创建新标注"
                onClick={(event) => {
                  event.preventDefault();
                  const created = store.annotationStore.createAnnotation();

                  store.annotationStore.selectAnnotation(created.id, { exitViewAll: true });
                }}
              >
                <IconPlus />
              </Button>
            )}
            {(!isViewAll || ff.isActive(ff.FF_SUMMARY)) && (
              <AnnotationsCarousel
                store={store}
                annotationStore={store.annotationStore}
                commentStore={store.commentStore}
              />
            )}
          </div>
          {hasNavigateToDataList && (
            <div className={cn("topbar").elem("group").mod({ right: true }).toClassName()}>
              <Button
                className={"topbar__button"}
                type="string"
                aria-label="返回数据列表"
                variant="neutral"
                size="small"
                look="string"
                tooltip="返回当前任务的数据列表页面"
                onClick={() => getEnv(store).events.invoke("navigateToDataList")}
              >
                返回数据列表
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className={cn("topbar").elem("group").toClassName()}>
            {!isBulkMode && <CurrentTask store={store} />}
            {!isViewAll && !isBulkMode && (
              <Annotations store={store} annotationStore={store.annotationStore} commentStore={store.commentStore} />
            )}
            <Actions store={store} />
          </div>
          <div className={cn("topbar").elem("group").toClassName()}>
            {!isViewAll && (
              <div className={cn("topbar").elem("section").toClassName()}>
                <DynamicPreannotationsToggle />
              </div>
            )}
            {!isViewAll && store.hasInterface("controls") && (store.hasInterface("review") || !isPrediction) && (
              <div
                className={cn("topbar").elem("section").mod({ flat: true }).toClassName()}
                style={{ width: 320, boxSizing: "border-box" }}
              >
                <Controls annotation={entity} />
              </div>
            )}
            {hasNavigateToDataList && (
              <div className={cn("topbar").elem("section").toClassName()}>
                <Button
                  type="string"
                  aria-label="返回数据列表"
                  variant="neutral"
                  size="small"
                  look="string"
                  onClick={() => getEnv(store).events.invoke("navigateToDataList")}
                >
                  返回数据列表
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  ) : null;
});
