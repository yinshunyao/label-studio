import React, { useEffect, useRef, useState, useCallback } from "react";
import { inject, observer } from "mobx-react";
import { reaction } from "mobx";
import { types } from "mobx-state-tree";

import Registry from "../../../core/Registry";
import { AnnotationMixin } from "../../../mixins/AnnotationMixin";
import ProcessAttrsMixin from "../../../mixins/ProcessAttrs";
import { parseValue } from "../../../utils/data";
import Base from "../Base";

const XYZ_LIKE_SUFFIXES = ["xyz", "pts"];
const PLY_SUFFIX = "ply";
const MAX_RENDER_POINTS = 200000;
let potreeModulePromise = null;

const loadPotreeModule = async () => {
  if (!potreeModulePromise) {
    potreeModulePromise = import("@cognite/potree-core").catch(() => null);
  }
  return potreeModulePromise;
};

const isPlaceholderValue = (value) => {
  const normalized = String(value || "").trim();
  return !normalized || normalized === "待输入";
};

const resolvePointCloudSourceUrl = (sourceValue) => {
  const raw = String(sourceValue || "").trim();
  if (isPlaceholderValue(raw)) return "";

  if (/^https?:\/\//i.test(raw) || raw.startsWith("/")) {
    return raw;
  }

  const hostname = window.APP_SETTINGS?.hostname || window.location.origin;
  if (raw.startsWith("local-storage://")) {
    const relativePath = raw.replace("local-storage://", "");
    return `${hostname}/api/data-sources/local-storage/preview?path=${encodeURIComponent(relativePath)}`;
  }

  return `${hostname}/api/data-sources/local-storage/preview?path=${encodeURIComponent(raw.replace(/^\/+/, ""))}`;
};

const inferSuffixFromSourceUrl = (sourceUrl) => {
  const raw = String(sourceUrl || "").trim();
  if (!raw) return "";

  // 1) direct url/path suffix (e.g. xxx.xyz or xxx.xyz?token=...)
  const direct = raw.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
  if (direct?.[1]) return direct[1].toLowerCase();

  // 2) preview url usually carries encoded local path in `path` query param
  try {
    const parsed = new URL(raw, window.location.origin);
    const encodedPath = parsed.searchParams.get("path") || "";
    if (encodedPath) {
      const decodedPath = decodeURIComponent(encodedPath);
      const fromPath = decodedPath.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
      if (fromPath?.[1]) return fromPath[1].toLowerCase();
    }
  } catch (_err) {
    // ignore URL parse failure and continue fallback
  }

  // 3) fallback: decode whole string and try again
  try {
    const decoded = decodeURIComponent(raw);
    const fallback = decoded.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
    if (fallback?.[1]) return fallback[1].toLowerCase();
  } catch (_err) {
    // ignore
  }

  return "";
};

const hexToRgb01 = (hexColor) => {
  const hex = Number(hexColor) & 0xffffff;
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255,
  };
};

const rgb01ToHex = (r, g, b) => {
  const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return (toByte(r) << 16) + (toByte(g) << 8) + toByte(b);
};

const mixHexColor = (fromHex, toHex, ratio) => {
  const t = Math.max(0, Math.min(1, Number(ratio) || 0));
  const from = hexToRgb01(fromHex);
  const to = hexToRgb01(toHex);
  return rgb01ToHex(
    from.r + (to.r - from.r) * t,
    from.g + (to.g - from.g) * t,
    from.b + (to.b - from.b) * t,
  );
};

const calcLuminance = (hexColor) => {
  const { r, g, b } = hexToRgb01(hexColor);
  return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
};

const detectDominantPointColor = (geometry, fallbackHex = 0x60a5fa) => {
  const colorAttr = geometry?.getAttribute?.("color");
  if (!colorAttr?.count) return fallbackHex;

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sampled = 0;
  const step = Math.max(Math.floor(colorAttr.count / 5000), 1);

  for (let i = 0; i < colorAttr.count; i += step) {
    let r = Number(colorAttr.getX(i));
    let g = Number(colorAttr.getY(i));
    let b = Number(colorAttr.getZ(i));
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) continue;
    if (r > 1 || g > 1 || b > 1) {
      r /= 255;
      g /= 255;
      b /= 255;
    }
    sumR += Math.max(0, Math.min(1, r));
    sumG += Math.max(0, Math.min(1, g));
    sumB += Math.max(0, Math.min(1, b));
    sampled += 1;
  }

  if (!sampled) return fallbackHex;
  return rgb01ToHex(sumR / sampled, sumG / sampled, sumB / sampled);
};

const buildSceneTheme = (mainHex) => {
  const luminance = calcLuminance(mainHex);
  const isLightTone = luminance >= 0.58;

  return {
    mainHex,
    isLightTone,
    backgroundHex: isLightTone ? mixHexColor(mainHex, 0xffffff, 0.82) : mixHexColor(mainHex, 0x000000, 0.78),
    axisHex: isLightTone
      ? { x: 0xb91c1c, y: 0x166534, z: 0x1d4ed8 }
      : { x: 0xf87171, y: 0x4ade80, z: 0x60a5fa },
    selectedRegionHex: isLightTone ? 0x0f172a : 0xffffff,
  };
};

const applyAxesThemeColors = (axesHelper, theme) => {
  const colorAttr = axesHelper?.geometry?.getAttribute?.("color");
  if (!colorAttr?.count) return;

  const xRgb = hexToRgb01(theme?.axisHex?.x ?? 0xff0000);
  const yRgb = hexToRgb01(theme?.axisHex?.y ?? 0x00ff00);
  const zRgb = hexToRgb01(theme?.axisHex?.z ?? 0x0000ff);
  const palette = [xRgb, yRgb, zRgb];

  for (let i = 0; i < colorAttr.count; i++) {
    const axis = Math.floor(i / 2) % 3;
    const rgb = palette[axis];
    colorAttr.setXYZ(i, rgb.r, rgb.g, rgb.b);
  }
  colorAttr.needsUpdate = true;
};

