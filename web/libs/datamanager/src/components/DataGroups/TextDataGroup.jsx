import { format, isValid } from "date-fns";
import { dateTimeFormat } from "../CellViews/DateTimeCell";
import clsx from "clsx";
import { extractPathFromPreviewURL, extractFilenameFromDataFile } from "../../utils/helpers";
import { isDataFileLabelValue } from "../../utils/preannotatePreview";

export const valueToString = (value) => {
  if (typeof value === "string") {
    // If it's a data_file field value (local-storage://, API URL, or data-sources path), extract and display the filename
    if (value.startsWith("local-storage://") || 
        value.includes("/api/data-sources/local-storage/preview") ||
        value.startsWith("data-sources/") ||
        (value.includes("/") && value.split("/").length > 1)) {
      const filename = extractFilenameFromDataFile(value);
      if (filename) {
        return filename;
      }
    }
    return value;
  }
  /* if undefined or null we'll treat it as empty string */
  if (value === undefined || value === null) return "";
  if (value instanceof Date && isValid(value)) return format(value, dateTimeFormat);

  try {
    /* JSON.stringify will handle JSON and non-strings, non-null, non-undefined */
    return JSON.stringify(value);
  } catch {
    return "Error: Invalid JSON";
  }
};

export const TextDataGroup = ({ value, hasImage }) => {
  // 卡片视图：文件名已叠在图像左下角，避免单独占一行导致上方留白
  if (hasImage && isDataFileLabelValue(value)) {
    return null;
  }

  const output = valueToString(value);
  if (hasImage && !output) {
    return null;
  }

  const style = {
    height: hasImage ? TextDataGroup.height : "auto",
  };

  return (
    <div
      style={style}
      title={output}
      className={clsx("p-tight", {
        "text-wrap leading-normal": !hasImage,
        "text-nowrap": hasImage,
      })}
    >
      {output}
    </div>
  );
};

TextDataGroup.height = 32;
