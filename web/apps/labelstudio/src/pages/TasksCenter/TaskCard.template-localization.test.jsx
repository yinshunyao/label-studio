import React from "react";
import { render, screen } from "@testing-library/react";
import { TaskCard } from "./TaskCard";

jest.mock("../../providers/ApiProvider", () => ({
  ApiContext: React.createContext({ callApi: jest.fn() }),
}));

describe("TaskCard template localization", () => {
  test("translates template English title to Chinese in display", () => {
    render(
      <TaskCard
        task={{
          id: 1,
          title: "测试任务",
          task_type: "计算机视觉",
          template_name: "Object Detection with Bounding Boxes",
        }}
        userRole="admin"
      />,
    );

    expect(screen.getByText("标注模板：")).toBeInTheDocument();
    expect(screen.getByText("计算机视觉/目标检测（边界框）")).toBeInTheDocument();
  });

  test("translates backend annotation_template_display if present", () => {
    render(
      <TaskCard
        task={{
          id: 2,
          title: "测试任务2",
          annotation_template_display: "计算机视觉/Image Captioning",
        }}
        userRole="admin"
      />,
    );

    expect(screen.getByText("计算机视觉/图像描述")).toBeInTheDocument();
  });
});