const loadThreeModules = async (needPLY) => {
  const [THREE, orbitControlsModule, transformControlsModule, plyLoaderModule] = await Promise.all([
    import("three"),
    import("three/examples/jsm/controls/OrbitControls.js"),
    import("three/examples/jsm/controls/TransformControls.js"),
    needPLY ? import("three/examples/jsm/loaders/PLYLoader.js") : Promise.resolve(null),
  ]);

  THREE.OrbitControls = orbitControlsModule?.OrbitControls;
  THREE.TransformControls = transformControlsModule?.TransformControls;
  if (needPLY) {
    THREE.PLYLoader = plyLoaderModule?.PLYLoader;
  }

  return THREE;
};

const parseXYZText = (text) => {
  const lines = String(text || "").split(/\r?\n/);
  const points = [];
  let parsed = 0;

  for (const line of lines) {
    const row = line.trim();
    if (!row) continue;
    const parts = row.replace(/,/g, " ").split(/\s+/);
    if (parts.length < 3) continue;

    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const z = Number(parts[2]);

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    points.push(x, y, z);
    parsed += 1;
    if (parsed >= MAX_RENDER_POINTS) break;
  }

  return {
    positions: new Float32Array(points),
    parsedPoints: parsed,
    truncated: parsed >= MAX_RENDER_POINTS,
  };
};

const tryParseXYZGeometry = async (response, THREE) => {
  const rawText = await response.text();
  const parsed = parseXYZText(rawText);

  if (!parsed.parsedPoints) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(parsed.positions, 3));

  return {
    geometry,
    parsedPoints: parsed.parsedPoints,
    truncated: parsed.truncated,
    detectedFormat: "xyz/pts",
  };
};

const tryParsePLYGeometry = async (response, THREE) => {
  if (!THREE?.PLYLoader) return null;
  const buffer = await response.arrayBuffer();
  const loader = new THREE.PLYLoader();
  const geometry = loader.parse(buffer);
  const parsedPoints = geometry?.getAttribute?.("position")?.count || 0;

  if (!parsedPoints) return null;
  return {
    geometry,
    parsedPoints,
    truncated: false,
    detectedFormat: "ply",
  };
};

const mountPointsScene = ({ THREE, geometry, container }) => {
  const scene = new THREE.Scene();

  const width = Math.max(container.clientWidth || 0, 320);
  const height = Math.max(container.clientHeight || 0, 320);
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.01, 100000);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bbox = geometry.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const hasVertexColor = !!geometry.getAttribute?.("color");
  const dominantPointHex = detectDominantPointColor(geometry, 0x60a5fa);
  const sceneTheme = buildSceneTheme(dominantPointHex);
  scene.background = new THREE.Color(sceneTheme.backgroundHex);
  const sceneDiagonal = Math.max(size.length(), 0);
  const material = new THREE.PointsMaterial({
    size: Math.max(sceneDiagonal / 450, 0.03),
    color: hasVertexColor ? 0xffffff : dominantPointHex,
    vertexColors: hasVertexColor,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);
  const axesHelper = new THREE.AxesHelper(Math.max(size.length() * 0.25, 1));
  applyAxesThemeColors(axesHelper, sceneTheme);
  scene.add(axesHelper);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.copy(center);

  // 自适应仰角和距离：根据点云形状（扁平 vs 立体）决定最佳观察角度
  // Three.js Y轴朝上，XZ为水平面；点云 Z 轴朝上时数据加载后可能保留原始轴向
  const xyRadius = Math.sqrt(size.x * size.x + size.z * size.z) / 2; // 水平面半径
  const yExtent = size.y; // 垂直高度
  const flatness = yExtent / Math.max(xyRadius * 2, 0.001); // 高宽比

  // flatness 越小越扁平 -> 仰角越大（俯视）；越接近 1 -> 仰角较小（斜看）
  let elevDeg, fitR;
  if (flatness < 0.15) {
    // 非常扁平（室外LiDAR、地面扫描）：高仰角俯视
    elevDeg = 58;
    fitR = xyRadius;
  } else if (flatness < 0.6) {
    // 中等（建筑、设备）：中等仰角
    elevDeg = 42;
    fitR = Math.max(xyRadius, yExtent / 2);
  } else {
    // 近似方体（小物体精扫）：较低仰角斜看
    elevDeg = 28;
    fitR = size.length() / 2;
  }

  const elevRad = (elevDeg * Math.PI) / 180;
  const fovRadians = (camera.fov * Math.PI) / 180;
  const fitDistance = Math.max(fitR, 0.25) / Math.tan(fovRadians / 2);
  const distance = Math.max(fitDistance * 1.12, 1.5);

  // 45° 方位角：从左前方斜上方看，便于辨认 XYZ 三轴
  const azimRad = Math.PI / 4;
  const camDir = new THREE.Vector3(
    Math.cos(azimRad) * Math.cos(elevRad),
    Math.sin(elevRad),
    Math.sin(azimRad) * Math.cos(elevRad),
  ).normalize();
  camera.position.copy(center.clone().add(camDir.multiplyScalar(distance)));
  camera.lookAt(center);
  controls.minDistance = Math.max(fitR * 0.08, 0.15);
  controls.maxDistance = Math.max(fitR * 25, 30);
  controls.update();

  const onResize = () => {
    const nextWidth = Math.max(container.clientWidth || 0, 320);
    const nextHeight = Math.max(container.clientHeight || 0, 320);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(nextWidth, nextHeight);
  };

  return {
    scene,
    camera,
    points,
    center: [center.x, center.y, center.z],
    sceneSize: size.length(),
    renderer,
    controls,
    geometry,
    material,
    sceneTheme,
    onResize,
  };
};

const Model = types
  .model({
    type: "pointcloud",
    value: types.maybeNull(types.string),
    _value: types.maybeNull(types.string),
  })
  .actions((self) => ({
    updateValue(store) {
      const dataObj = store?.task?.dataObj ?? {};
      let resolved = parseValue(self.value, dataObj);

      if (isPlaceholderValue(resolved) && typeof dataObj?.data_file === "string" && dataObj.data_file.trim()) {
        resolved = dataObj.data_file;
      }
      self._value = typeof resolved === "string" ? resolved.trim() : "";
    },
    createSerializedResult(_region, value) {
      return { value };
    },
    beforeSend() {
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("ls-pointcloud:before-send", { detail: { name: self.name } }));
        }
      } catch (_e) {
        // ignore event dispatch issues
      }
    },
    states() {
      return self.annotation.toNames.get(self.name);
    },
    activeStates() {
      const states = self.states() || [];

      return states.filter((s) => s.isSelected && String(s.type || "").includes("labels"));
    },
  }));

