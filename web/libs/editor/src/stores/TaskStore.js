import { getParent, types } from "mobx-state-tree";
import Utilities from "../utils";
import { buildTextContentDataPatch } from "../utils/textInfoEdit";

/**
 * Model for HTTP Basic Authorization
 */
const AuthStore = types.model({
  enable: types.optional(types.boolean, false),
  username: types.string,
  password: types.string,
  to: types.string,
});

/**
 * Task Store
 */
const TaskStore = types
  .model("Task", {
    id: types.maybeNull(types.number),
    load: types.optional(types.boolean, false),
    auth: types.maybeNull(AuthStore),
    agreement: types.maybeNull(types.number),
    /**
     * Data of task, may contain an object but in App Store will be transformed into string
     * MST doesn't support processing of dynamic objects with unkown keys value
     */
    data: types.maybeNull(types.string),
    queue: types.optional(types.maybeNull(types.string), null),
    /**
     * Whether this task can be skipped. Defaults to true if undefined.
     */
    allow_skip: types.optional(types.maybeNull(types.boolean), true),
    /**
     * 子任务状态（如标注中、整改中、质检中、复检中、审核中、复核中、已完成）。
     * 从 DM API 传入，用于 TopBar/BottomBar 展示。
     */
    task_status: types.optional(types.maybeNull(types.string), null),
  })
  .views((self) => ({
    get app() {
      return getParent(self);
    },

    /**
     * Return JSON with task data
     * @returns {object}
     */
    get dataObj() {
      if (Utilities.Checkers.isStringJSON(self.data)) {
        return JSON.parse(self.data);
      }
      if (typeof self.data === "object") {
        return self.data;
      }
      return null;
    },
  }))
  .actions((self) => ({
    updateTextContentData(content) {
      const dataObj = buildTextContentDataPatch(self.dataObj, content);
      self.data = JSON.stringify(dataObj);
    },
  }));

export default TaskStore;
