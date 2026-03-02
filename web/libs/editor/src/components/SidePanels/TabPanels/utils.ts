import type { FC, ReactNode } from "react";
import { clamp } from "../../../utils/utilities";
import {
  DEFAULT_PANEL_HEIGHT,
  DEFAULT_PANEL_MAX_HEIGHT,
  DEFAULT_PANEL_MAX_WIDTH,
  DEFAULT_PANEL_MIN_HEIGHT,
  DEFAULT_PANEL_WIDTH,
  PANEL_HEADER_HEIGHT,
} from "../constants";
import { Comments, Info, OperationLog, Relations } from "../DetailsPanel/DetailsPanel";
import { OutlinerComponent } from "../OutlinerPanel/OutlinerPanel";
import type { PanelProps } from "../PanelBase";
import {
  emptyPanel,
  JoinOrder,
  type PanelBBox,
  type PanelsCollapsed,
  type PanelView,
  Side,
  type StoredPanelState,
} from "./types";

export const determineLeftOrRight = (event: any, droppableElement?: ReactNode) => {
  const element = droppableElement || (event.target as HTMLElement);
  const dropWidth = (element as HTMLElement).clientWidth as number;
  const x = (event.pageX as number) - (element as HTMLElement).getBoundingClientRect().left;
  const half = dropWidth / 2;

  return x > half ? Side.right : Side.left;
};

export const determineDroppableArea = (droppingElement: HTMLElement) => droppingElement?.id?.includes("droppable");

export const stateRemovedTab = (state: Record<string, PanelBBox>, movingPanel: string, movingTab: number) => {
  const newState = { ...state };

  if (!newState[movingPanel]) return newState;

  return {
    ...newState,
    [movingPanel]: {
      ...newState[movingPanel],
      panelViews: newState[movingPanel].panelViews.filter((_, tabIterator) => tabIterator !== movingTab),
    },
  };
};

export const setActive = (state: Record<string, PanelBBox>, key: string, tabIndex: number) => {
  const newState = {
    ...state,
    [key]: {
      ...state[key],
      panelViews: state[key].panelViews.map((view, index) => {
        view.active = index === tabIndex;
        return view;
      }),
    },
  };

  return newState;
};

export const setActiveDefaults = (state: Record<string, PanelBBox>) => {
  const newState: Record<string, PanelBBox> = { ...state };

  Object.values(newState).forEach((panel) => {
    const noActiveTabs = !panel.panelViews.find((view) => view.active);

    if (noActiveTabs) panel.panelViews[0].active = true;
  });

  return newState;
};

export const renameKeys = (state: Record<string, PanelBBox>) => {
  const newState = {};

  Object.keys(state).forEach((panelKey: string) => {
    const newKey = `${state[panelKey].panelViews.map((view) => view.name).join("-")}`;
    const panel = { ...state[panelKey] };

    Object.assign(newState, { [newKey]: panel });
  });

  return newState;
};

export const stateAddedTab = (
  state: Record<string, PanelBBox>,
  movingPanel: string,
  receivingPanel: string,
  movingTabData: PanelView,
  receivingTab: number,
  dropSide: Side,
) => {
  const newState = { ...state };
  const panel = newState[receivingPanel];

  if (!panel || !panel.panelViews) return newState;

  panel.panelViews = newState[receivingPanel].panelViews.map((view) => {
    view.active = false;
    return view;
  });

  let index = receivingTab + (dropSide === Side.right ? 1 : 0);

  if (movingPanel === receivingPanel && index > 0) index -= 1;
  panel.panelViews.splice(index, 0, movingTabData);
  return newState;
};

export const stateRemovePanelEmptyViews = (state: Record<string, PanelBBox> | null) => {
  const newState: Record<string, PanelBBox> = { ...state };

  Object.keys(newState).forEach((panel) => {
    if (newState[panel].panelViews.length === 0) delete newState[panel];
  });
  return newState;
};

export const panelComponents: { [key: string]: FC<PanelProps> } = {
  regions: OutlinerComponent as FC<PanelProps>,
  relations: Relations as FC<PanelProps>,
  comments: Comments as FC<PanelProps>,
  info: Info as FC<PanelProps>,
  operation_logs: OperationLog as FC<PanelProps>,
};

