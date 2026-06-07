import { observer } from "mobx-react";
import { types } from "mobx-state-tree";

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

const ModelAttrs = types.model("PointLabelsModel", {
  pid: types.optional(types.string, guidGenerator),
  type: "pointlabels",
  children: Types.unionArray(["label", "header", "view", "hypertext"]),
});

const Composition = types.compose(
  ControlBase,
  LabelsModel,
  ModelAttrs,
  Validation,
  LabelMixin,
  SelectedModelMixin.props({ _child: "LabelModel" }),
);

const PointLabelsModel = types.compose("PointLabelsModel", Composition);

const HtxPointLabels = observer(({ item }) => {
  const annotationReadOnly = typeof item?.annotation?.isReadOnly === "function" ? item.annotation.isReadOnly() : false;
  const canAnnotate = !annotationReadOnly;

  return (
    <div>
      <HtxLabels item={item} />
      {canAnnotate && (
        <div style={{ marginTop: 8, color: "#475569", fontSize: 12, lineHeight: 1.6 }}>
          <div>操作帮助：点击点云可更新锚点，选中 PointLabels 后可创建点标注。</div>
        </div>
      )}
    </div>
  );
});

Registry.addTag("pointlabels", PointLabelsModel, HtxPointLabels);

export { HtxPointLabels, PointLabelsModel };
