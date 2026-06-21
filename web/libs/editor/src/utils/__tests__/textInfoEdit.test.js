import { describe, expect, it } from "vitest";
import {
  getTextInfoEditableContent,
  getTextInfoRenderType,
  isTextInfoEditableTask,
  resolveEditorProjectTaskIds,
} from "../textInfoEdit";

describe("textInfoEdit helpers", () => {
  it("detects markdown task as editable", () => {
    const store = {
      task: {
        dataObj: {
          text_render_type: "markdown",
          markdown_text: "# hello",
        },
      },
    };
    expect(isTextInfoEditableTask(store)).toBe(true);
    expect(getTextInfoEditableContent(store.task.dataObj)).toBe("# hello");
    expect(getTextInfoRenderType(store.task.dataObj)).toBe("markdown");
  });

  it("resolves project id from URL when store.project is missing", () => {
    const originalPathname = window.location.pathname;
    Object.defineProperty(window, "location", {
      value: { ...window.location, pathname: "/projects/61/data", search: "?task=210345" },
      writable: true,
      configurable: true,
    });

    const ids = resolveEditorProjectTaskIds({ task: { id: 210345 } });
    expect(ids).toEqual({ projectId: 61, taskId: 210345 });

    Object.defineProperty(window, "location", {
      value: { ...window.location, pathname: originalPathname },
      writable: true,
      configurable: true,
    });
  });

  it("rejects pdf tasks", () => {
    const store = {
      task: {
        dataObj: {
          text_render_type: "pdf",
          pdf: "local-storage://x.pdf",
        },
      },
    };
    expect(isTextInfoEditableTask(store)).toBe(false);
  });
});