const panelViews = [
  {
    name: "regions",
    title: "区域",
    component: panelComponents.regions as FC<PanelProps>,
    active: true,
  },
  {
    name: "relations",
    title: "关联",
    component: panelComponents.relations as FC<PanelProps>,
    active: false,
  },
  {
    name: "info",
    title: "信息",
    component: panelComponents.info as FC<PanelProps>,
    active: true,
  },
  {
    name: "comments",
    title: "评论",
    component: panelComponents.comments as FC<PanelProps>,
    active: false,
  },
  {
    name: "operation_logs",
    title: "操作记录",
    component: panelComponents.operation_logs as FC<PanelProps>,
    active: false,
  },
];

export const enterprisePanelDefault: Record<string, PanelBBox> = {
  "info-comments-operation_logs": {
    order: 1,
    top: 0,
    left: 0,
    relativeLeft: 0,
    relativeTop: 0,
    zIndex: 10,
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
    visible: true,
    detached: false,
    alignment: Side.right,
    maxHeight: DEFAULT_PANEL_MAX_HEIGHT,
    panelViews: [panelViews[2], panelViews[3], panelViews[4]],
  },
  "regions-relations": {
    order: 2,
    top: 0,
    left: 0,
    relativeLeft: 0,
    relativeTop: 0,
    zIndex: 10,
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
    visible: true,
    detached: false,
    alignment: Side.right,
    maxHeight: DEFAULT_PANEL_MAX_HEIGHT,
    panelViews: [panelViews[0], panelViews[1]],
  },
};

export const openSourcePanelDefault: Record<string, PanelBBox> = {
  "info-operation_logs": {
    order: 1,
    top: 0,
    left: 0,
    relativeLeft: 0,
    relativeTop: 0,
    zIndex: 10,
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
    visible: true,
    detached: false,
    alignment: Side.right,
    maxHeight: DEFAULT_PANEL_MAX_HEIGHT,
    panelViews: [panelViews[2], panelViews[4]],
  },
  "regions-relations": {
    order: 2,
    top: 0,
    left: 0,
    relativeLeft: 0,
    relativeTop: 0,
    zIndex: 10,
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
    visible: true,
    detached: false,
    alignment: Side.right,
    maxHeight: DEFAULT_PANEL_MAX_HEIGHT,
    panelViews: [panelViews[0], panelViews[1]],
  },
};

export const partialEmptyBaseProps = {
  ...emptyPanel,
  name: "breakpointCollapsed",
  positioning: false,
  height: DEFAULT_PANEL_HEIGHT,
  maxHeight: DEFAULT_PANEL_HEIGHT,
  detached: false,
  maxWidth: DEFAULT_PANEL_MAX_WIDTH,
  zIndex: 10,
  expanded: true,
  locked: true,
  alignment: Side.left,
  lockPanelContents: false,
  attachedKeys: [],
  sidePanelCollapsed: { [Side.left]: false, [Side.right]: false },
  setSidePanelCollapsed: () => {},
  dragTop: false,
  dragBottom: false,
  panelViews: [panelViews[0], panelViews[1], panelViews[2], panelViews[3], panelViews[4]],
};

export const resizers = ["top-left", "top-right", "bottom-left", "bottom-right", "top", "bottom", "right", "left"];

export const checkCollapsedPanelsHaveData = (collapsedSide: PanelsCollapsed, panelData: Record<string, PanelBBox>) => {
  const collapsedCopy = { ...collapsedSide };
  const collapsedPanels = (Object.keys(collapsedCopy) as Side[]).filter((side) => collapsedCopy[side]);

  collapsedPanels.forEach((side) => {
    const hasData = Object.keys(panelData).some((panel) => {
      return panelData[panel].alignment === side && !panelData[panel].detached;
    });

    if (!hasData) collapsedCopy[side] = false;
  });

  return collapsedCopy;
};

