import { BimPreview, resolveBimPreviewSource } from "@humansignal/app-common";
import { inject, observer } from "mobx-react";
import { types } from "mobx-state-tree";

import ObjectTag from "../../../components/Tags/Object";
import Registry from "../../../core/Registry";
import { AnnotationMixin } from "../../../mixins/AnnotationMixin";
import ProcessAttrsMixin from "../../../mixins/ProcessAttrs";
import { parseValue } from "../../../utils/data";
import Base from "../Base";

const Model = types
  .model({
    type: "bimmodel",
    value: types.maybeNull(types.string),
    _value: types.optional(types.string, ""),
    height: types.optional(types.string, "760px"),
  })
  .actions((self) => ({
    updateValue(store) {
      const value = parseValue(self.value, store.task.dataObj);
      self._value = typeof value === "string" ? value : "";
    },
  }));

const BIMModelModel = types.compose("BIMModelModel", Base, ProcessAttrsMixin, AnnotationMixin, Model);

const HtxBIMModel = inject("store")(
  observer(({ item, store }) => {
    const taskData = store?.task?.dataObj || {};
    const previewSource = resolveBimPreviewSource(taskData.bim_source_path || item._value, taskData.bim_data_source_id);

    return (
      <ObjectTag item={item}>
        {previewSource ? (
          <BimPreview
            dataSourceId={previewSource.dataSourceId}
            sourcePath={previewSource.sourcePath}
            height={item.height || "760px"}
          />
        ) : (
          <div
            style={{
              minHeight: item.height || "760px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px dashed #cbd5e1",
              borderRadius: 8,
              background: "#f8fafc",
              color: "#64748b",
            }}
          >
            BIM 模型缺少数据源或文件路径
          </div>
        )}
      </ObjectTag>
    );
  }),
);

Registry.addTag("bimmodel", BIMModelModel, HtxBIMModel);
Registry.addObjectType(BIMModelModel);

export { HtxBIMModel, BIMModelModel };
