import React from "react";
import { inject, observer } from "mobx-react";
import { types } from "mobx-state-tree";

import ObjectTag from "../../../components/Tags/Object";
import Registry from "../../../core/Registry";
import { AnnotationMixin } from "../../../mixins/AnnotationMixin";
import ProcessAttrsMixin from "../../../mixins/ProcessAttrs";
import { parseValue } from "../../../utils/data";
import { resolveLocalStorageURL } from "../../../utils/utilities";
import Base from "../Base";

const resolveViewerUrl = (sourceUrl) => {
  const resolvedSource = resolveLocalStorageURL(sourceUrl || "");
  if (!resolvedSource) return "";

  const hostname = window.APP_SETTINGS?.hostname || window.location.origin;
  const viewerUrl = new URL("/static/bim-viewer/view.html", hostname);

  viewerUrl.searchParams.set("url", resolvedSource);
  viewerUrl.searchParams.set("viewer_version", "20260629_overlay_fix");

  return viewerUrl.toString();
};

const Model = types
  .model({
    type: "bimmodel",
    value: types.maybeNull(types.string),
    _value: types.optional(types.string, ""),
    height: types.optional(types.string, "760px"),
  })
  .views((self) => ({
    get viewerUrl() {
      return resolveViewerUrl(self._value);
    },
  }))
  .actions((self) => ({
    updateValue(store) {
      const value = parseValue(self.value, store.task.dataObj);
      self._value = typeof value === "string" ? value : "";
    },
  }));

const BIMModelModel = types.compose("BIMModelModel", Base, ProcessAttrsMixin, AnnotationMixin, Model);

const HtxBIMModel = inject("store")(
  observer(({ item }) => {
    const viewerUrl = item.viewerUrl;

    return (
      <ObjectTag item={item}>
        {viewerUrl ? (
          <iframe
            src={viewerUrl}
            title={item.name || "bim-model-viewer"}
            style={{
              width: "100%",
              height: item.height || "760px",
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              background: "#0f172a",
            }}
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
            BIM 模型地址未提供
          </div>
        )}
      </ObjectTag>
    );
  }),
);

Registry.addTag("bimmodel", BIMModelModel, HtxBIMModel);
Registry.addObjectType(BIMModelModel);

export { HtxBIMModel, BIMModelModel };
