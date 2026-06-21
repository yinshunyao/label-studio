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
    type: "cuboid3dregion",
    object: types.late(() => types.reference(PointCloudModel)),
    x: types.number,
    y: types.number,
    z: types.number,
    width: types.number,
    height: types.number,
    depth: types.number,
    rotation: types.optional(types.frozen(), [0, 0, 0]),
    cuboid3d: types.optional(types.boolean, true),
  })
  .actions((self) => ({
    serialize() {
      // get serialized 是 MobX computed getter，不能在其中做 mutation。
      // 直接用局部变量读 Three.js 活节点值，fallback 到 MST model 状态，不写回 MST。
      let x = self.x, y = self.y, z = self.z;
      let width = self.width, height = self.height, depth = self.depth;
      let rotation = self.rotation || [0, 0, 0];
      try {
        const transforms = typeof window !== "undefined" ? window.__LS_POINTCLOUD_CUBOID_TRANSFORMS__ : null;
        const node = transforms?.[self.id];
        console.log("[Cuboid3DRegion.serialize] id=", self.id,
          "registry keys=", transforms ? Object.keys(transforms) : "no registry",
          "node=", node ? "found" : "NOT FOUND",
          "model w/h/d=", self.width, self.height, self.depth);
        if (node) {
          const liveW = Math.max(Math.abs(node.scale.x), 0.001);
          const liveH = Math.max(Math.abs(node.scale.y), 0.001);
          const liveD = Math.max(Math.abs(node.scale.z), 0.001);
          console.log("[Cuboid3DRegion.serialize] live node.scale=",
            node.scale.x, node.scale.y, node.scale.z,
            "→ w/h/d=", liveW, liveH, liveD);
          x = node.position.x;
          y = node.position.y;
          z = node.position.z;
          width = liveW;
          height = liveH;
          depth = liveD;
          rotation = [node.rotation.x || 0, node.rotation.y || 0, node.rotation.z || 0];
        }
      } catch (_e) {
        console.warn("[Cuboid3DRegion.serialize] registry read failed", _e);
      }
      console.log("[Cuboid3DRegion.serialize] final output w/h/d=", width, height, depth);
      return self.parent.createSerializedResult(self, {
        x, y, z, width, height, depth, rotation, cuboid3d: true,
      });
    },
    updateTransform({ x, y, z, width, height, depth, rotation }) {
      self.x = Number.isFinite(x) ? x : self.x;
      self.y = Number.isFinite(y) ? y : self.y;
      self.z = Number.isFinite(z) ? z : self.z;
      self.width = Number.isFinite(width) ? width : self.width;
      self.height = Number.isFinite(height) ? height : self.height;
      self.depth = Number.isFinite(depth) ? depth : self.depth;
      if (Array.isArray(rotation) && rotation.length === 3) {
        self.rotation = rotation;
      }
    },
  }));

const Cuboid3DRegionModel = types.compose("Cuboid3DRegionModel", RegionsMixin, NormalizationMixin, AreaMixin, Model);

Registry.addTag("cuboid3dregion", Cuboid3DRegionModel, () => null);
Registry.addRegionType(
  Cuboid3DRegionModel,
  "pointcloud",
  (value) =>
    "x" in value &&
    "y" in value &&
    "z" in value &&
    "width" in value &&
    "height" in value &&
    "depth" in value,
);

export { Cuboid3DRegionModel };