export const restorePanel = (showComments: boolean): StoredPanelState => {
  const previousState = window.localStorage.getItem("panelState");
  const parsed: StoredPanelState | null = previousState && JSON.parse(previousState);
  const panelData = parsed && parsed.panelData;
  const defaultCollapsedSide = { [Side.left]: false, [Side.right]: false };
  const collapsedSide = parsed?.collapsedSide ?? defaultCollapsedSide;
  const allTabs = panelData && Object.values(panelData).flatMap((panel) => panel.panelViews);

  const expectedTabNames = new Set(panelViews.filter((v) => showComments || v.name !== "comments").map((v) => v.name));
  const storedTabNames = allTabs ? new Set(allTabs.map((t: any) => t.name)) : new Set();
  const tabNamesMatch =
    storedTabNames.size === expectedTabNames.size && [...expectedTabNames].every((name) => storedTabNames.has(name));

  if (!allTabs || !tabNamesMatch) {
    const defaultPanel = showComments ? enterprisePanelDefault : openSourcePanelDefault;

    return { panelData: defaultPanel, collapsedSide: defaultCollapsedSide };
  }

  const noEmptyPanels = stateRemovePanelEmptyViews(panelData);
  const withActiveDefaults = setActiveDefaults(noEmptyPanels);
  const safeCollapsedSide = checkCollapsedPanelsHaveData(collapsedSide, withActiveDefaults);

  return { panelData: restoreComponentsToState(withActiveDefaults), collapsedSide: safeCollapsedSide };
};

export const restoreComponentsToState = (panelData: Record<string, PanelBBox>) => {
  const updatedPanels: Record<string, PanelBBox> = { ...panelData };

  const titleMap: Record<string, string> = {
    regions: "区域",
    relations: "关联",
    info: "信息",
    comments: "评论",
    operation_logs: "操作记录",
  };

  Object.keys(updatedPanels).forEach((panelName) => {
    const panel = updatedPanels[panelName];

    panel.panelViews.forEach((view: { name: string; title?: string; component: FC<PanelProps> }) => {
      view.component = panelComponents[view.name];
      // Update title to Chinese if it exists in the mapping
      if (titleMap[view.name]) {
        view.title = titleMap[view.name];
      }
    });
  });

  return updatedPanels;
};

export const savePanels = (
  panelData: Record<string, PanelBBox>,
  collapsedSide: { [Side.left]: boolean; [Side.right]: boolean },
) => {
  window.localStorage.setItem("panelState", JSON.stringify({ panelData, collapsedSide }));
};

export const getLeftKeys = (state: Record<string, PanelBBox>) =>
  Object.keys(state).filter((key) => !state[key].detached && state[key].alignment === Side.left);
export const getRightKeys = (state: Record<string, PanelBBox>) =>
  Object.keys(state).filter((key) => !state[key].detached && state[key].alignment === Side.right);

export const getAttachedPerSide = (state: Record<string, PanelBBox>, side: string) => {
  if (side === Side.left) return getLeftKeys(state).sort((a, b) => state[a].order - state[b].order);
  if (side === Side.right) return getRightKeys(state).sort((a, b) => state[a].order - state[b].order);
};

export const getSnappedHeights = (state: Record<string, PanelBBox>, totalHeight: number) => {
  const newState = { ...state };
  const leftKeys = getLeftKeys(newState);
  const rightKeys = getRightKeys(newState);

  [leftKeys, rightKeys].forEach((list) => {
    const totalCollapsed = list.filter((panelKey) => !state[panelKey].visible).length;
    const visible = list.filter((panelKey) => state[panelKey].visible);
    const collapsedAdjustments = PANEL_HEADER_HEIGHT * totalCollapsed;
    const visibleGroupHeight = visible.reduce((acc, key) => acc + newState[key].height, 0);
    const visibleGroupDifference = totalHeight - collapsedAdjustments - visibleGroupHeight;
    const negativeNumber = visibleGroupDifference < 0;
    const adjustment = Math.abs(visibleGroupDifference) / (visible.length || 1);
    let top = 0;

    visible.forEach((panelKey) => {
      const newHeight = negativeNumber
        ? newState[panelKey].height - adjustment
        : newState[panelKey].height + adjustment;

      if (newState[panelKey].visible) {
        newState[panelKey].height = newHeight;
        newState[panelKey].top = top;
        top += newHeight;
      } else top += PANEL_HEADER_HEIGHT;
    });
  });

  return newState;
};

export const redistributeHeights = (state: Record<string, PanelBBox>, totalHeight: number, alignment: Side) => {
  const newState = { ...state };
  const sideKeys = getAttachedPerSide(newState, alignment);

  if (!sideKeys?.length) return state;
  const visible = sideKeys.filter((panelKey) => newState[panelKey].visible);
  const totalCollapsed = sideKeys.filter((panelKey) => !newState[panelKey].visible).length;
  const collapsedAdjustments = PANEL_HEADER_HEIGHT * totalCollapsed;
  const distributedHeight = (totalHeight - collapsedAdjustments) / visible.length || 1;

  visible.forEach((panelKey) => {
    let top = 0;

    if (newState[panelKey].visible) {
      newState[panelKey].height = distributedHeight;
      newState[panelKey].top = top;
      top += distributedHeight;
    } else top += PANEL_HEADER_HEIGHT;
  });

  return newState;
};

