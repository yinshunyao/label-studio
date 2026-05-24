import type { FC } from "react";
import { observer } from "mobx-react";

import { cn } from "../../../utils/bem";
import { isDefined } from "../../../utils/utilities";

export const RegionLabels: FC<{ region: LSFRegion }> = observer(({ region }) => {
  const labelsInResults = region.labelings.map((result: any) => result.selectedLabels || []);
  const labels: any[] = [].concat(...labelsInResults);

  if (!labels.length) return <div className={cn("labels-list").toClassName()}>{region.noLabelView || "无标签"}</div>;

  const scoreSuffix =
    isDefined(region.score) && typeof region.score === "number" ? ` · ${region.score.toFixed(2)}` : "";

  return (
    <div className={cn("labels-list").toClassName()}>
      {labels.map((label, index) => {
        const color = label.background || "#000000";

        return [
          index ? ", " : null,
          <span key={label.id} style={{ color }}>
            {label.value}
          </span>,
        ];
      })}
      {scoreSuffix ? <span className={cn("labels-list").elem("score").toClassName()}>{scoreSuffix}</span> : null}
    </div>
  );
});
