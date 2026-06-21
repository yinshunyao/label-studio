import { getRoot, types } from "mobx-state-tree";
import { StringOrNumber } from "../types";

/** @param {string|number} a @param {string|number} b */
function sameSelectionId(a, b) {
  if (a == null || b == null) return false;
  return String(a) === String(b);
}

/** @param {import("mobx-state-tree").IMSTArray<typeof StringOrNumber>} list @param {string|number} id */
function findSelectionIndex(list, id) {
  return list.findIndex((item) => sameSelectionId(item, id));
}

export const TabSelectedItems = types
  .model("TabSelectedItems", {
    all: false,
    list: types.optional(types.array(StringOrNumber), []),
  })
  .views((self) => ({
    get snapshot() {
      return {
        all: self.all,
        [self.listName]: Array.from(self.list),
      };
    },

    get listName() {
      return self.all ? "excluded" : "included";
    },

    get hasSelected() {
      return self.isAllSelected || self.isIndeterminate;
    },

    get isAllSelected() {
      return self.all && self.list.length === 0;
    },

    get isIndeterminate() {
      return self.list.length > 0;
    },

    get length() {
      return self.list.length;
    },

    get total() {
      if (self.all) {
        const totalCount = getRoot(self).dataStore.total ?? 0;

        return totalCount - self.length;
      }
      return self.length;
    },

    isSelected(id) {
      if (self.all) {
        return findSelectionIndex(self.list, id) < 0;
      }
      return findSelectionIndex(self.list, id) >= 0;
    },
  }))
  .actions((self) => ({
    afterCreate() {
      self._invokeChangeEvent();
    },

    toggleSelectedAll() {
      if (!self.all || !(self.all && self.isIndeterminate)) {
        self.all = !self.all;
      }

      self.list = [];
      self._invokeChangeEvent();
    },

    addItem(id) {
      if (findSelectionIndex(self.list, id) < 0) {
        self.list.push(id);
      }
      self._invokeChangeEvent();
    },

    removeItem(id) {
      const index = findSelectionIndex(self.list, id);
      if (index >= 0) {
        self.list.splice(index, 1);
      }
      self._invokeChangeEvent();
    },

    toggleItem(id) {
      const index = findSelectionIndex(self.list, id);
      if (index >= 0) {
        self.list.splice(index, 1);
      } else {
        self.list.push(id);
      }
      self._invokeChangeEvent();
    },

    update(data) {
      self.all = data?.all ?? self.all;
      self.list = data?.[self.listName] ?? self.list;
      self._invokeChangeEvent();
    },

    clear() {
      self.all = false;
      self.list = [];
      self._invokeChangeEvent();
    },

    _invokeChangeEvent() {
      getRoot(self).SDK.invoke("taskSelectionChanged", self);
    },
  }))
  .preProcessSnapshot((sn) => {
    const { included, excluded, all } = sn ?? {};
    const result = { all, list: sn.list ?? (all ? excluded : included) };

    return result;
  });