const setOrder = (
  state: Record<string, PanelBBox>,
  panelAddKey: string,
  columnsToOrder: string[],
  order: JoinOrder,
) => {
  const newState = { ...state };

  newState[panelAddKey].order = order === JoinOrder.top ? 0 : columnsToOrder.length;
  let orderCounter = order === JoinOrder.bottom ? 0 : 1;

  columnsToOrder.forEach((panelKey) => {
    if (panelAddKey === panelKey) return;
    newState[panelKey].order = orderCounter;
    orderCounter += 1;
  });

  return newState;
};

export const joinPanelColumns = (
  state: Record<string, PanelBBox>,
  panelAddKey: string,
  alignment: Side,
  width: number,
  totalHeight: number,
  order: JoinOrder = JoinOrder.bottom,
): Record<string, PanelBBox> => {
  const newState = { ...state };
  const columns = getAttachedPerSide(newState, alignment);

  const newWidth = !columns
    ? width || DEFAULT_PANEL_WIDTH
    : columns.reduce((acc, key) => {
        if (acc < state[key].width) return state[key].width;
        return acc;
      }, 0) || width;

  const addedPanel = {
    ...newState,
    [panelAddKey]: {
      ...newState[panelAddKey],
      width: newWidth,
      alignment,
      detached: false,
    },
  };
  const newColumns = getAttachedPerSide(addedPanel, alignment) as string[];
  const orderedState = setOrder(addedPanel, panelAddKey, newColumns, order);
  const adjustZIndex = findZIndices(orderedState, panelAddKey);

  return redistributeHeights(adjustZIndex, totalHeight, alignment);
};

export const splitPanelColumns = (state: Record<string, PanelBBox>, removingKey: string, totalHeight: number) => {
  const newState = { ...state };
  const alignment = newState[removingKey].alignment as Side;
  const movingTabAttributes = {
    width: DEFAULT_PANEL_WIDTH,
    detached: true,
    height: DEFAULT_PANEL_HEIGHT,
  };
  const removedState = { ...newState, [removingKey]: { ...newState[removingKey], ...movingTabAttributes } };
  const column = getAttachedPerSide(newState, alignment);

  column?.forEach((key, index) => {
    newState[key].order = index;
  });
  return redistributeHeights(removedState, totalHeight, alignment);
};

export const resizePanelColumns = (
  state: Record<string, PanelBBox>,
  key: string,
  height: number,
  top: number,
  availableHeight: number,
) => {
  const newState = { ...state };
  const panelsOnSameAlignment = getAttachedPerSide(newState, newState[key]?.alignment as Side);
  const maxHeight = availableHeight;

  if (!panelsOnSameAlignment) return state;
  const difference = height - newState[key].height;
  const visiblePanels = panelsOnSameAlignment.filter((panelKey) => newState[panelKey].visible);
  const panelAboveKeyIndex = visiblePanels?.findIndex((visibleKey) => visibleKey === key) - 1;

  if (!visiblePanels?.length) return state;

  // Ensure the resized panel height is within reasonable bounds
  const clampedHeight = clamp(height, DEFAULT_PANEL_MIN_HEIGHT, maxHeight);
  // Apply the new height to the target panel
  newState[key].height = clampedHeight;

  // Distribute the remaining height difference across other visible panels
  const otherPanels = visiblePanels.filter((panelKey) => panelKey !== key);

  if (otherPanels.length > 0) {
    const totalOtherHeight = otherPanels.reduce((acc, panelKey) => acc + newState[panelKey].height, 0);
    const remainingHeight = Math.max(
      0,
      Math.min(maxHeight, totalHeightFromState(newState, panelsOnSameAlignment) - clampedHeight),
    );

    if (totalOtherHeight <= 0) {
      const each = remainingHeight / otherPanels.length;
      otherPanels.forEach((panelKey) => {
        newState[panelKey].height = clamp(each, DEFAULT_PANEL_MIN_HEIGHT, maxHeight);
      });
    } else {
      const scale = remainingHeight / totalOtherHeight;
      otherPanels.forEach((panelKey) => {
        newState[panelKey].height = clamp(newState[panelKey].height * scale, DEFAULT_PANEL_MIN_HEIGHT, maxHeight);
      });
    }
  }

  // Recalculate top positions for panels on this alignment in order
  let runningTop = 0;
  panelsOnSameAlignment.forEach((panelKey) => {
    if (newState[panelKey].visible) {
      newState[panelKey].top = runningTop;
      runningTop += newState[panelKey].height;
    } else {
      newState[panelKey].top = runningTop;
      runningTop += PANEL_HEADER_HEIGHT;
    }
  });

  return newState;
};

