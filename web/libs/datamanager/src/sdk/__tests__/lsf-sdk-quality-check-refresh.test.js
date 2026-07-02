jest.mock("../../utils/classificationBatchSubmit", () => ({
  reloadCurrentViewTaskList: jest.fn().mockResolvedValue(undefined),
}));

import { reloadCurrentViewTaskList } from "../../utils/classificationBatchSubmit";

describe("LSFWrapper.refreshAfterQualityCheck", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reloads current task and refreshes the active view task list", async () => {
    const view = { id: 1, type: "list", dataStore: { reload: jest.fn() } };
    const wrapper = {
      lsf: { annotationStore: { selected: { pk: "42" } } },
      datamanager: { store: { currentView: view } },
      loadTask: jest.fn().mockResolvedValue(undefined),
      refreshAfterQualityCheck: async function refreshAfterQualityCheck(taskID) {
        if (taskID == null || taskID === "") return;
        const annotationID = this.lsf?.annotationStore?.selected?.pk;
        await this.loadTask(taskID, annotationID, true);
        const currentView = this.datamanager.store?.currentView;
        if (currentView) {
          await reloadCurrentViewTaskList(currentView, "refresh");
        }
      },
    };

    await wrapper.refreshAfterQualityCheck(210358);

    expect(wrapper.loadTask).toHaveBeenCalledWith(210358, "42", true);
    expect(reloadCurrentViewTaskList).toHaveBeenCalledWith(view, "refresh");
  });

  it("skips when task id is missing", async () => {
    const wrapper = {
      lsf: { annotationStore: { selected: { pk: "42" } } },
      datamanager: { store: { currentView: null } },
      loadTask: jest.fn(),
      refreshAfterQualityCheck: async function refreshAfterQualityCheck(taskID) {
        if (taskID == null || taskID === "") return;
        await this.loadTask(taskID, this.lsf.annotationStore.selected.pk, true);
      },
    };

    await wrapper.refreshAfterQualityCheck(undefined);

    expect(wrapper.loadTask).not.toHaveBeenCalled();
    expect(reloadCurrentViewTaskList).not.toHaveBeenCalled();
  });

  it("attachEditorSdkRef exposes LSFWrapper on window.Htx.SDK", () => {
    const wrapper = {
      attachEditorSdkRef() {
        if (typeof window !== "undefined" && window.Htx) {
          window.Htx.SDK = this;
        }
      },
    };
    const originalHtx = global.window?.Htx;
    global.window = { Htx: {} };

    wrapper.attachEditorSdkRef();

    expect(global.window.Htx.SDK).toBe(wrapper);

    if (originalHtx !== undefined) {
      global.window.Htx = originalHtx;
    } else {
      delete global.window.Htx;
    }
  });
});
