import { Fragment } from "react";
import { observer } from "mobx-react";
import { types } from "mobx-state-tree";

import BaseTool from "./Base";
import ToolMixin from "../mixins/Tool";
import { Tool } from "../components/Toolbar/Tool";
import { FlyoutMenu } from "../components/Toolbar/FlyoutMenu";

const ViewportIcon = ({ children }) => (
  <svg className="tool-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const PanGlyph = () => (
  <ViewportIcon>
    <path d="M8.2 12.1V6.8a1.2 1.2 0 0 1 2.4 0v4.1" />
    <path d="M10.6 11V5.7a1.2 1.2 0 0 1 2.4 0v5" />
    <path d="M13 10.9V7a1.2 1.2 0 0 1 2.4 0v5.4" />
    <path d="M15.4 12.5V9.6a1.2 1.2 0 0 1 2.4 0v4.8c0 3.4-2.2 5.6-5.4 5.6h-.8c-2.1 0-3.4-.8-4.6-2.5l-2.1-3a1.3 1.3 0 0 1 2.1-1.5l1.2 1.5" />
  </ViewportIcon>
);

const ZoomInGlyph = () => (
  <ViewportIcon>
    <circle cx="10.5" cy="10.5" r="5.6" />
    <path d="M10.5 7.8v5.4M7.8 10.5h5.4M14.7 14.7l4.5 4.5" />
  </ViewportIcon>
);

const ZoomOutGlyph = () => (
  <ViewportIcon>
    <circle cx="10.5" cy="10.5" r="5.6" />
    <path d="M7.8 10.5h5.4M14.7 14.7l4.5 4.5" />
  </ViewportIcon>
);

const FitGlyph = () => (
  <ViewportIcon>
    <path d="M5.5 9V5.5H9M15 5.5h3.5V9M18.5 15v3.5H15M9 18.5H5.5V15" />
    <path d="M9.2 12h5.6M12 9.2v5.6" />
  </ViewportIcon>
);

const ToolView = observer(({ item }) => {
  return (
    <Fragment>
      <Tool
        active={item.selected}
        icon={<PanGlyph />}
        ariaLabel="pan"
        label="平移图像"
        shortcut="tool:pan-image"
        onClick={() => {
          const sel = item.selected;

          item.manager.selectTool(item, !sel);
        }}
      />
      <Tool
        icon={<ZoomInGlyph />}
        ariaLabel="zoom-in"
        label="放大"
        shortcut="tool:zoom-in"
        onClick={() => {
          item.handleZoom(1);
        }}
      />
      <FlyoutMenu
        icon={<FitGlyph />}
        items={[
          {
            label: "适应窗口",
            shortcut: "tool:zoom-to-fit",
            onClick: () => {
              item.sizeToFit();
            },
          },
          {
            label: "实际大小",
            shortcut: "tool:zoom-to-actual",
            onClick: () => {
              item.sizeToOriginal();
            },
          },
        ]}
      />
      <Tool
        icon={<ZoomOutGlyph />}
        ariaLabel="zoom-out"
        label="缩小"
        shortcut="tool:zoom-out"
        onClick={() => {
          item.handleZoom(-1);
        }}
      />
    </Fragment>
  );
});

const _Tool = types
  .model("ZoomPanTool", {
    // image: types.late(() => types.safeReference(Registry.getModelByTag("image")))
    group: "control",
  })
  .volatile(() => ({
    canInteractWithRegions: false,
  }))
  .views((self) => ({
    get viewClass() {
      return () => <ToolView item={self} />;
    },

    get stageContainer() {
      return self.obj.stageRef.container();
    },
  }))
  .actions((self) => ({
    /**
     * Indicates that zoom tool can't interact with regions at all
     */
    shouldSkipInteractions() {
      return true;
    },

    mouseupEv() {
      self.mode = "viewing";
      self.stageContainer.style.cursor = "grab";
    },

    updateCursor() {
      if (!self.selected || !self.obj?.stageRef) return;

      self.stageContainer.style.cursor = "grab";
    },

    afterUpdateSelected() {
      self.updateCursor();
    },

    handleDrag(ev) {
      const item = self.obj;
      const posx = item.zoomingPositionX + ev.movementX;
      const posy = item.zoomingPositionY + ev.movementY;

      item.setZoomPosition(posx, posy);
    },

    mousemoveEv(ev) {
      const zoomScale = self.obj.zoomScale;

      if (zoomScale <= 1) return;
      if (self.mode === "moving") {
        self.handleDrag(ev);
        self.stageContainer.style.cursor = "grabbing";
      }
    },

    mousedownEv(ev) {
      // don't pan on right click
      if (ev.button === 2) return;

      self.mode = "moving";
      self.stageContainer.style.cursor = "grabbing";
    },

    handleZoom(val) {
      const item = self.obj;

      item.handleZoom(val);
    },

    sizeToFit() {
      const item = self.obj;

      item.sizeToFit();
    },

    sizeToAuto() {
      const item = self.obj;

      item.sizeToAuto();
    },

    sizeToOriginal() {
      const item = self.obj;

      item.sizeToOriginal();
    },
  }));

const Zoom = types.compose(_Tool.name, ToolMixin, BaseTool, _Tool);

export { Zoom };
