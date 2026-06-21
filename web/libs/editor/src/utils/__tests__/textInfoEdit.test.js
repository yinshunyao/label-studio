import { describe, expect, it } from "vitest";
import {
  buildMarkdownResultItem,
  extractMarkdownFromEntity,
  extractMarkdownFromRawSelectedAnnotation,
  extractMarkdownFromResultList,
  getTextInfoEditableContent,
  getTextInfoRenderType,
  hasStagedMarkdownAnnotationPayload,
  isPdfMarkdownEditorTask,
  isTextInfoEditableTask,
  labelConfigEnablesMarkdownEditor,
  mergeActiveMarkdownIntoSerializedResults,
  mergeMarkdownResultItems,
  resolveEditorProjectTaskIds,
  normalizeLegacyMarkdownResultItem,
  resolveMarkdownBodyControlName,
  resolveMarkdownTextTagName,
  shouldAutoOpenMarkdownEditor,
  stageMarkdownResultForSubmit,
  taskDataHasPdfReference,
} from "../textInfoEdit";

describe("textInfoEdit helpers", () => {
  const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;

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
    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("# hello");
    expect(getTextInfoRenderType(store.task.dataObj)).toBe("markdown");
  });

  it("prefers selected annotation markdown over shared task.data", () => {
    const store = {
      task: {
        dataObj: {
          text_render_type: "markdown",
          markdown_text: "# preannotate",
        },
      },
      annotationStore: {
        selected: {
          serializeAnnotation: () => [
            {
              from_name: "markdown_body",
              to_name: "markdown_source",
              type: "textarea",
              value: { text: ["# annotator-a"] },
            },
          ],
        },
      },
    };
    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("# annotator-a");
  });

  it("prefers annotation versions.result over shared pre-annotation task.data on reload", () => {
    const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const store = {
      config: pdfMdConfig,
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# preannotate source",
        },
      },
      annotationStore: {
        selected: {
          pk: "15213",
          results: [],
          serializeAnnotation: () => [],
          versions: {
            result: [
              {
                from_name: "markdown_body",
                to_name: "markdown_source",
                type: "textarea",
                value: { text: ["# annotator saved 222223333444"] },
              },
            ],
          },
        },
      },
    };

    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("# annotator saved 222223333444");
  });

  it("does not fall back to task.data when submitted PDF-MD annotation has no markdown yet", () => {
    const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const store = {
      config: pdfMdConfig,
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# preannotate source",
        },
      },
      annotationStore: {
        selected: {
          pk: "99",
          results: [],
          serializeAnnotation: () => [],
          versions: { result: [] },
        },
      },
    };

    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("");
  });

  it("new PDF-MD annotation without pk still loads pre-annotation source", () => {
    const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const store = {
      config: pdfMdConfig,
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# preannotate source",
        },
      },
      annotationStore: {
        selected: {
          pk: undefined,
          results: [],
          serializeAnnotation: () => [],
          versions: {},
        },
      },
    };

    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("# preannotate source");
  });

  it("reads markdown from cached raw annotations when MST results are empty", () => {
    const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const store = {
      config: pdfMdConfig,
      task: {
        dataObj: {
          text_render_type: "markdown",
          markdown_text: "# preannotate",
        },
      },
      _rawTaskAnnotations: [
        {
          id: 42,
          result: [
            {
              from_name: "markdown_body",
              to_name: "markdown_source",
              type: "textarea",
              value: { text: ["# saved-in-db"] },
            },
          ],
        },
      ],
      annotationStore: {
        selected: {
          pk: "42",
          serializeAnnotation: () => [],
          versions: {},
        },
      },
    };

    expect(extractMarkdownFromRawSelectedAnnotation(store)).toBe("# saved-in-db");
    expect(getTextInfoEditableContent(store.task.dataObj, store)).toBe("# saved-in-db");
  });

  it("mergeActiveMarkdownIntoSerializedResults uses editor content when pending was cleared", () => {
    const pdfMdConfig = `<View><Pdf name="pdf" value="$pdf"/><Text name="markdown_source" value="$markdown_text" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const store = {
      config: pdfMdConfig,
      _textInfoEditContent: "# from editor",
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# old",
        },
      },
    };

    const merged = mergeActiveMarkdownIntoSerializedResults(store, []);
    expect(merged).toHaveLength(1);
    expect(merged[0].value.text).toEqual(["# from editor"]);
  });

  it("extractMarkdownFromResultList matches markdown body items", () => {
    const pdfMdConfig = `<View><Text name="markdown_source" markdownEditor="true"/><TextArea name="markdown_body" toName="markdown_source"/></View>`;
    const text = extractMarkdownFromResultList(
      [
        {
          from_name: "markdown_body",
          to_name: "markdown_source",
          type: "textarea",
          value: { text: ["# body"] },
        },
      ],
      pdfMdConfig,
    );
    expect(text).toBe("# body");
  });

  it("resolveMarkdownTextTagName and resolveMarkdownBodyControlName parse config", () => {
    expect(resolveMarkdownTextTagName(pdfMdConfig)).toBe("markdown_source");
    expect(resolveMarkdownBodyControlName(pdfMdConfig)).toBe("markdown_body");
  });

  it("extractMarkdownFromEntity reads textarea results", () => {
    const text = extractMarkdownFromEntity({
      serializeAnnotation: () => [
        {
          type: "textarea",
          value: { text: ["line1", "line2"] },
        },
      ],
    });
    expect(text).toBe("line1\nline2");
  });

  it("mergeMarkdownResultItems replaces markdown payload", () => {
    const item = buildMarkdownResultItem(pdfMdConfig, "# new");
    const merged = mergeMarkdownResultItems(
      [{ from_name: "markdown_body", to_name: "markdown_source", type: "textarea", value: { text: ["# old"] } }],
      item,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].value.text).toEqual(["# new"]);
  });

  it("hasStagedMarkdownAnnotationPayload detects editor markdown", () => {
    const store = {
      config: pdfMdConfig,
      _textInfoEditContent: "# edited",
      task: { dataObj: { text_render_type: "markdown", pdf: "x.pdf", markdown_text: "# old" } },
    };
    expect(hasStagedMarkdownAnnotationPayload(store)).toBe(true);
  });

  it("buildMarkdownResultItem always uses textarea type", () => {
    const item = buildMarkdownResultItem('<Text name="markdown_source" markdownEditor="true"/>', "# md");
    expect(item.type).toBe("textarea");
    expect(item.from_name).toBe("markdown_body");
    expect(item.to_name).toBe("markdown_source");
    expect(item.value.text).toEqual(["# md"]);
  });

  it("normalizeLegacyMarkdownResultItem remaps invalid text type", () => {
    const tagNames = new Map([
      ["markdown_source", { name: "markdown_source", type: "text" }],
      ["markdown_body", { name: "markdown_body", type: "textarea" }],
    ]);
    const toNames = new Map([
      [
        "markdown_source",
        [{ name: "markdown_body", type: "textarea" }],
      ],
    ]);
    const legacy = {
      from_name: "markdown_source",
      to_name: "markdown_source",
      type: "text",
      value: { text: "# legacy" },
    };
    const normalized = normalizeLegacyMarkdownResultItem(legacy, tagNames, toNames, pdfMdConfig);
    expect(normalized.type).toBe("textarea");
    expect(normalized.from_name).toBe("markdown_body");
    expect(normalized.value.text).toEqual(["# legacy"]);
  });

  it("normalizeLegacyMarkdownResultItem drops payload when textarea control missing", () => {
    const tagNames = new Map([["markdown_source", { name: "markdown_source", type: "text" }]]);
    const legacy = {
      from_name: "markdown_source",
      to_name: "markdown_source",
      type: "text",
      value: { text: "# legacy" },
    };
    expect(normalizeLegacyMarkdownResultItem(legacy, tagNames, new Map(), pdfMdConfig)).toBeNull();
  });

  it("stageMarkdownResultForSubmit stores pending result", () => {
    const store = {
      config: pdfMdConfig,
      annotationStore: { selected: { setLocalUpdate: jest.fn() } },
    };
    stageMarkdownResultForSubmit(store, "# staged");
    expect(store._pendingMarkdownResult?.value.text).toEqual(["# staged"]);
    expect(store.annotationStore.selected.setLocalUpdate).toHaveBeenCalledWith(true);
  });

  it("labelConfigEnablesMarkdownEditor detects markdownEditor attribute", () => {
    expect(labelConfigEnablesMarkdownEditor(pdfMdConfig)).toBe(true);
    expect(labelConfigEnablesMarkdownEditor('<Text name="t" value="$text"/>')).toBe(false);
  });

  it("isPdfMarkdownEditorTask requires pdf, markdown data, and template flag", () => {
    const store = {
      config: pdfMdConfig,
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# md",
        },
        task_status: "标注中",
      },
      hasInterface: () => true,
      annotationStore: { selected: { isReadOnly: () => false } },
    };
    expect(isPdfMarkdownEditorTask(store)).toBe(true);
    expect(shouldAutoOpenMarkdownEditor(store)).toBe(true);
  });

  it("does not auto-open without markdownEditor in config", () => {
    const store = {
      config: '<Text name="md" value="$markdown_text"/>',
      task: {
        dataObj: {
          text_render_type: "markdown",
          pdf: "local-storage://x.pdf",
          markdown_text: "# md",
        },
        task_status: "标注中",
      },
      hasInterface: () => true,
      annotationStore: { selected: {} },
    };
    expect(isPdfMarkdownEditorTask(store)).toBe(false);
    expect(taskDataHasPdfReference(store.task.dataObj)).toBe(true);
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
