import { observer } from "mobx-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FilterDropdown } from "../../Filters/FilterDropdown";
import {
  addClassificationLabelToProject,
  buildClassificationCreateOption,
  isClassificationCreateOption,
} from "../../../utils/classificationLabelAdd";
import { matchClassificationLabel } from "../../../utils/classificationPinyinSearch";
import {
  getClassificationChoiceItems,
  getClassificationLabelsFromTask,
  getPendingClassificationLabels,
  hasPendingClassificationLabels,
  normalizeLabelsFromSelectValue,
  setPendingClassificationLabels,
} from "../../../utils/classificationQuickLabel";

export const GridClassificationSelect = observer(
  ({ row, control, tasks, onEnsureSelect, projectId, store, onProjectLabelsUpdated }) => {
    const defaultLabels = useMemo(
      () => getClassificationLabelsFromTask(row),
      [row.id, row.source, row.updated],
    );
    const defaultLabelsKey = useMemo(() => defaultLabels.join("\u0000"), [defaultLabels]);

    const [value, setValue] = useState(() => {
      const pending = getPendingClassificationLabels(row.id);
      return pending !== undefined ? pending : defaultLabels;
    });
    const [searchQuery, setSearchQuery] = useState("");
    const [addingLabel, setAddingLabel] = useState(false);

    const baseItems = useMemo(() => getClassificationChoiceItems(control, tasks), [control, tasks]);
    const dropdownItems = useMemo(() => {
      const q = searchQuery.trim();
      if (!q) return baseItems;
      return [...baseItems, buildClassificationCreateOption(q)];
    }, [baseItems, searchQuery]);
    const isMultiple = Boolean(control?.multiple);

    const displayValue = useMemo(() => {
      if (isMultiple) return value;
      return value?.length ? value[0] : undefined;
    }, [isMultiple, value]);

    const applyLabels = useCallback(
      (labels) => {
        const normalized = isMultiple ? labels : labels.slice(0, 1);
        setValue(normalized);
        setPendingClassificationLabels(row.id, normalized);
        if (normalized.length > 0) {
          onEnsureSelect?.(row.id);
        }
      },
      [isMultiple, onEnsureSelect, row.id],
    );

    useEffect(() => {
      if (hasPendingClassificationLabels(row.id)) {
        setValue(getPendingClassificationLabels(row.id));
        return;
      }
      const labels = defaultLabelsKey ? defaultLabelsKey.split("\u0000") : [];
      setValue(labels);
      if (labels.length) {
        setPendingClassificationLabels(row.id, labels);
      }
    }, [row.id, defaultLabelsKey]);

    const searchFilter = useCallback(
      (option, queryString) => {
        if (option?.isCreate) {
          const q = String(queryString ?? "").trim();
          return Boolean(q) && option.createLabel === q;
        }
        return matchClassificationLabel(option.label ?? option.value, queryString);
      },
      [baseItems],
    );

    const handleAddLabel = useCallback(
      async (labelName) => {
        const name = String(labelName ?? "").trim();
        if (!name || !projectId || addingLabel) return;
        setAddingLabel(true);
        try {
          await addClassificationLabelToProject(projectId, name);
          store?.appendClassificationLabel?.(name);
          await onProjectLabelsUpdated?.();
          applyLabels(isMultiple ? [...new Set([...(value || []), name])] : [name]);
          setSearchQuery("");
        } catch (err) {
          alert(err?.message || "添加标签失败");
        } finally {
          setAddingLabel(false);
        }
      },
      [addingLabel, applyLabels, isMultiple, onProjectLabelsUpdated, projectId, store, value],
    );

    const handleChange = useCallback(
      async (next) => {
        const normalized = normalizeLabelsFromSelectValue(next);
        if (normalized.some(isClassificationCreateOption)) {
          const labelName = searchQuery.trim();
          if (labelName) await handleAddLabel(labelName);
          return;
        }
        applyLabels(normalized);
      },
      [applyLabels, handleAddLabel, searchQuery],
    );

    if (!baseItems.length && !searchQuery.trim()) return null;

    return (
      <div
        style={{ maxWidth: 140, minWidth: 88, flex: "0 1 auto" }}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <FilterDropdown
          multiple={isMultiple}
          items={dropdownItems}
          value={displayValue}
          placeholder={addingLabel ? "添加中…" : "选择标签"}
          onChange={handleChange}
          disabled={addingLabel}
          searchFilter={searchFilter}
          onSearch={setSearchQuery}
          searchPlaceholder="搜索或输入新标签"
        />
      </div>
    );
  },
);
