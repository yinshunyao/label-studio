import {
  filterTasksForAnnotatorGridView,
  getClassificationLabelsFromTask,
} from "../classificationQuickLabel";

describe("getClassificationLabelsFromTask", () => {
  const userId = 42;

  beforeEach(() => {
    window.APP_SETTINGS = { user: { id: userId } };
  });

  it("prefers the current user's annotation over predictions", () => {
    const task = {
      id: 1,
      annotations: [
        {
          completed_by: userId,
          was_cancelled: false,
          result: [{ type: "choices", value: { choices: ["mine"] } }],
        },
      ],
      predictions: [
        {
          model_version: "pre_annotate",
          result: [{ type: "choices", value: { choices: ["predicted"] } }],
        },
      ],
    };

    expect(getClassificationLabelsFromTask(task)).toEqual(["mine"]);
  });

  it("falls back to preview when the user has no annotation", () => {
    const task = {
      id: 2,
      annotations: [],
      predictions: [
        {
          model_version: "pre_annotate",
          result: [{ type: "choices", value: { choices: ["predicted"] } }],
        },
      ],
    };

    expect(getClassificationLabelsFromTask(task)).toEqual(["predicted"]);
  });
});

describe("filterTasksForAnnotatorGridView", () => {
  beforeEach(() => {
    window.sessionStorage.setItem("dm:card-grid-mode", "annotate");
    window.APP_SETTINGS = { user: { id: 42 } };
  });

  it("keeps only annotatable statuses in annotate mode", () => {
    const tasks = [
      { id: 1, task_status: "标注中", annotations: [] },
      { id: 2, task_status: "质检中", annotations: [] },
    ];

    const filtered = filterTasksForAnnotatorGridView(tasks, {
      SDK: { role: "annotator" },
    });

    expect(filtered.map((t) => t.id)).toEqual([1]);
  });

  it("excludes annotating tasks where the current user already submitted", () => {
    const tasks = [
      {
        id: 1,
        task_status: "标注中",
        annotations: [
          {
            completed_by: 42,
            was_cancelled: false,
            result: [{ type: "choices", value: { choices: ["昆虫"] } }],
          },
        ],
      },
      { id: 2, task_status: "标注中", annotations: [] },
    ];

    const filtered = filterTasksForAnnotatorGridView(tasks, {
      SDK: { role: "annotator" },
    });

    expect(filtered.map((t) => t.id)).toEqual([2]);
  });

  it("keeps correction tasks only when the user has a valid annotation", () => {
    const tasks = [
      {
        id: 3,
        task_status: "整改中",
        annotations: [{ completed_by: 42, was_cancelled: false, result: [] }],
      },
      { id: 4, task_status: "整改中", annotations: [] },
    ];

    const filtered = filterTasksForAnnotatorGridView(tasks, {
      SDK: { role: "annotator" },
    });

    expect(filtered.map((t) => t.id)).toEqual([3]);
  });
});
