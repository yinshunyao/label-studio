import { types } from "mobx-state-tree";

import Registry from "../core/Registry";
import { guidGenerator } from "../core/Helpers";
import { AreaMixin } from "../mixins/AreaMixin";
import NormalizationMixin from "../mixins/Normalization";
import RegionsMixin from "../mixins/Regions";
import { PointCloudModel } from "../tags/object/PointCloud";

const Model = types
  .model({
    id: types.optional(types.identifier, guidGenerator),
    pid: types.optional(types.string, guidGenerator),
    type: "point3dregion",
    object: types.late(() => types.reference(PointCloudModel)),
    x: types.number,
    y: types.number,
    z: types.number,
    point3d: types.optional(types.boolean, true),
  })
  .actions((self) => ({
    serialize() {
      return self.parent.createSerializedResult(self, {
        x: self.x,
        y: self.y,
        z: self.z,
        point3d: true,
      });
    },
  }));

const Point3DRegionModel = types.compose("Point3DRegionModel", RegionsMixin, NormalizationMixin, AreaMixin, Model);

Registry.addTag("point3dregion", Point3DRegionModel, () => null);
Registry.addRegionType(
  Point3DRegionModel,
  "pointcloud",
  (value) => "x" in value && "y" in value && "z" in value && ("point3d" in value || !("width" in value)),
);

export { Point3DRegionModel };
