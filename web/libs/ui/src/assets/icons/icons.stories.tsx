import React, { useState } from "react";
import type { Meta } from "@storybook/react";
import * as Icons from "./";

// Function to get SVG file name from component name
const getFileNameFromIcon = (iconName: string): string => {
  // Regular icons
  if (iconName.startsWith("Icon")) {
    // Convert IconCamelCase to kebab-case.svg
    const name = iconName.substring(4); // Remove 'Icon' prefix

    if (name === "HumanSignal") {
      return "humansignal.svg";
    }

    return `${name
      .replace(/([A-Z])/g, "-$1")
      .replace(/^-/, "")
      .toLowerCase()}.svg`;
  }

  return "unknown.svg";
};

// Function to get the category of an icon
const getIconCategory = (iconName: string): string => {
  const name = iconName.substring(4); // Remove 'Icon' prefix

  if (["Models", "Model", "ModelVersion", "BoundingBox", "Predictions", "LsLabeling", "LsReview"].includes(name)) {
    return "AI/ML";
  }

  if (
    [
      "HumanSignal",
      "Slack",
      "Github",
      "Mastercard",
      "Visa",
      "OpenAI",
      "Anthropic",
      "Azure",
      "Gemini",
      "VertexAI",
    ].includes(name)
  ) {
    return "Brand";
  }

  if (
    [
      "Annotation",
      "AnnotationAccepted",
      "AnnotationRejected",
      "AnnotationSkipped",
      "AnnotationSkipped2",
      "AnnotationGroundTruth",
      "AnnotationImported",
      "AnnotationPrediction",
      "AnnotationPropagated",
      "AnnotationReviewRemoved",
      "AnnotationSubmitted",
      "Ban",
      "BanSquare",
      "DraftCreated",
      "DraftCreated2",
      "SparkSquare",
    ].includes(name)
  ) {
    return "Labeling Actions";
  }

  if (["ZoomIn", "ZoomOut", "BulkLabeling"].includes(name) || name.includes("Tool")) {
    return "Labeling Tools";
  }

  if (["RelationRight", "RelationLeft", "RelationBi", "RelationLink"].includes(name)) {
    return "关系";
  }

  if (name.startsWith("Property")) {
    return "Properties";
  }

  if (
    ["ThumbsUp", "ThumbsDown", "ThumbsUpFill", "ThumbsDownFill", "ThumbsUpOutline", "ThumbsDownOutline"].includes(name)
  ) {
    return "Feedback";
  }

  if (name.includes("Comment") || ["Send"].includes(name)) {
    return "Comments";
  }

  if (
    name.includes("Check") ||
    name.includes("Cross") ||
    name.includes("Close") ||
    ["Remove", "Delete"].includes(name)
  ) {
    return "Check & Cross";
  }

  if (
    [
      "VolumeMute",
      "VolumeHalf",
      "VolumeFull",
      "SoundConfig",
      "SoundMutedConfig",
      "SoundMuted",
      "Play",
      "Pause",
      "Replay",
      "Rewind",
      "FastForward",
      "TimelinePlay",
      "TimelinePause",
      "TimelineRegion",
      "TimelineRewind",
      "TimelineFastForward",
      "TimelineRewind",
      "InterpolationAdd",
      "InterpolationRemove",
      "InterpolationDisabled",
      "KeypointAdd",
      "KeypointDelete",
      "KeypointDisabled",
      "Prev",
      "Next",
      "Fast",
      "Slow",
      "Speed",
    ].includes(name)
  ) {
    return "Audio & Video";
  }

  if (["Bouncing3Dots", "SoundBars"].includes(name)) {
    return "Animated";
  }

  if (["Star", "StarOutline", "StarSquare", "StarRectangle"].includes(name)) {
    return "Stars";
  }

  if (["AllProjects"].includes(name) || name.includes("Folder")) {
    return "Folders";
  }

  if (
    ["Document", "Text", "Pencil"].includes(name) ||
    name.includes("File") ||
    name.includes("Copy") ||
    name.includes("Undo") ||
    name.includes("Redo") ||
    name.includes("Upload") ||
    name.includes("Download") ||
    name.includes("Duplicate") ||
    name.includes("Paste") ||
    name.includes("Cut") ||
    name.includes("Delete") ||
    name.includes("Edit") ||
    name.includes("Trash") ||
    name.includes("Folder")
  ) {
    return "Content & Documents";
  }

  if (["Calendar"].includes(name) || name.includes("Date") || name.includes("Time") || name.includes("Clock")) {
    return "Calendar & Time";
  }

  if (["Forward", "Backward"].includes(name) || name.includes("Arrow") || name.includes("Chevron")) {
    return "Navigation";
  }

  if (
    ["Help", "QuestionOutline", "Warning", "WarningCircle", "WarningCircleFilled", "Error", "ErrorAlt"].includes(
      name,
    ) ||
    name.includes("Info")
  ) {
    return "Information";
  }

  // Default category
  return "Misc";
};

// Description for each category
const categoryDescriptions: Record<string, string> = {
  Misc: "杂项图标",
  Special: "具有唯一名称的特殊图标",
  "AI/ML": "与人工智能和机器学习相关的图标",
  Brand: "与品牌/公司相关的图标",
  "Labeling Tools": "用于交互和编辑的工具相关图标",
  "Labeling Actions": "标注过程中执行的操作相关图标",
  Comments: "评论和反馈图标",
  Relations: "表示不同类型关系的图标",
  Properties: "属性和特性图标",
  Feedback: "代表用户反馈的图标（点赞/点踩等）",
  "Check & Cross": "用于表示成功、完成或拒绝的图标",
  "Audio & Video": "与音频和视频控制及音量相关的图标",
  Stars: "用于评分和收藏的星形图标",
  Folders: "用于文件夹和项目管理的图标",
  "Content & Documents": "用于文件和内容管理的图标",
  "Calendar & Time": "用于日历和时间的图标",
  Navigation: "用于导航和方向指示的图标",
  Information: "用于信息、警告、错误和帮助的图标",
  Animated: "动画图标",
};

