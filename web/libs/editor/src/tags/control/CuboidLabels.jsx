import { observer } from "mobx-react";
import { types } from "mobx-state-tree";
import { useState } from "react";

import LabelMixin from "../../mixins/LabelMixin";
import Registry from "../../core/Registry";
import SelectedModelMixin from "../../mixins/SelectedModel";
import Types from "../../core/Types";
import { HtxLabels, LabelsModel } from "./Labels/Labels";
import { guidGenerator } from "../../core/Helpers";
import ControlBase from "./Base";

const Validation = types.model({
  controlledTags: Types.unionTag(["PointCloud"]),
});

const ModelAttrs = types
  .model("CuboidLabelsModel", {
    pid: types.optional(types.string, guidGenerator),
    type: "cuboidlabels",
    children: Types.unionArray(["label", "header", "view", "hypertext"]),
  })
  .views((self) => ({
    get hasStates() {
      const states = self.states();

      return states && states.length > 0;
    },
  }));

const Composition = types.compose(
  ControlBase,
  LabelsModel,
  ModelAttrs,
  Validation,
  LabelMixin,
  SelectedModelMixin.props({ _child: "LabelModel" }),
);

const CuboidLabelsModel = types.compose("CuboidLabelsModel", Composition);

const HtxCuboidLabels = observer(({ item }) => {
  const [transformMode, setTransformMode] = useState("translate");
  const annotationReadOnly = typeof item?.annotation?.isReadOnly === "function" ? item.annotation.isReadOnly() : false;
  const canAnnotate = !annotationReadOnly;
  const hasSelectedCuboid = !!(item?.annotation?.regions || []).find(
    (r) => r.type === "cuboid3dregion" && (r.selected || r.highlighted),
  );
  const toName = item?.toname || item?.toNameTag?.name || "";

  const applyTransformMode = (mode) => {
    if (!["translate", "scale", "rotate"].includes(mode)) return;
    setTransformMode(mode);
    window.dispatchEvent(new CustomEvent("ls-pointcloud:set-transform-mode", { detail: { mode, toName } }));
  };

  return (
    <div>
      <HtxLabels item={item} />
      {canAnnotate && (
        <div style={{ marginTop: 8, color: "#475569", fontSize: 12, lineHeight: 1.6 }}>
          {hasSelectedCuboid && (
            <div style={{ marginBottom: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ color: "#0f172a" }}>立方体框编辑模式：</span>
              <button
                type="button"
                onClick={() => applyTransformMode("translate")}
                style={{
                  border: "1px solid #cbd5e1",
                  background: transformMode === "translate" ? "#e2e8f0" : "#fff",
                  borderRadius: 6,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                移动
              </button>
              <button
                type="button"
                onClick={() => applyTransformMode("scale")}
                style={{
                  border: "1px solid #cbd5e1",
                  background: transformMode === "scale" ? "#e2e8f0" : "#fff",
                  borderRadius: 6,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                缩放
              </button>
              <button
                type="button"
                onClick={() => applyTransformMode("rotate")}
                style={{
                  border: "1px solid #cbd5e1",
                  background: transformMode === "rotate" ? "#e2e8f0" : "#fff",
                  borderRadius: 6,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                旋转
              </button>
            </div>
          )}
          <div>操作帮助：先在 CuboidLabels 选择类别，再在画布按下-拖拽-抬起创建立方体框。</div>
          <div>点击框可选中后编辑；快捷键：G=移动，S=缩放，R=旋转。</div>
        </div>
      )}
    </div>
  );
});

Registry.addTag("cuboidlabels", CuboidLabelsModel, HtxCuboidLabels);

export { HtxCuboidLabels, CuboidLabelsModel };
