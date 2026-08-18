import { readMessageText } from "./readMessage";

export const getRegionsForMessage = (item, phraseIdx) => {
  if (!item?.annotation) return [];

  const regions = item.annotation.regionStore?.regions || item.annotation.regions || [];

  return regions.filter((region) => {
    if (region.object && region.object !== item && region.object?.name !== item.name) return false;

    const start = Number.parseInt(region.start, 10);
    const end = Number.parseInt(region.end, 10);

    return !Number.isNaN(start) && !Number.isNaN(end) && start <= phraseIdx && end >= phraseIdx;
  });
};

export const ensurePerRegionAreaForMessage = (item, phraseIdx) => {
  if (!item?.annotation) return;

  const regions = getRegionsForMessage(item, phraseIdx);
  let targetRegion = regions[0];

  if (!targetRegion) {
    const message = item._value?.[phraseIdx] || {};
    const text = readMessageText(message, item.textkey ?? "content");
    const perRegionControl = (item.states?.() || []).find((state) => state?.perregion);

    if (!perRegionControl) return;

    const initialValue = perRegionControl.selectedValues?.();
    const resultValue =
      initialValue === undefined || initialValue === null ? {} : { [perRegionControl.valueType]: initialValue };

    try {
      targetRegion = item.annotation.createResult(
        {
          startOffset: 0,
          start: String(phraseIdx),
          endOffset: text.length,
          end: String(phraseIdx),
          text,
        },
        resultValue,
        perRegionControl,
        item,
        true,
      );
    } catch (error) {
      console.error("[Chat perRegion] Failed to create message area", error);
      return;
    }
  }

  if (targetRegion) {
    item.annotation.selectArea(targetRegion);
  }
};

export const handleChatMessageClick = (item, phraseIdx) => {
  if (!item) return;

  item.seekToPhrase(phraseIdx);
  ensurePerRegionAreaForMessage(item, phraseIdx);
};