// Component for a single icon
const IconItem = ({ name, Icon }: { name: string; Icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }) => {
  const fileName = getFileNameFromIcon(name);

  return (
    <div
      className="icon-item cursor-pointer flex flex-col items-center p-4 border border-neutral-border rounded-small transition-all duration-200"
      onClick={() => {
        navigator.clipboard.writeText(name);
      }}
      title={`点击复制: ${name}`}
    >
      <div className="icon-preview flex items-center justify-center h-10 w-10 mb-2">
        {React.createElement(Icon, {
          width: 24,
          height: 24,
        })}
      </div>
      <div className="icon-name text-xs font-bold text-center text-neutral-content-subtle break-word mb-1">{name}</div>
      <div className="icon-file-name text-10 text-neutral-content-subtle break-word text-center">{fileName}</div>
    </div>
  );
};

// Create a component to display a grid of all icons
const IconCatalog = () => {
  const [searchTerm, setSearchTerm] = useState("");

  // Get all icons from the imported icons
  const iconEntries = Object.entries(Icons);

  // Filter icons based on search term (component name or file name)
  const filteredIcons = iconEntries.filter(([name]) => {
    const fileName = getFileNameFromIcon(name);
    return (
      name.toLowerCase().includes(searchTerm.toLowerCase()) || fileName.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="icon-catalog p-8 flex flex-col gap-4">
      <div className="search-container">
        <input
          type="text"
          placeholder="按名称或文件名搜索图标..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="p-2 rounded border border-neutral-border bg-neutral-background text-neutral-content focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-focus-outline w-full text-sm mb-4"
        />
      </div>

      <div className="icons-grid grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-5">
        {filteredIcons.map(([name, Icon]) => {
          // Don't render exports that aren't components
          if (typeof Icon !== "function" && typeof Icon !== "object") return null;

          return <IconItem key={name} name={name} Icon={Icon as React.ComponentType<React.SVGProps<SVGSVGElement>>} />;
        })}
      </div>
      {filteredIcons.length === 0 && (
        <div className="text-center my-10 text-neutral-content-subtle">未找到匹配"{searchTerm}"的图标</div>
      )}
    </div>
  );
};

// Component to display icons grouped by category
const IconCatalogByCategory = () => {
  const [searchTerm, setSearchTerm] = useState("");

  // Get all icons from the imported icons
  const iconEntries = Object.entries(Icons);

  // Group icons by category
  const categorizedIcons: Record<string, Array<[string, unknown]>> = Object.keys(categoryDescriptions).reduce(
    (acc, category) => {
      acc[category] = [];
      return acc;
    },
    {} as Record<string, Array<[string, unknown]>>,
  );

  iconEntries.forEach((entry) => {
    const [name, Icon] = entry;
    if (typeof Icon !== "object" && typeof Icon !== "function") return;

    const category = getIconCategory(name);
    if (!categorizedIcons[category]) {
      categorizedIcons[category] = [];
    }

    categorizedIcons[category].push(entry);
  });

  // Filter categories and icons based on search term
  const filteredCategories = Object.entries(categorizedIcons)
    .map(([category, icons]) => {
      const filteredIcons = icons.filter(([name]) => {
        const fileName = getFileNameFromIcon(name);
        return (
          name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          category.toLowerCase().includes(searchTerm.toLowerCase())
        );
      });

      return { category, icons: filteredIcons };
    })
    .filter(({ icons }) => icons.length > 0);

  return (
    <div className="icon-catalog-by-category p-8 flex flex-col gap-4">
      <div className="search-container mb-5">
        <input
          type="text"
          placeholder="按名称、文件名或类别搜索图标..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="p-2 rounded border border-neutral-border bg-neutral-background text-neutral-content focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-focus-outline w-full text-sm mb-4"
        />
      </div>

      {filteredCategories.map(({ category, icons }) => (
        <div key={category} className="category-section mb-10">
          <h2 className="text-lg font-bold mb-2 pb-2 border-b border-neutral-border">
            {category} ({icons.length})
          </h2>
          <p className="text-sm mb-4 text-neutral-content-subtle">
            {categoryDescriptions[category] || "Icons in this category"}
          </p>

          <div className="icons-grid grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-5">
            {icons.map(([name, Icon]) => (
              <IconItem key={name} name={name} Icon={Icon as React.ComponentType<React.SVGProps<SVGSVGElement>>} />
            ))}
          </div>
        </div>
      ))}

      {filteredCategories.length === 0 && (
        <div className="text-center my-10 text-neutral-content-subtle">未找到匹配"{searchTerm}"的图标</div>
      )}
    </div>
  );
};

const meta: Meta = {
  title: "UI/图标",
  tags: ["!autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "系统中所有可用图标的目录。点击任何图标可复制其组件名称。每个图标下方显示文件名。",
      },
    },
  },
}

export default meta;

export const AllIcons = {
  render: () => <IconCatalog />,
  name: "所有图标",
  parameters: {
    docs: {
      description: {
        story: "所有图标以网格形式显示，可按名称或文件名搜索。",
      },
    },
  },
}

export const CategorizedIcons = {
  render: () => <IconCatalogByCategory />,
  name: "分类图标",
  parameters: {
    docs: {
      description: {
        story: "图标按类别分组，便于查找相关图标。",
      },
    },
  },
};