const PointCloudModel = types.compose("PointCloudModel", Base, ProcessAttrsMixin, AnnotationMixin, Model);

const parseColorToHex = (colorStr) => {
  if (!colorStr) return 0x60a5fa;
  const s = String(colorStr).trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return parseInt(s.slice(1), 16);
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    const r = s[1], g = s[2], b = s[3];
    return parseInt(r + r + g + g + b + b, 16);
  }
  return 0x60a5fa;
};

const normalizeTagName = (name) => String(name || "").replace(/#.*/, "").trim();
const getLiveCuboidTransformRegistry = () => {
  if (typeof window === "undefined") return null;
  window.__LS_POINTCLOUD_CUBOID_TRANSFORMS__ = window.__LS_POINTCLOUD_CUBOID_TRANSFORMS__ || {};
  return window.__LS_POINTCLOUD_CUBOID_TRANSFORMS__;
};

const HtxPointCloudView = observer(({ item }) => {
  const containerRef = useRef(null);
  const cleanupRef = useRef(() => {});
  const [status, setStatus] = useState({
    loading: false,
    error: "",
    parsedPoints: 0,
    truncated: false,
  });
  const [pickedPoint, setPickedPoint] = useState(null);
  const [explicitCuboidLabel, setExplicitCuboidLabel] = useState("");
  const runtimeRef = useRef({
    camera: null,
    points: null,
    rendererDom: null,
    sceneCenter: [0, 0, 0],
    sceneSize: 1,
    scene: null,
    THREE: null,
    renderer: null,
    transformControls: null,
    sceneTheme: null,
  });
  const regionVisualsRef = useRef(new Map());
  const transformModeRef = useRef("translate");
  const selectedLabelsCacheRef = useRef({
    cuboidlabels: [],
    pointlabels: [],
  });
  const activeControlNameRef = useRef({
    cuboidlabels: "",
    pointlabels: "",
  });
  const dragStateRef = useRef({
    startPoint: null,
    startClient: null,
    moved: false,
  });
  const transformDirtyRef = useRef(false);

  const sourceValue = String(item?._value || "").trim();
  const sourceUrl = resolvePointCloudSourceUrl(sourceValue);
  const suffix = inferSuffixFromSourceUrl(sourceUrl);
  const isXYZLike = XYZ_LIKE_SUFFIXES.includes(suffix);
  const isPLY = suffix === PLY_SUFFIX;
  const annotationReadOnly = typeof item?.annotation?.isReadOnly === "function" ? item.annotation.isReadOnly() : false;
  const canAnnotate = !annotationReadOnly;
  const hasSelectedCuboid = !!(item?.annotation?.regions || []).find(
    (r) => r.type === "cuboid3dregion" && (r.selected || r.highlighted),
  );
  const canAnnotateRef = useRef(canAnnotate);
  const hasSelectedCuboidRef = useRef(hasSelectedCuboid);

  useEffect(() => {
    canAnnotateRef.current = canAnnotate;
    hasSelectedCuboidRef.current = hasSelectedCuboid;
  }, [canAnnotate, hasSelectedCuboid]);

  const applyTransformMode = useCallback((mode) => {
    if (!["translate", "scale", "rotate"].includes(mode)) return;
    transformModeRef.current = mode;
    runtimeRef.current.transformControls?.setMode(mode);
  }, []);

  useEffect(() => {
    const onSetTransformMode = (event) => {
      const detail = event?.detail || {};
      if (detail?.toName && detail.toName !== item?.name) return;
      applyTransformMode(detail?.mode);
    };

    window.addEventListener("ls-pointcloud:set-transform-mode", onSetTransformMode);
    return () => window.removeEventListener("ls-pointcloud:set-transform-mode", onSetTransformMode);
  }, [item?.name, applyTransformMode]);

  const getControlsByType = useCallback((targetType) => {
    const states = item?.states?.() || [];
    const currentObjectName = normalizeTagName(item?.name);
    const normalized = String(targetType || "").toLowerCase();
    const sameObjectControls = states.filter((state) => {
      const toName = normalizeTagName(state?.toname);
      if (!toName || !currentObjectName) return true;
      return toName === currentObjectName;
    });

    if (normalized === "cuboidlabels") {
      return sameObjectControls.filter((s) => ["cuboidlabels", "labels"].includes(String(s?.type || "").toLowerCase()));
    }
    if (normalized === "pointlabels") {
      return sameObjectControls.filter((s) => ["pointlabels", "labels"].includes(String(s?.type || "").toLowerCase()));
    }
    return sameObjectControls.filter((s) => String(s?.type || "").toLowerCase() === normalized);
  }, [item]);

  const normalizeSemanticType = useCallback((targetType, control) => {
    const target = String(targetType || "").toLowerCase();
    if (target === "cuboidlabels" || target === "pointlabels") return target;

    const controlType = String(control?.type || "").toLowerCase();
    if (controlType === "cuboidlabels" || controlType === "pointlabels") return controlType;
    if (controlType === "labels") {
      // 通用 Labels 绑定点云对象时，默认按 3D 框标签语义处理
      return "cuboidlabels";
    }
    return target || controlType || "";
  }, []);

  const getControlSelectedValues = useCallback((control, semanticType = "", options = {}) => {
    if (!control) return [];
    const cacheType = normalizeSemanticType(semanticType, control);
    const controlType = String(control.type || "").toLowerCase();
    const preferCache = !!options.preferCache;
    if (preferCache) {
      const cachedFirst = selectedLabelsCacheRef.current[cacheType] || selectedLabelsCacheRef.current[controlType];
      if (Array.isArray(cachedFirst) && cachedFirst.length) return cachedFirst;
    }
    const selectedValues = typeof control.selectedValues === "function" ? control.selectedValues() : [];
    if (Array.isArray(selectedValues) && selectedValues.length) {
      if (cacheType) selectedLabelsCacheRef.current[cacheType] = selectedValues;
      if (control?.name && cacheType) activeControlNameRef.current[cacheType] = control.name;
      return selectedValues;
    }
    const selectedLabels = Array.isArray(control.selectedLabels)
      ? control.selectedLabels
          .map((label) => label?.alias || label?.value)
          .filter((v) => v !== null && v !== undefined && v !== "")
      : [];
    if (selectedLabels.length) {
      if (cacheType) selectedLabelsCacheRef.current[cacheType] = selectedLabels;
      if (control?.name && cacheType) activeControlNameRef.current[cacheType] = control.name;
      return selectedLabels;
    }
    const selectedFromChildren = Array.isArray(control.tiedChildren)
      ? control.tiedChildren
          .filter((child) => child?.selected === true)
          .map((child) => child?.alias || child?.value)
          .filter((v) => v !== null && v !== undefined && v !== "")
      : [];
    if (selectedFromChildren.length) {
      if (cacheType) selectedLabelsCacheRef.current[cacheType] = selectedFromChildren;
      if (control?.name && cacheType) activeControlNameRef.current[cacheType] = control.name;
      return selectedFromChildren;
    }
    const cached = selectedLabelsCacheRef.current[cacheType] || selectedLabelsCacheRef.current[controlType];
    if (Array.isArray(cached) && cached.length) return cached;
    return [];
  }, [normalizeSemanticType]);

  const getControlByType = useCallback((targetType) => {
    const controls = getControlsByType(targetType);
    if (!controls.length) return null;
    const normalized = String(targetType || "").toLowerCase();
    const remembered = activeControlNameRef.current[normalized];
    if (remembered) {
      const rememberedControl = controls.find((control) => control?.name === remembered);
      if (rememberedControl) return rememberedControl;
    }
    const selectedControl = controls.find((control) => {
      const values = getControlSelectedValues(control, targetType);
      return Array.isArray(values) && values.length > 0;
    });
    if (selectedControl) return selectedControl;
    return controls[0];
  }, [getControlsByType, getControlSelectedValues]);

  const buildResultValue = useCallback((control, semanticType = "", options = {}) => {
    if (!control) return null;
    const valueType = control.valueType || control.type;
    const values = getControlSelectedValues(control, semanticType, options);
    return { [valueType]: values };
  }, [getControlSelectedValues]);

  const fallbackPoint = useCallback(() => {
    const center = runtimeRef.current.sceneCenter || [0, 0, 0];
    return {
      x: Number(center[0] || 0),
      y: Number(center[1] || 0),
      z: Number(center[2] || 0),
    };
  }, []);

  const currentCuboidLabels = (() => {
    if (explicitCuboidLabel) return [explicitCuboidLabel];
    const control = getControlByType("cuboidlabels");
    const values = getControlSelectedValues(control, "cuboidlabels", { preferCache: true });
    if (values.length) return values;
    return selectedLabelsCacheRef.current.cuboidlabels || [];
  })();

  const getRegionLabelColor = useCallback((region) => {
    try {
      const results = region?.results || [];
      for (const result of results) {
        const fromName = result?.from_name;
        const control = fromName && typeof fromName === "object" ? fromName : null;
        if (!control) continue;
        const labels = Array.isArray(control.tiedChildren) ? control.tiedChildren : [];
        const valueType = control.valueType || control.type;
        const labelValues = result?.value?.[valueType] || [];
        for (const lv of labelValues) {
          const match = labels.find((l) => l.value === lv || l.alias === lv);
          if (match?.background) return match.background;
        }
      }
    } catch (_e) { /* ignore */ }
    return null;
  }, []);

  const syncTransformControls = useCallback(() => {
    const transformControls = runtimeRef.current.transformControls;
    if (!transformControls) return;

    const regions = item?.annotation?.regions || [];
    const selectedCuboid = regions.find((r) => r.type === "cuboid3dregion" && (r.selected || r.highlighted));
    if (!selectedCuboid) {
      transformControls.detach();
      return;
    }

    const entry = regionVisualsRef.current.get(selectedCuboid.id);
    if (!entry?.mesh || entry.type !== "cuboid") {
      transformControls.detach();
      return;
    }

    const transformNode = entry.transformNode || entry.hitMesh || entry.mesh;
    transformControls.setMode(transformModeRef.current);
    if (transformControls.object !== transformNode) {
      transformControls.attach(transformNode);
    }
  }, [item]);

  const markAnnotationDirty = useCallback(() => {
    const annotation = item?.annotation;
    if (!annotation) return;
    annotation.setLocalUpdate?.(true);
    annotation.history?.recordNow?.();
  }, [item]);

  const flushTransformToRegion = useCallback(() => {
    const transformControls = runtimeRef.current.transformControls;
    const object = transformControls?.object;
    if (!transformControls || !object) return;

    let regionId = object?.userData?.regionId || object?.parent?.userData?.regionId;
    if (!regionId && typeof object.traverse === "function") {
      object.traverse((node) => {
        if (!regionId && node?.userData?.regionId) {
          regionId = node.userData.regionId;
        }
      });
    }

    const regions = item?.annotation?.regions || [];
    let region = regionId ? regions.find((r) => r.id === regionId && r.type === "cuboid3dregion") : null;
    if (!region) {
      region = regions.find((r) => r.type === "cuboid3dregion" && (r.selected || r.highlighted));
    }
    if (!region) return;

    // 编辑路径：最小值 0.001 防止零值，不用 0.2（0.2 仅用于创建时约束）
    const next = {
      x: object.position.x,
      y: object.position.y,
      z: object.position.z,
      width: Math.max(Math.abs(object.scale.x), 0.001),
      height: Math.max(Math.abs(object.scale.y), 0.001),
      depth: Math.max(Math.abs(object.scale.z), 0.001),
      rotation: [object.rotation.x || 0, object.rotation.y || 0, object.rotation.z || 0],
    };
    const eps = 1e-6;
    const changed =
      Math.abs((region.x ?? 0) - next.x) > eps ||
      Math.abs((region.y ?? 0) - next.y) > eps ||
      Math.abs((region.z ?? 0) - next.z) > eps ||
      Math.abs((region.width ?? 0) - next.width) > eps ||
      Math.abs((region.height ?? 0) - next.height) > eps ||
      Math.abs((region.depth ?? 0) - next.depth) > eps ||
      Math.abs((region.rotation?.[0] ?? 0) - next.rotation[0]) > eps ||
      Math.abs((region.rotation?.[1] ?? 0) - next.rotation[1]) > eps ||
      Math.abs((region.rotation?.[2] ?? 0) - next.rotation[2]) > eps;
    console.log("[flushTransformToRegion] tc.object.scale=", object.scale.x, object.scale.y, object.scale.z,
      "region.w/h/d=", region.width, region.height, region.depth,
      "next.w/h/d=", next.width, next.height, next.depth, "changed=", changed);
    if (!changed) return;
    region.updateTransform?.(next);
  }, [item]);

  const flushAllCuboidVisualsToRegions = useCallback(() => {
    const regions = item?.annotation?.regions || [];
    const eps = 1e-6;
    for (const [regionId, entry] of regionVisualsRef.current.entries()) {
      if (entry?.type !== "cuboid" || !entry?.mesh) continue;
      const region = regions.find((r) => r.id === regionId && r.type === "cuboid3dregion");
      if (!region) continue;
      const mesh = entry.transformNode || entry.hitMesh || entry.mesh;
      const next = {
        x: mesh.position.x,
        y: mesh.position.y,
        z: mesh.position.z,
        width: Math.max(Math.abs(mesh.scale.x), 0.001),
        height: Math.max(Math.abs(mesh.scale.y), 0.001),
        depth: Math.max(Math.abs(mesh.scale.z), 0.001),
        rotation: [mesh.rotation.x || 0, mesh.rotation.y || 0, mesh.rotation.z || 0],
      };
      const changed =
        Math.abs((region.x ?? 0) - next.x) > eps ||
        Math.abs((region.y ?? 0) - next.y) > eps ||
        Math.abs((region.z ?? 0) - next.z) > eps ||
        Math.abs((region.width ?? 0) - next.width) > eps ||
        Math.abs((region.height ?? 0) - next.height) > eps ||
        Math.abs((region.depth ?? 0) - next.depth) > eps ||
        Math.abs((region.rotation?.[0] ?? 0) - next.rotation[0]) > eps ||
        Math.abs((region.rotation?.[1] ?? 0) - next.rotation[1]) > eps ||
        Math.abs((region.rotation?.[2] ?? 0) - next.rotation[2]) > eps;
      if (!changed) continue;
      region.updateTransform?.(next);
    }
  }, [item]);

  const syncRegionVisuals = useCallback(() => {
    const { scene, THREE } = runtimeRef.current;
    if (!scene || !THREE) return;

    const regions = item?.annotation?.regions || [];
    const currentIds = new Set();

    for (const region of regions) {
      const isCuboid = region.type === "cuboid3dregion";
      const isPoint = region.type === "point3dregion";
      if (!isCuboid && !isPoint) continue;

      currentIds.add(region.id);
      const colorHex = parseColorToHex(getRegionLabelColor(region));
      const selectedHex = runtimeRef.current.sceneTheme?.selectedRegionHex ?? 0xffffff;
      const isSelected = region.selected || region.highlighted;

      let entry = regionVisualsRef.current.get(region.id);

      if (isCuboid) {
        const w = region.width || 1;
        const h = region.height || 1;
        const d = region.depth || 1;
        if (!entry) {
          const geo = new THREE.BoxGeometry(1, 1, 1);
          const edges = new THREE.EdgesGeometry(geo);
          const mat = new THREE.LineBasicMaterial({ color: colorHex, linewidth: 2 });
          const line = new THREE.LineSegments(edges, mat);

          const hitGeo = new THREE.BoxGeometry(1, 1, 1);
          const hitMat = new THREE.MeshBasicMaterial({ visible: false });
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.userData.regionId = region.id;

          const group = new THREE.Group();
          group.userData.regionId = region.id;
          group.add(hitMesh);
          hitMesh.add(line);
          scene.add(group);
          entry = { mesh: group, transformNode: hitMesh, line, hitMesh, geo, hitGeo, edges, type: "cuboid" };
          regionVisualsRef.current.set(region.id, entry);
        }
        const transformNode = entry.transformNode || entry.hitMesh || entry.mesh;
        const transformRegistry = getLiveCuboidTransformRegistry();
        if (transformRegistry) transformRegistry[region.id] = transformNode;

        // 正在被 TransformControls 拖拽的节点，跳过位姿回写，避免与拖拽操作循环对打
        const tc = runtimeRef.current.transformControls;
        const isBeingDragged = !!(tc?.dragging && tc?.object === transformNode);
        console.log("[syncRegionVisuals] region=", region.id, "w/h/d=", w, h, d,
          "isBeingDragged=", isBeingDragged, "tc.dragging=", tc?.dragging,
          "tc.object===transformNode=", tc?.object === transformNode);
        if (!isBeingDragged) {
          transformNode.position.set(region.x, region.y, region.z);
          transformNode.scale.set(w, h, d);
          if (region.rotation) {
            transformNode.rotation.set(
              region.rotation[0] || 0,
              region.rotation[1] || 0,
              region.rotation[2] || 0,
            );
          }
        }

        entry.line.material.color.setHex(isSelected ? selectedHex : colorHex);
        entry.line.material.linewidth = isSelected ? 3 : 2;
      }

      if (isPoint) {
        const pointRadius = Math.max((runtimeRef.current.sceneSize || 1) * 0.015, 0.08);
        if (!entry) {
          const geo = new THREE.SphereGeometry(pointRadius, 12, 12);
          const mat = new THREE.MeshBasicMaterial({ color: colorHex });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.userData.regionId = region.id;
          scene.add(mesh);
          entry = { mesh, geo, type: "point" };
          regionVisualsRef.current.set(region.id, entry);
        }
        entry.mesh.position.set(region.x, region.y, region.z);
        entry.mesh.material.color.setHex(isSelected ? selectedHex : colorHex);
        const scale = isSelected ? 1.5 : 1;
        entry.mesh.scale.set(scale, scale, scale);
      }
    }

    for (const [id, entry] of regionVisualsRef.current) {
      if (!currentIds.has(id)) {
        scene.remove(entry.mesh);
        entry.geo?.dispose();
        entry.hitGeo?.dispose();
        entry.edges?.dispose();
        entry.line?.material?.dispose();
        entry.hitMesh?.material?.dispose();
        if (entry.type !== "cuboid") entry.mesh?.material?.dispose();
        if (entry.type === "cuboid") {
          const transformRegistry = getLiveCuboidTransformRegistry();
          if (transformRegistry) delete transformRegistry[id];
        }
        regionVisualsRef.current.delete(id);
      }
    }
    syncTransformControls();
  }, [item, getRegionLabelColor, syncTransformControls]);

  useEffect(() => {
    if (!item?.annotation) return;
    const disposer = reaction(
      () => {
        const regions = item.annotation.regions || [];
        return regions
          .filter((r) => r.type === "cuboid3dregion" || r.type === "point3dregion")
          .map((r) => `${r.id}|${r.x}|${r.y}|${r.z}|${r.width ?? ""}|${r.height ?? ""}|${r.depth ?? ""}|${r.rotation?.[0] ?? ""}|${r.rotation?.[1] ?? ""}|${r.rotation?.[2] ?? ""}|${r.selected}|${r.highlighted}`)
          .join(",");
      },
      () => syncRegionVisuals(),
      { fireImmediately: true },
    );
    return () => disposer();
  }, [item?.annotation, syncRegionVisuals]);

  useEffect(() => {
    if (!item?.annotation) return;
    const disposers = [];

    // 直接监听每个 CuboidLabels 控件下每个 Label 的 selected 属性，绕开中间层
    const cuboidControls = getControlsByType("cuboidlabels");
    for (const control of cuboidControls) {
      const labels = Array.isArray(control.tiedChildren) ? control.tiedChildren : [];
      for (const label of labels) {
        disposers.push(
          reaction(
            () => !!label.selected,
            (isSelected) => {
              if (!isSelected) return;
              const val = label.alias || label.value;
              if (!val) return;
              setExplicitCuboidLabel(val);
              selectedLabelsCacheRef.current.cuboidlabels = [val];
              if (control?.name) activeControlNameRef.current.cuboidlabels = control.name;
              setStatus((prev) => (prev.error ? { ...prev, error: "" } : prev));
            },
            { fireImmediately: true },
          ),
        );
      }
    }

    const pointControls = getControlsByType("pointlabels");
    for (const control of pointControls) {
      const labels = Array.isArray(control.tiedChildren) ? control.tiedChildren : [];
      for (const label of labels) {
        disposers.push(
          reaction(
            () => !!label.selected,
            (isSelected) => {
              if (!isSelected) return;
              const val = label.alias || label.value;
              if (!val) return;
              selectedLabelsCacheRef.current.pointlabels = [val];
              if (control?.name) activeControlNameRef.current.pointlabels = control.name;
            },
            { fireImmediately: true },
          ),
        );
      }
    }

    return () => disposers.forEach((dispose) => dispose());
  }, [item?.annotation, getControlsByType]);

  useEffect(() => {
    const onPointCloudLabelClicked = (event) => {
      const detail = event?.detail || {};
      const toName = normalizeTagName(detail?.toName);
      const currentName = normalizeTagName(item?.name);

      const controlType = String(detail?.controlType || "").toLowerCase();
      const isStrictControlType = ["cuboidlabels", "pointlabels"].includes(controlType);
      if (!isStrictControlType && toName && currentName && toName !== currentName) return;
      const semanticType = controlType === "pointlabels" ? "pointlabels" : "cuboidlabels";
      const labelValue = detail?.labelValue;
      const selected = !!detail?.selected;

      if (labelValue && selected) {
        selectedLabelsCacheRef.current[semanticType] = [labelValue];
        if (semanticType === "cuboidlabels") setExplicitCuboidLabel(labelValue);
        if (detail?.controlName) {
          activeControlNameRef.current[semanticType] = detail.controlName;
        }
        setStatus((prev) => (prev.error ? { ...prev, error: "" } : prev));
      }
    };

    window.addEventListener("ls-pointcloud:label-clicked", onPointCloudLabelClicked);
    return () => window.removeEventListener("ls-pointcloud:label-clicked", onPointCloudLabelClicked);
  }, [item?.name]);

  useEffect(() => {
    let disposed = false;
    let animationFrame = null;
    let resizeObserver = null;

    const cleanup = () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      if (resizeObserver) resizeObserver.disconnect();
      cleanupRef.current?.();
      cleanupRef.current = () => {};
    };

    const renderPointCloud = async () => {
      if (!sourceUrl) return;
      const suffixKnownButUnsupported = !!suffix && !isXYZLike && !isPLY;
      if (suffixKnownButUnsupported) {
        setStatus({
          loading: false,
          error: `当前仅支持 xyz/pts/ply 渲染，${suffix} 待支持`,
          parsedPoints: 0,
          truncated: false,
        });
        return;
      }

      try {
        setStatus({ loading: true, error: "", parsedPoints: 0, truncated: false });
        cleanupRef.current?.();

        await loadPotreeModule();
        const THREE = await loadThreeModules(isPLY);
        if (disposed) return;
        if (!THREE || !THREE.OrbitControls) throw new Error("three.js load failed");
        if (isPLY && !THREE.PLYLoader) throw new Error("PLYLoader load failed");

        const response = await fetch(sourceUrl, { credentials: "same-origin" });
        if (!response.ok) throw new Error(`point cloud fetch failed (${response.status})`);
        if (disposed) return;

        const container = containerRef.current;
        if (!container) return;

        let parsedPoints = 0;
        let truncated = false;
        let sceneHandles = null;
        const parseAttempts = [];

        if (isXYZLike || !suffix) {
          parseAttempts.push(() => tryParseXYZGeometry(response.clone(), THREE));
        }
        if (isPLY || !suffix) {
          parseAttempts.push(() => tryParsePLYGeometry(response.clone(), THREE));
        }

        let parseResult = null;
        for (const parseAttempt of parseAttempts) {
          parseResult = await parseAttempt();
          if (parseResult) break;
        }

        if (!parseResult) {
          const displaySuffix = suffix || "unknown";
          throw new Error(`当前仅支持 xyz/pts/ply 渲染，${displaySuffix} 待支持`);
        }

        sceneHandles = mountPointsScene({ THREE, geometry: parseResult.geometry, container });
        parsedPoints = parseResult.parsedPoints;
        truncated = parseResult.truncated;

        const {
          renderer,
          controls,
          geometry,
          material,
          onResize,
          scene,
          camera,
          points,
          center,
          sceneSize,
          sceneTheme,
        } = sceneHandles;
        runtimeRef.current = {
          camera,
          points,
          rendererDom: renderer.domElement,
          sceneCenter: center,
          sceneSize: sceneSize || 1,
          scene,
          THREE,
          renderer,
          transformControls: null,
          sceneTheme,
        };
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(container);

        syncRegionVisuals();

        let transformControls = null;
        let onTransformDraggingChanged = null;
        let onTransformObjectChange = null;
        let onTransformChange = null;
        let onTransformMouseUp = null;
        if (THREE.TransformControls) {
          transformControls = new THREE.TransformControls(camera, renderer.domElement);
          transformControls.setMode(transformModeRef.current);
          transformControls.setSize(0.85);

          onTransformDraggingChanged = (e) => {
            controls.enabled = !e?.value;
            if (!e?.value) {
              // 拖拽结束：无条件 flush 并标脏，不依赖 transformDirtyRef
              flushTransformToRegion();
              markAnnotationDirty();
              transformDirtyRef.current = false;
            }
          };
          onTransformObjectChange = () => flushTransformToRegion();
          onTransformChange = () => flushTransformToRegion();
          onTransformMouseUp = () => {
            flushTransformToRegion();
            markAnnotationDirty();
            transformDirtyRef.current = false;
          };

          transformControls.addEventListener("dragging-changed", onTransformDraggingChanged);
          transformControls.addEventListener("objectChange", onTransformObjectChange);
          transformControls.addEventListener("change", onTransformChange);
          transformControls.addEventListener("mouseUp", onTransformMouseUp);
          scene.add(transformControls);
          runtimeRef.current.transformControls = transformControls;
          syncTransformControls();
        }

        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        const pickPointFromEvent = (event) => {
          const rect = renderer.domElement.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(mouse, camera);
          const intersects = raycaster.intersectObject(points, false);
          const hit = intersects?.[0];
          if (!hit?.point) return null;
          return { x: hit.point.x, y: hit.point.y, z: hit.point.z };
        };

        const pickRegionFromEvent = (event) => {
          const rect = renderer.domElement.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(mouse, camera);
          const regionMeshes = Array.from(regionVisualsRef.current.values()).map((e) => e.mesh);
          if (!regionMeshes.length) return null;
          const intersects = raycaster.intersectObjects(regionMeshes, true);
          for (const hit of intersects) {
            const rid = hit?.object?.userData?.regionId || hit?.object?.parent?.userData?.regionId;
            if (rid) return rid;
          }
          return null;
        };

        const onClick = (event) => {
          const regionId = pickRegionFromEvent(event);
          if (regionId) {
            const region = (item?.annotation?.regions || []).find((r) => r.id === regionId);
            if (region) {
              item.annotation.selectArea(region);
              return;
            }
          }
          const point = pickPointFromEvent(event);
          if (point) setPickedPoint(point);
        };

        const onKeyDown = (event) => {
          const key = String(event?.key || "").toLowerCase();
          if (!["g", "s", "r"].includes(key)) return;
          if (key === "g") applyTransformMode("translate");
          if (key === "s") applyTransformMode("scale");
          if (key === "r") applyTransformMode("rotate");
        };
        const onBeforeSend = (event) => {
          const eventName = normalizeTagName(event?.detail?.name);
          const currentName = normalizeTagName(item?.name);
          if (eventName && currentName && eventName !== currentName) return;
          console.log("[onBeforeSend] called, tc.object=", runtimeRef.current.transformControls?.object,
            "tc.dragging=", runtimeRef.current.transformControls?.dragging);
          flushAllCuboidVisualsToRegions();
          flushTransformToRegion();
          const reg = typeof window !== "undefined" ? window.__LS_POINTCLOUD_CUBOID_TRANSFORMS__ : null;
          console.log("[onBeforeSend] after flush, registry keys=", reg ? Object.keys(reg) : "none",
            "regionVisuals keys=", Array.from(regionVisualsRef.current.keys()));
          markAnnotationDirty();
          transformDirtyRef.current = false;
        };

        const minDragPixels = 3;
        const hasSelectedCuboidLabel = () => {
          if (explicitCuboidLabel) return true;
          const control = getControlByType("cuboidlabels");
          const values = getControlSelectedValues(control, "cuboidlabels", { preferCache: true });
          return !!(control && Array.isArray(values) && values.length);
        };
        const onPointerDown = (event) => {
          if (!canAnnotateRef.current) return;
          const tc = runtimeRef.current.transformControls;
          if (tc?.axis || tc?.dragging) return;
          if (hasSelectedCuboidRef.current && !hasSelectedCuboidLabel()) return;
          if (!hasSelectedCuboidLabel()) {
            setStatus((prev) => ({ ...prev, error: "请先在下方 CuboidLabels 中选择标签类别" }));
            return;
          }
          setStatus((prev) => (prev.error ? { ...prev, error: "" } : prev));
          if (pickRegionFromEvent(event)) return;
          const start = pickPointFromEvent(event) || fallbackPoint();
          dragStateRef.current = {
            startPoint: start,
            startClient: { x: event.clientX, y: event.clientY },
            moved: false,
          };
          setPickedPoint(start);
        };
        const onPointerMove = (event) => {
          if (runtimeRef.current.transformControls?.dragging) return;
          const drag = dragStateRef.current;
          if (!drag.startClient) return;
          const dx = event.clientX - drag.startClient.x;
          const dy = event.clientY - drag.startClient.y;
          if (Math.abs(dx) >= minDragPixels || Math.abs(dy) >= minDragPixels) {
            dragStateRef.current = { ...drag, moved: true };
          }
        };
        const onPointerUp = (event) => {
          if (!canAnnotateRef.current) return;
          if (runtimeRef.current.transformControls?.dragging) return;
          const drag = dragStateRef.current;
          if (!drag.startPoint || !drag.startClient || !drag.moved) {
            dragStateRef.current = { startPoint: null, startClient: null, moved: false };
            return;
          }

          const control = getControlByType("cuboidlabels");
          const resultValue = buildResultValue(control, "cuboidlabels", { preferCache: true }) || {};
          const valueKey = control?.valueType || control?.type || "cuboidlabels";
          if ((!resultValue[valueKey] || !resultValue[valueKey].length) && explicitCuboidLabel) {
            resultValue[valueKey] = [explicitCuboidLabel];
          }
          if (!control || !resultValue || !Array.isArray(resultValue[valueKey]) || !resultValue[valueKey].length) {
            dragStateRef.current = { startPoint: null, startClient: null, moved: false };
            return;
          }

          const end = pickPointFromEvent(event) || drag.startPoint;
          const start = drag.startPoint;
          const center = {
            x: (start.x + end.x) / 2,
            y: (start.y + end.y) / 2,
            z: (start.z + end.z) / 2,
          };
          const width = Math.max(Math.abs(end.x - start.x), 0.2);
          const height = Math.max(Math.abs(end.y - start.y), 0.2);
          const depth = Math.max(Math.abs(end.z - start.z), 0.2);

          item.annotation.createResult(
            { x: center.x, y: center.y, z: center.z, width, height, depth, rotation: [0, 0, 0], cuboid3d: true },
            resultValue,
            control,
            item,
            true,
          );
          dragStateRef.current = { startPoint: null, startClient: null, moved: false };
        };

        renderer.domElement.addEventListener("click", onClick);
        renderer.domElement.addEventListener("pointerdown", onPointerDown);
        renderer.domElement.addEventListener("pointermove", onPointerMove);
        renderer.domElement.addEventListener("pointerup", onPointerUp);
        renderer.domElement.addEventListener("pointerup", flushTransformToRegion);
        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("ls-pointcloud:before-send", onBeforeSend);

        const animate = () => {
          if (disposed) return;
          controls.update();
          renderer.render(scene, camera);
          animationFrame = requestAnimationFrame(animate);
        };
        animate();

        cleanupRef.current = () => {
          controls.dispose();
          geometry.dispose();
          material.dispose();
          renderer.dispose();
          container.innerHTML = "";
          renderer.domElement.removeEventListener("click", onClick);
          renderer.domElement.removeEventListener("pointerdown", onPointerDown);
          renderer.domElement.removeEventListener("pointermove", onPointerMove);
          renderer.domElement.removeEventListener("pointerup", onPointerUp);
          renderer.domElement.removeEventListener("pointerup", flushTransformToRegion);
          window.removeEventListener("keydown", onKeyDown);
          window.removeEventListener("ls-pointcloud:before-send", onBeforeSend);
          if (transformControls) {
            transformControls.removeEventListener("dragging-changed", onTransformDraggingChanged);
            transformControls.removeEventListener("objectChange", onTransformObjectChange);
            transformControls.removeEventListener("change", onTransformChange);
            transformControls.removeEventListener("mouseUp", onTransformMouseUp);
            transformControls.detach();
            scene.remove(transformControls);
            transformControls.dispose?.();
          }
          for (const [, entry] of regionVisualsRef.current) {
            entry.geo?.dispose();
            entry.hitGeo?.dispose();
            entry.edges?.dispose();
            entry.line?.material?.dispose();
            entry.hitMesh?.material?.dispose();
            if (entry.type !== "cuboid") entry.mesh?.material?.dispose();
          }
          const transformRegistry = getLiveCuboidTransformRegistry();
          if (transformRegistry) {
            for (const [rid, entry] of regionVisualsRef.current) {
              if (entry?.type === "cuboid") delete transformRegistry[rid];
            }
          }
          regionVisualsRef.current.clear();
          runtimeRef.current = {
            camera: null, points: null, rendererDom: null,
            sceneCenter: [0, 0, 0], sceneSize: 1,
            scene: null, THREE: null, renderer: null, transformControls: null, sceneTheme: null,
          };
        };

        setStatus({ loading: false, error: "", parsedPoints, truncated });
      } catch (err) {
        if (!disposed) {
          setStatus({
            loading: false,
            error: err?.message || "point cloud render failed",
            parsedPoints: 0,
            truncated: false,
          });
        }
      }
    };

    renderPointCloud();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [sourceUrl, isXYZLike, isPLY, suffix, syncRegionVisuals, applyTransformMode, flushTransformToRegion, flushAllCuboidVisualsToRegions, markAnnotationDirty, item?.name]);

  if (!sourceUrl) {
    return <div style={{ padding: 12, color: "#666" }}>未提供 point_cloud 数据</div>;
  }

  return (
    <div style={{ width: "100%" }}>
      {status.loading && <div style={{ marginBottom: 8 }}>3D 点阵加载中...</div>}
      {status.error && <div style={{ marginBottom: 8, color: "#d93025" }}>{status.error}</div>}
      {!status.loading && !status.error && (
        <div style={{ marginBottom: 8 }}>
          已渲染 {status.parsedPoints} 个点{status.truncated ? `（超过 ${MAX_RENDER_POINTS} 已截断）` : ""}
        </div>
      )}
      {pickedPoint && (
        <div style={{ marginBottom: 8, color: "#475569" }}>
          当前锚点：({pickedPoint.x.toFixed(3)}, {pickedPoint.y.toFixed(3)}, {pickedPoint.z.toFixed(3)})
        </div>
      )}
      <div style={{ marginBottom: 8, color: "#334155" }}>
        当前类别：{currentCuboidLabels.length ? currentCuboidLabels.join(" / ") : "未选中"}
      </div>
      <div
        ref={containerRef}
        style={{
          width: "100%",
          minHeight: 420,
          borderRadius: 8,
          border: "1px solid #e5e7eb",
          background: "#111827",
          overflow: "hidden",
        }}
      />
    </div>
  );
});

const HtxPointCloud = inject("store")(HtxPointCloudView);

Registry.addTag("pointcloud", PointCloudModel, HtxPointCloud);
Registry.addObjectType(PointCloudModel);

export { HtxPointCloud, PointCloudModel };
