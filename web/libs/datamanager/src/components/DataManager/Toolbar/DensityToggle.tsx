import { inject, observer } from "mobx-react";
import { useEffect, useState } from "react";
// @ts-ignore - RadioGroup is a .jsx file without types
import { RadioGroup } from "../../Common/RadioGroup/RadioGroup";
import { IconRows3, IconRows4 } from "@humansignal/icons";
import { Tooltip } from "@humansignal/ui";

// Density constants - exported for use in other components
export const DENSITY_STORAGE_KEY = "dm:table:density";
export const DENSITY_COMFORTABLE = "comfortable" as const;
export const DENSITY_COMPACT = "compact" as const;

// Row height values for each density
export const ROW_HEIGHT_COMFORTABLE = 70;
export const ROW_HEIGHT_COMPACT = 50;

export type Density = typeof DENSITY_COMFORTABLE | typeof DENSITY_COMPACT;

interface DensityToggleProps {
  size?: "small" | "medium" | "large";
  onChange?: (density: Density) => void;
  storageKey?: string;
  view?: { type: string };
}

const densityInjector = inject(({ store }: any) => ({
  view: store.currentView,
}));

export const DensityToggle = densityInjector(
  observer(({ size, onChange, storageKey, view, ...rest }: DensityToggleProps) => {
    // 检测是否是质检模式
    const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const isQualityCheckMode = urlParams?.get("quality_check") === "1";
    const DENSITY_QC_STORAGE_KEY = "dm:table:density:quality-check";

    // 在质检模式下使用专用的存储key，否则使用传入的storageKey或默认key
    const key = storageKey ?? (isQualityCheckMode ? DENSITY_QC_STORAGE_KEY : DENSITY_STORAGE_KEY);
    const [density, setDensity] = useState<Density>(() => {
      // 在质检模式下，优先读取专用key，如果没有则读取通用key
      if (isQualityCheckMode) {
        const qcDensity = localStorage.getItem(DENSITY_QC_STORAGE_KEY) as Density;
        if (qcDensity) return qcDensity;
        // 如果没有专用key的值，读取通用key，并同步到专用key
        const generalDensity = (localStorage.getItem(DENSITY_STORAGE_KEY) as Density) ?? DENSITY_COMFORTABLE;
        localStorage.setItem(DENSITY_QC_STORAGE_KEY, generalDensity);
        return generalDensity;
      }
      return (localStorage.getItem(key) as Density) ?? DENSITY_COMFORTABLE;
    });

    useEffect(() => {
      localStorage.setItem(key, density);
      // 在质检模式下，同时更新通用key，确保其他组件能读取到
      if (isQualityCheckMode) {
        localStorage.setItem(DENSITY_STORAGE_KEY, density);
      }
      onChange?.(density);

      // Notify other components about density change
      window.dispatchEvent(new CustomEvent("dm:density:changed", { detail: density }));
    }, [density, onChange, key, isQualityCheckMode]);

    // Hide density toggle when in grid view
    if (view?.type === "grid") {
      return null;
    }

    return (
      <RadioGroup
        size={size}
        value={density}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDensity(e.target.value as Density)}
        {...rest}
        style={{ "--button-padding": "0 var(--spacing-tighter)" } as React.CSSProperties}
        data-testid="density-toggle"
      >
        <Tooltip title="自适应">
          <div>
            <RadioGroup.Button value={DENSITY_COMFORTABLE} aria-label="自适应" data-testid="density-comfortable">
              <IconRows3 />
            </RadioGroup.Button>
          </div>
        </Tooltip>
        <Tooltip title="紧凑">
          <div>
            <RadioGroup.Button value={DENSITY_COMPACT} aria-label="紧凑" data-testid="density-compact">
              <IconRows4 />
            </RadioGroup.Button>
          </div>
        </Tooltip>
      </RadioGroup>
    );
  }),
);