// helper to compute total height from state for a given list of keys
const totalHeightFromState = (stateObj: Record<string, PanelBBox>, keys: string[]) =>
  keys.reduce((acc, k) => acc + (stateObj[k]?.visible ? stateObj[k].height : PANEL_HEADER_HEIGHT), 0);

export const findZIndices = (state: Record<string, PanelBBox>, focusedKey: string): Record<string, PanelBBox> => {
  const newState = { ...state };
  const attachedPanels: string[] = [];
  const detachedPanels: string[] = [];

  // Separate panels into attached and detached
  Object.keys(newState).forEach((key) => {
    if (newState[key].detached) {
      detachedPanels.push(key);
    } else {
      attachedPanels.push(key);
    }
  });

  // Set z-index for attached panels (lower values)
  attachedPanels.forEach((key) => {
    newState[key] = { ...newState[key], zIndex: 10 };
  });

  // Sort detached panels (excluding focused) by current z-index, then assign z-indices starting from 13
  const detachedWithoutFocused = detachedPanels.filter((key) => key !== focusedKey);
  detachedWithoutFocused.sort((a, b) => newState[a].zIndex - newState[b].zIndex);

  // Assign z-indices to detached panels (excluding focused) starting from 13
  detachedWithoutFocused.forEach((key, index) => {
    newState[key] = { ...newState[key], zIndex: 13 + index };
  });

  // Set the focused panel to the highest z-index (13 + number of non-focused detached panels)
  if (newState[focusedKey] && newState[focusedKey].detached) {
    newState[focusedKey] = { ...newState[focusedKey], zIndex: 13 + detachedWithoutFocused.length };
  }

  return newState;
};

export const findPanelViewByName = (
  state: Record<string, PanelBBox>,
  name: string,
): { panelName: string; tab: PanelView; panelViewIndex: number } | undefined => {
  for (const [panelName, panel] of Object.entries(state)) {
    const panelViewIndex = panel.panelViews.findIndex((view) => view.name === name);

    if (panelViewIndex !== -1) {
      return {
        panelName,
        tab: panel.panelViews[panelViewIndex],
        panelViewIndex,
      };
    }
  }

  return undefined;
};

export const newPanelInState = (
  state: Record<string, PanelBBox>,
  name: string,
  movingPanel: string,
  movingTab: number,
  left: number,
  top: number,
  viewportSize: { current: ViewportSize },
): Record<string, PanelBBox> => {
  const newState = { ...state };
  const sourcePanel = newState[movingPanel];

  if (!sourcePanel || !sourcePanel.panelViews[movingTab]) {
    return newState;
  }

  const movingTabComponent = { ...sourcePanel.panelViews[movingTab] };
  movingTabComponent.active = true;

  // Create new panel with the moving tab
  const newPanel: PanelBBox = {
    ...emptyPanel,
    top,
    left,
    relativeTop: (top / viewportSize.current.height) * 100,
    relativeLeft: (left / viewportSize.current.width) * 100,
    zIndex: Object.keys(newState).length + 12,
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
    visible: true,
    detached: true,
    alignment: Side.left,
    maxHeight: DEFAULT_PANEL_MAX_HEIGHT,
    panelViews: [movingTabComponent],
    order: 0,
  };

  // Remove the tab from the source panel
  const updatedSourcePanel = {
    ...sourcePanel,
    panelViews: sourcePanel.panelViews.filter((_, index) => index !== movingTab),
  };

  // If source panel has no views left, remove it; otherwise update it
  if (updatedSourcePanel.panelViews.length === 0) {
    delete newState[movingPanel];
  } else {
    newState[movingPanel] = updatedSourcePanel;
  }

  // Add the new panel
  newState[name] = newPanel;

  return newState;
};
