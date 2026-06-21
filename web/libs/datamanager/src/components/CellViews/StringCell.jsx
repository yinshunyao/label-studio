import { format, isValid } from "date-fns";
import { dateTimeFormat } from "./DateTimeCell";
import { extractPathFromPreviewURL, extractFilenameFromDataFile } from "../../utils/helpers";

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

export const StringCell = ({ value }) => {
  const style = {
    maxHeight: "100%",
    overflow: "hidden",
    fontSize: 12,
    lineHeight: "16px",
  };

  return <div style={style}>{valueToString(value)}</div>;
};
