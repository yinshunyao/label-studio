import { types } from "mobx-state-tree";

const PersistentStateMixin = types
  .model({})
  .views(() => ({
    get persistentValuesKey() {
      return "labelStudio:storedValues";
    },

    get persistentValues() {
      return {};
    },

    get persistentFingerprint() {
      return {};
    },
  }))
  .actions((self) => ({
    afterCreate() {
      setTimeout(self.restoreValues);
    },

    beforeDestroy() {
      self.storeValues();
    },

    storeValues() {
      const key = self.persistentValuesKey;
      const obj = { ...self.persistentFingerprint, values: self.persistentValues };

      localStorage.setItem(key, JSON.stringify(obj));
    },

    restoreValues() {
      const stored = JSON.parse(localStorage.getItem(self.persistentValuesKey) || "{}");

      if (!stored) return;
      if (!Object.keys(self.persistentFingerprint).every((key) => stored[key] === self.persistentFingerprint[key]))
        return;

      const values = stored.values || {};

      for (const key of Object.keys(values)) {
        try {
          // For array types, use replace method if available, otherwise direct assignment
          if (Array.isArray(self[key]) && Array.isArray(values[key])) {
            self[key].replace(values[key]);
          } else {
            self[key] = values[key];
          }
        } catch (error) {
          // Silently skip properties that can't be restored
          console.warn(`Failed to restore property ${key}:`, error);
        }
      }
    },
  }));

export default PersistentStateMixin;
