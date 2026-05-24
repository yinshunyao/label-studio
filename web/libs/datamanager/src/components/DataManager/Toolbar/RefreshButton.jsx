import { inject } from "mobx-react";
import { IconRefresh } from "@humansignal/icons";
import { Button } from "@humansignal/ui";
import { getCardGridAnnotateMode } from "../../../utils/classificationQuickLabel";
import {
  refreshAnnotatorGridAfterSubmit,
  reloadCurrentViewTaskList,
} from "../../../utils/classificationBatchSubmit";

const injector = inject(({ store }) => {
  return {
    store,
    needsDataFetch: store.needsDataFetch,
    projectFetch: store.projectFetch,
  };
});

export const RefreshButton = injector(({ store, needsDataFetch, projectFetch, size, style, ...rest }) => {
  return (
    <Button
      size={size ?? "small"}
      look={needsDataFetch ? "filled" : "outlined"}
      variant={needsDataFetch ? "primary" : "neutral"}
      waiting={projectFetch}
      aria-label="刷新数据"
      onClick={async () => {
        if (getCardGridAnnotateMode() === "annotate") {
          await refreshAnnotatorGridAfterSubmit(store);
        } else {
          await store.fetchProject({ force: true, interaction: "refresh" });
          await reloadCurrentViewTaskList(store.currentView, "refresh");
        }
      }}
    >
      <IconRefresh />
    </Button>
  );
});
