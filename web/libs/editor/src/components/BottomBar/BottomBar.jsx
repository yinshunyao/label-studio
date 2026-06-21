import { observer } from "mobx-react";
import { cn } from "../../utils/bem";
import { Actions } from "./Actions";
import { Controls } from "./Controls";
import { TaskStatusTag } from "./TaskStatusTag";
import "./BottomBar.scss";
import { FF_DEV_3873, isFF } from "../../utils/feature-flags";

export const BottomBar = observer(({ store }) => {
  const annotationStore = store.annotationStore;
  const entity = annotationStore?.selected;
  const isPrediction = entity?.type === "prediction";

  const isViewAll = annotationStore?.viewingAll === true;

  // 检测是否为质检模式
  const urlParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const isQualityCheckMode = urlParams.get("quality_check") === "1";

  return store && !isViewAll ? (
    <div
      className={cn("bottombar").toClassName()}
      style={{ borderTop: isFF(FF_DEV_3873) && "1px solid rgba(0,0,0,0.1)" }}
    >
      <div className={cn("bottombar").elem("group").toClassName()}>
        <Actions store={store} />
      </div>
      {/* 在设置和操作按钮中间显示子任务状态标签（标注员和质检员都能看到） */}
      <div className={cn("bottombar").elem("group").toClassName()}>
        <div className={cn("bottombar").elem("section").toClassName()}>
          <TaskStatusTag store={store} />
        </div>
      </div>
      <div className={cn("bottombar").elem("group").toClassName()}>
        {store.hasInterface("controls") && (store.hasInterface("review") || !isPrediction) && (
          <div className={cn("bottombar").elem("section").mod({ flat: true }).toClassName()}>
            <Controls annotation={entity} />
          </div>
        )}
      </div>
    </div>
  ) : null;
});
