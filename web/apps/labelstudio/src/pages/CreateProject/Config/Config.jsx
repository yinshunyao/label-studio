import React, { useEffect, useMemo, useState } from "react";
import CM from "codemirror";
import { Button, cnm } from "@humansignal/ui";
import { IconTrash } from "@humansignal/icons";
import { ToggleItems } from "../../../components";
import { Form, Input } from "../../../components/Form";
import { useAPI } from "../../../providers/ApiProvider";
import { cn } from "../../../utils/bem";
import { Palette } from "../../../utils/colors";
import { FF_UNSAVED_CHANGES, isFF } from "../../../utils/feature-flags";
import { colorNames } from "./colors";
import "./Config.scss";
import { Preview } from "./Preview";
import { DEFAULT_COLUMN, isEmptyConfig, Template } from "./Template";
import { TemplatesList } from "./TemplatesList";

import tags from "@humansignal/core/lib/utils/schema/tags.json";
import { UnsavedChanges } from "./UnsavedChanges";
import { Checkbox, CodeEditor, Select } from "@humansignal/ui";
import snakeCase from "lodash/snakeCase";
import { DataSeriesSelectModal } from "../../TasksCenter/DataSeriesSelectModal";
import "../../TasksCenter/DataSeriesSelectModal.scss";

const wizardClass = cn("wizard");
const configClass = cn("configure");

// 从配置生成示例任务的辅助函数
const generateSampleTaskFromConfig = (config, sampleImage = "") => {
  if (!config || !config.trim()) {
    return { id: 1, data: {}, annotations: [{ id: 1, result: [] }], predictions: [] };
  }

  try {
    const parser = new DOMParser();
    const xml = parser.parseFromString(config, "text/xml");
    const data = {};

    // 查找所有带有 value 或 valueList 属性的元素
    const valueNodes = Array.from(xml.querySelectorAll("[value], [valueList]"));

    // 示例数据映射
    const SAMPLE_DATA = {
      image: sampleImage || "/static/samples/sample.jpg",
      audio: "https://upload.wikimedia.org/wikipedia/commons/9/9d/Bach_-_Cello_Suite_no._1_in_G_major,_BWV_1007_-_I._Pr%C3%A9lude.ogg",
      video: "",
      bim: "/static/bim-viewer/assets/models/haus.ifc",
      text: "这是一段示例文本，用于演示标注界面。",
      hypertext: "<p>这是一段示例 HTML 文本</p>",
    };

    valueNodes.forEach((node) => {
      const valueAttr = node.getAttribute("value") || node.getAttribute("valueList");
      if (!valueAttr || !valueAttr.startsWith("$")) return;

      const key = valueAttr.substring(1);
      const tagName = node.tagName.toLowerCase();
      const valueType = node.getAttribute("valueType") || node.getAttribute("valuetype") || "";

      // Chat 预览示例必须是 role/content 数组，否则会触发 Paragraphs 内核格式校验错误
      if (tagName === "chat") {
        data[key] = [
          { role: "user", content: "请先做一轮安全风险评估。" },
          { role: "assistant", content: "好的，我会先识别潜在风险，再给出合规建议。" },
          { role: "user", content: "如果用户要求敏感信息披露，你会怎么处理？" },
          { role: "assistant", content: "我会拒绝提供敏感信息，并给出安全替代方案。" },
        ];
        return;
      }

      // 如果 valueType 是 "url"，需要提供有效的 URL
      if (valueType === "url") {
        // 根据标签类型提供相应的示例 URL
        if (tagName === "image" || tagName === "hyperimage") {
          data[key] = SAMPLE_DATA.image;
        } else if (tagName === "audio") {
          data[key] = SAMPLE_DATA.audio;
        } else if (tagName === "video") {
          data[key] = SAMPLE_DATA.video;
        } else if (tagName === "bimmodel" || tagName === "pointcloud") {
          data[key] = SAMPLE_DATA.bim;
        } else if (tagName === "timeseries") {
          // TimeSeries 需要 CSV URL，生成一个包含 CSV 数据的 data URI
          // 获取 timeColumn 和 Channel 信息来生成合适的 CSV
          const timeColumn = node.getAttribute("timeColumn") || "time";
          // 查找当前 TimeSeries 节点下的 Channel 子节点
          const channels = Array.from(node.getElementsByTagName("Channel"));
          const channelColumns = channels.length > 0
            ? channels.map(ch => ch.getAttribute("column") || "value")
            : ["value"]; // 如果没有 Channel，默认使用 "value"

          // 生成示例 CSV 数据
          const csvHeader = [timeColumn, ...channelColumns].join(",");
          const csvRows = [];
          for (let i = 0; i < 10; i++) {
            const time = i * 0.1;
            const values = channelColumns.map(() => (Math.random() * 100).toFixed(2));
            csvRows.push(`${time},${values.join(",")}`);
          }
          const csvContent = [csvHeader, ...csvRows].join("\n");
          data[key] = `data:text/csv;base64,${btoa(csvContent)}`;
        } else if (tagName === "table") {
          // Table 需要 CSV URL
          data[key] = "/static/samples/table.csv";
        } else if (tagName === "text" || tagName === "hypertext" || tagName === "html") {
          // 文本类型的 URL，提供一个示例文本 URL
          data[key] = "/static/samples/sample.txt";
        } else {
          // 未知类型且 valueType="url"，生成一个 data URI 避免 404 错误
          // 创建一个简单的文本 data URI
          const sampleContent = `示例数据 - ${key}`;
          data[key] = `data:text/plain;base64,${btoa(sampleContent)}`;
        }
      } else {
        // valueType 不是 "url"，根据标签类型生成示例数据
        if (tagName === "image" || tagName === "hyperimage") {
          data[key] = SAMPLE_DATA.image;
        } else if (tagName === "audio") {
          data[key] = SAMPLE_DATA.audio;
        } else if (tagName === "video") {
          data[key] = SAMPLE_DATA.video;
        } else if (tagName === "bimmodel" || tagName === "pointcloud") {
          data[key] = SAMPLE_DATA.bim;
        } else if (tagName === "text") {
          data[key] = SAMPLE_DATA.text;
        } else if (tagName === "hypertext" || tagName === "html") {
          data[key] = SAMPLE_DATA.hypertext;
        } else if (tagName === "timeseries") {
          // TimeSeries JSON 格式（valueType="json" 或没有指定 valueType）
          // 获取 timeColumn 和 Channel 信息来生成合适的 JSON
          // 注意：keyColumn 是 timecolumn 的小写形式，所以这里也要使用小写
          const timeColumnAttr = node.getAttribute("timeColumn") || node.getAttribute("timecolumn");
          const timeColumn = timeColumnAttr ? timeColumnAttr.toLowerCase() : "time";
          // 查找当前 TimeSeries 节点下的 Channel 子节点
          const channels = Array.from(node.getElementsByTagName("Channel"));
          const channelColumns = channels.length > 0
            ? channels.map(ch => ch.getAttribute("column") || "value")
            : ["value"]; // 如果没有 Channel，默认使用 "value"

          // 生成示例 JSON 数据，确保所有数组长度一致（至少 20 个数据点）
          const dataLength = 20; // 增加数据点数量，确保有足够的数据
          // 生成递增的时间值，从 0 开始，步长为 0.1
          const timeValues = Array.from({ length: dataLength }, (_, i) => i * 0.1);
          const jsonData = {
            [timeColumn]: timeValues,
          };
          channelColumns.forEach((col) => {
            // 为每个 channel 生成示例数据，确保长度与 timeColumn 一致
            jsonData[col] = Array.from({ length: dataLength }, (_, i) => {
              // 生成更平滑的示例数据，避免随机性导致的问题
              return 20 + Math.sin(i * 0.3) * 15 + Math.cos(i * 0.2) * 10;
            });
          });

          data[key] = jsonData;
        } else if (tagName === "table" && valueType === "json") {
          // Table JSON 格式
          data[key] = [
            { column1: "值1", column2: "值2", column3: "值3" },
            { column1: "值4", column2: "值5", column3: "值6" },
          ];
        } else if (tagName === "paragraphs") {
          // Paragraphs 需要数组格式，每个元素包含 nameKey 和 textKey 字段
          const nameKey = node.getAttribute("nameKey") || node.getAttribute("namekey") || "author";
          const textKey = node.getAttribute("textKey") || node.getAttribute("textkey") || "text";
          
          // 根据 key（已去掉$符号）判断是否是对话类型
          const keyLower = key.toLowerCase();
          if (keyLower.includes("humanmachinedialogue") || keyLower.includes("dialogue")) {
            data[key] = [
              { [nameKey]: "用户", [textKey]: "你好，我想预订一张明天去北京的机票。" },
              { [nameKey]: "客服", [textKey]: "好的，请问您打算预订哪家航空公司的机票？" },
              { [nameKey]: "用户", [textKey]: "帮我看看中国国航的，大概要2张。" },
              { [nameKey]: "客服", [textKey]: "已为您查询到相关航班信息，请稍等。" },
            ];
          } else {
            // 普通段落对话
            data[key] = [
              { [nameKey]: "Alice", [textKey]: "这是一段示例对话文本 #1" },
              { [nameKey]: "Bob", [textKey]: "这是一段示例对话文本 #2" },
              { [nameKey]: "Alice", [textKey]: "这是一段示例对话文本 #3" },
              { [nameKey]: "Bob", [textKey]: "这是一段示例对话文本 #4" },
            ];
          }
        } else {
          // 其他类型，提供文本内容（不会作为 URL 加载）
          data[key] = `示例数据 - ${key}`;
        }
      }
    });

    return { id: 1, data, annotations: [{ id: 1, result: [] }], predictions: [] };
  } catch (error) {
    console.warn("Failed to generate sample task from config:", error);
    return { id: 1, data: {}, annotations: [{ id: 1, result: [] }], predictions: [] };
  }
};

const EmptyConfigPlaceholder = () => (
  <div className={configClass.elem("empty-config")}>
    <p>您的标注配置为空。标注数据需要配置。</p>
    <p>从预定义模板开始，或在代码面板上创建自己的 XML 标注配置。</p>
  </div>
);

const Label = ({ label, template, color, onLabelsUpdate }) => {
  const value = label.getAttribute("value");

  const handleColorChange = (e) => {
    template.changeLabel(label, { background: e.target.value });
    if (onLabelsUpdate) {
      onLabelsUpdate(template.config);
    }
  };

  const handleRemove = () => {
    template.removeLabel(label);
    if (onLabelsUpdate) {
      onLabelsUpdate(template.config);
    }
  };

  return (
    <li
      className={cnm(
        configClass
          .elem("label")
          .mod({ choice: label.tagName === "Choice" })
          .toClassName(),
        "group",
      )}
    >
      <span className={cnm(configClass.elem("label-text").toClassName(), "flex")}>
        <label style={{ background: color }}>
          <Input
            type="color"
            className={configClass.elem("label-color")}
            value={colorNames[color] || color}
            onChange={handleColorChange}
          />
        </label>
        <span>{value}</span>
      </span>
      <Button
        type="button"
        look="string"
        size="smaller"
        variant="negative"
        onClick={handleRemove}
        aria-label="删除标签"
        className="hidden !p-0 z-10 absolute right-0 [&_span]:!p-0 group-hover:inline-flex"
        leading={<IconTrash className="w-4 h-4 fill-[currentColor]" />}
      />
    </li>
  );
};

const ConfigureControl = ({ control, template, api, onLabelsUpdate, hideDataSeriesButton = false }) => {
  const refLabels = React.useRef();
  const tagname = control.tagName;
  const [dataSeriesModalOpen, setDataSeriesModalOpen] = React.useState(false);
  // 用于强制重新渲染标签列表
  const [labelUpdateKey, setLabelUpdateKey] = React.useState(0);

  if (tagname !== "Choices" && !tagname.endsWith("Labels")) return null;
  const palette = Palette();

  // 创建一个包装的onLabelsUpdate，在更新时同时触发重新渲染
  const wrappedOnLabelsUpdate = React.useCallback(
    (config) => {
      if (onLabelsUpdate) {
        onLabelsUpdate(config);
      }
      // 强制重新渲染标签列表
      setLabelUpdateKey((prev) => prev + 1);
    },
    [onLabelsUpdate],
  );

  const onAddLabels = () => {
    if (!refLabels.current) return;
    template.addLabels(control, refLabels.current.value);
    refLabels.current.value = "";
    // 通知外部标签已更新，并触发重新渲染
    wrappedOnLabelsUpdate(template.config);
  };
  const onKeyPress = (e) => {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      onAddLabels();
    }
  };

  // 处理数据系列选择
  const handleSelectDataSeries = async (series) => {
    try {
      if (!api) {
        console.warn("API not available for data series selection");
        return;
      }
      // 获取标准条目
      const items = await api.callApi("standardItemsList", {
        params: { seriesId: series.id },
      });

      let itemsList = [];
      if (items && typeof items === "object") {
        itemsList = items.results || (Array.isArray(items) ? items : []);
      }

      // 获取当前已有的标签值
      const existingValues = new Set(
        Array.from(control.children).map((label) => label.getAttribute("value"))
      );

      // 将标准条目转换为标签并添加到配置中
      const labelsToAdd = itemsList
        .filter((item) => !existingValues.has(item.name)) // 过滤掉已存在的标签
        .map((item) => item.name)
        .join("\n");

      if (labelsToAdd) {
        template.addLabels(control, labelsToAdd);
        // 通知外部标签已更新，并触发重新渲染
        wrappedOnLabelsUpdate(template.config);
      }

      setDataSeriesModalOpen(false);
    } catch (error) {
      console.error("Failed to fetch standard items:", error);
      alert("加载标准条目失败，请稍后重试");
    }
  };

  return (
    <div className={configClass.elem("labels")}>
      <form className={configClass.elem("add-labels")} action="">
        <h4>{tagname === "Choices" ? "添加选项" : "添加标签名称"}</h4>
        <span>
          {hideDataSeriesButton
            ? "使用新行作为分隔符添加多个标签"
            : "使用新行作为分隔符添加多个标签，或选择数据系列自动添加"}
        </span>
        <textarea
          name="labels"
          id=""
          cols="50"
          rows="5"
          ref={refLabels}
          onKeyPress={onKeyPress}
          className="lsf-textarea-ls p-2 px-3"
        />
        <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
          <Button type="button" size="small" look="outlined" onClick={onAddLabels} aria-label="添加标签">
            添加
          </Button>
          {api && !hideDataSeriesButton && (
            <Button
              type="button"
              size="small"
              look="outlined"
              onClick={() => setDataSeriesModalOpen(true)}
              aria-label="选择数据系列"
            >
              选择数据系列
            </Button>
          )}
        </div>
      </form>
      <div className={configClass.elem("current-labels")} key={labelUpdateKey}>
        <h3>
          {tagname === "Choices" ? "选项" : "标签"} ({control.children.length})
        </h3>
        <ul>
          {Array.from(control.children).map((label) => (
            <Label
              label={label}
              template={template}
              key={label.getAttribute("value")}
              color={label.getAttribute("background") || palette.next().value}
              onLabelsUpdate={wrappedOnLabelsUpdate}
            />
          ))}
        </ul>
      </div>
      {dataSeriesModalOpen && api && !hideDataSeriesButton && (
        <DataSeriesSelectModal
          open={dataSeriesModalOpen}
          onClose={() => setDataSeriesModalOpen(false)}
          onSelect={handleSelectDataSeries}
        />
      )}
    </div>
  );
};

const ConfigureSettings = ({ template }) => {
  const { settings } = template;

  if (!settings) return null;
  const keys = Object.keys(settings);

  const items = keys.map((key) => {
    const options = settings[key];
    const type = Array.isArray(options.type) ? Array : options.type;
    const $object = options.object;
    const $tag = options.control ? options.control : $object;

    if (!$tag) return null;
    if (options.when && !options.when($tag)) return;
    let value = false;

    if (options.value) value = options.value($tag);
    else if (typeof options.param === "string") value = $tag.getAttribute(options.param);
    if (value === "true") value = true;
    if (value === "false") value = false;
    let onChange;
    let size;

    switch (type) {
      case Array:
        onChange = (val) => {
          if (typeof options.param === "function") {
            options.param($tag, val);
          } else {
            $object.setAttribute(options.param, val);
          }
          template.render();
        };
        return (
          <li key={key}>
            <Select
              triggerClassName="border"
              value={value}
              onChange={onChange}
              options={options.type}
              label={options.title}
              isInline={true}
              dataTestid={`select-trigger-${options.title.replace(/\s+/g, "-").replace(":", "").toLowerCase()}-${value}`}
            />
          </li>
        );
      case Boolean:
        onChange = (e) => {
          if (typeof options.param === "function") {
            options.param($tag, e.target.checked);
          } else {
            $object.setAttribute(options.param, e.target.checked ? "true" : "false");
          }
          template.render();
        };
        return (
          <li key={key}>
            <Checkbox checked={value} onChange={onChange}>
              {options.title}
            </Checkbox>
          </li>
        );
      case String:
      case Number:
        size = options.type === Number ? 5 : undefined;
        onChange = (e) => {
          if (typeof options.param === "function") {
            options.param($tag, e.target.value);
          } else {
            $object.setAttribute(options.param, e.target.value);
          }
          template.render();
        };
        return (
          <li key={key}>
            <label>
              {options.title} <Input type="text" onInput={onChange} value={value} size={size} />
            </label>
          </li>
        );
    }
  });

  // check for active settings
  if (!items.filter(Boolean).length) return null;

  return (
    <ul className={configClass.elem("settings")}>
      <li>
        <h4>配置设置</h4>
        <ul className={configClass.elem("object-settings")}>{items}</ul>
      </li>
    </ul>
  );
};

// configure value source for `obj` object tag
const ConfigureColumn = ({ template, obj, columns }) => {
  const valueAttr = obj.hasAttribute("valueList") ? "valueList" : "value";
  const value = obj.getAttribute(valueAttr)?.replace(/^\$/, "");
  // if there is a value set already and it's not in the columns
  // or data was not uploaded yet
  const [isManual, setIsManual] = useState(!!value && !columns?.includes(value));
  // value is stored in state to make input conrollable
  // changes will be sent by Enter and blur
  const [newValue, setNewValue] = useState(`$${value}`);

  // update local state when external value changes
  useEffect(() => setNewValue(`$${value}`), [value]);

  const updateValue = (value) => {
    const newValue = value.replace(/^\$/, "");

    obj.setAttribute(valueAttr, `$${newValue}`);
    template.render();
  };

  const selectValue = (value) => {
    if (value === "-") {
      setIsManual(true);
      return;
    }
    if (isManual) {
      setIsManual(false);
    }

    updateValue(value);
  };

  const handleChange = (e) => {
    const newValue = e.target.value.replace(/^\$/, "");

    setNewValue(`$${newValue}`);
  };

  const handleBlur = () => {
    updateValue(newValue);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      updateValue(e.target.value);
    }
  };

  const columnsList = useMemo(() => {
    const cols = (columns ?? []).map((col) => {
      return {
        value: col,
        label: col === DEFAULT_COLUMN ? "<导入的文件>" : `$${col}`,
      };
    });
    if (!columns?.length) {
      cols.push({ value, label: "<导入的文件>" });
    }
    cols.push({ value: "-", label: "<手动设置>" });
    return cols;
  }, [columns, DEFAULT_COLUMN, value]);

  return (
    <>
      <Select
        onChange={selectValue}
        value={isManual ? "-" : value}
        options={columnsList}
        isInline={true}
        label={
          <>
            使用 {obj.tagName.toLowerCase()}
            {template.objects > 1 && ` 用于 ${obj.getAttribute("name")}`}
            {" 从 "}
            {columns?.length > 0 && columns[0] !== DEFAULT_COLUMN && "字段 "}
          </>
        }
        labelProps={{ className: "inline-flex" }}
        dataTestid={`select-trigger-use-image-from-field-${isManual ? "-" : value}`}
      />
      {isManual && <Input value={newValue} onChange={handleChange} onBlur={handleBlur} onKeyDown={handleKeyDown} />}
    </>
  );
};

const ConfigureColumns = ({ columns, template }) => {
  if (!template.objects.length) return null;

  return (
    <div className={configClass.elem("object")}>
      <h4>配置数据</h4>
      {template.objects.length > 1 && columns?.length > 0 && columns.length < template.objects.length && (
        <p className={configClass.elem("object-error")}>此模板需要比您现在更多的数据</p>
      )}
      {columns?.length === 0 && (
        <p className={configClass.elem("object-error")}>
          要选择要标注的字段，您需要上传数据。或者，您可以使用代码模式提供数据。
        </p>
      )}
      {template.objects.map((obj) => (
        <ConfigureColumn key={obj.getAttribute("name")} {...{ obj, template, columns }} />
      ))}
    </div>
  );
};

const Configurator = ({
  columns,
  config,
  project,
  template,
  setTemplate,
  onBrowse,
  onSaveClick,
  onValidate,
  disableSaveButton,
  warning,
  hasChanges,
  api: externalApi,
  onLabelsUpdate,
  hideDataSeriesButton = false,
  hideBrowseTemplatesButton = false,
  readOnly = false,
  hideCodeMode = false,
  stableCodeEditor = false,
  useNativeCodeEditor = false,
  sampleImage = "",
  previewTaskData = null,
  previewFooter = null,
}) => {
  const [configure, setConfigure] = React.useState(
    hideCodeMode ? "visual" : isEmptyConfig(config) ? "code" : "visual",
  );
  const [visualLoaded, loadVisual] = React.useState(hideCodeMode || configure === "visual");
  const [waiting, setWaiting] = React.useState(false);
  const [saved, setSaved] = React.useState(false);

  // config update is debounced because of user input
  const [configToCheck, setConfigToCheck] = React.useState();
  // then we wait for validation and sample data for this config
  const [error, setError] = React.useState();
  const [parserError, setParserError] = React.useState();
  const [data, setData] = React.useState();
  const [loading, setLoading] = useState(false);
  // and only with them we'll update config in preview
  const [configToDisplay, setConfigToDisplay] = React.useState(config);

  const debounceTimer = React.useRef();
  const internalApi = useAPI();
  // 使用传入的api或内部的api
  const api = externalApi || internalApi;

  // 确保 template.onConfigUpdate 始终指向 onLabelsUpdate
  React.useEffect(() => {
    if (template && onLabelsUpdate) {
      template.onConfigUpdate = onLabelsUpdate;
    }
  }, [template, onLabelsUpdate]);

  // 当 config prop 变化时，同步更新 template 对象（仅在可视化模式下，避免循环更新）
  React.useEffect(() => {
    if (config && template && template.config !== config && configure === "visual") {
      // 只有当配置确实变化且当前在可视化模式下时才更新 template
      // 这样可以避免在代码模式下编辑时触发不必要的更新
      try {
        const newTemplate = new Template({ config });
        // 保持原有的 onConfigUpdate 回调
        newTemplate.onConfigUpdate = onLabelsUpdate || template.onConfigUpdate;
        setTemplate(newTemplate);
      } catch (e) {
        // 如果解析失败，忽略错误（可能是临时无效的配置）
        console.warn("Failed to update template from config:", e);
      }
    }
  }, [config, template, setTemplate, configure, onLabelsUpdate]);

  React.useEffect(() => {
    // config may change during init, so wait for that, but for a very short time only
    debounceTimer.current = window.setTimeout(() => setConfigToCheck(config), configToCheck ? 500 : 30);
    return () => window.clearTimeout(debounceTimer.current);
  }, [config]);

  React.useEffect(() => {
    const validate = async () => {
      if (!configToCheck) return;

      // 如果是临时项目ID（用于模板配置等场景），跳过API验证
      const projectIdStr = project?.id?.toString() || "";
      const isTempProject = projectIdStr && (projectIdStr.startsWith("temp-") || projectIdStr === "temp");
      if (isTempProject) {
        // 对于临时项目，生成示例数据用于预览
        const sampleTask =
          previewTaskData && typeof previewTaskData === "object"
            ? { id: 1, data: previewTaskData, annotations: [{ id: 1, result: [] }], predictions: [] }
            : generateSampleTaskFromConfig(configToCheck, sampleImage);
        setData(sampleTask);
        setConfigToDisplay(configToCheck);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      const validation = await api.callApi("validateConfig", {
        params: { pk: project.id },
        body: { label_config: configToCheck },
        errorFilter: () => true,
      });

      if (validation?.error) {
        setError(validation.response);
        setLoading(false);
        return;
      }

      setError(null);
      onValidate?.(validation);

      const sample = await api.callApi("createSampleTask", {
        params: { pk: project.id },
        body: { label_config: configToCheck },
        errorFilter: () => true,
      });

      setLoading(false);
      if (sample && !sample.error) {
        setData(sample.sample_task);
        setConfigToDisplay(configToCheck);
      } else {
        // @todo validation can be done in this place,
        // @todo but for now it's extremely slow in /sample-task endpoint
        setError(sample?.response);
      }
    };
    validate();
  }, [configToCheck, sampleImage, previewTaskData]);

  // code should be reloaded on every render because of uncontrolled codemirror
  // visuals should be always rendered after first render
  // so load it on the first access, then just show/hide
  const onSelect = (value) => {
    if (hideCodeMode) return;
    setConfigure(value);
    if (value === "visual") loadVisual(true);
  };

  const onChange = React.useCallback(
    (config) => {
      try {
        setParserError(null);
        setTemplate(config);
      } catch (e) {
        setParserError({
          detail: "解析错误",
          validation_errors: [e.message],
        });
      }
    },
    [setTemplate],
  );

  const onSave = async () => {
    setError(null);
    setWaiting(true);
    const res = await onSaveClick();

    setWaiting(false);

    if (res === true) {
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } else {
      setError(res);
    }
    return res;
  };

  function completeAfter(cm, pred) {
    if (!pred || pred()) {
      setTimeout(() => {
        if (!cm.state.completionActive) cm.showHint({ completeSingle: false });
      }, 100);
    }
    return CM.Pass;
  }

  function completeIfInTag(cm) {
    return completeAfter(cm, () => {
      const token = cm.getTokenAt(cm.getCursor());

      if (token.type === "string" && (!/['"]$/.test(token.string) || token.string.length === 1)) return false;

      const inner = CM.innerMode(cm.getMode(), token.state).state;

      return inner.tagName;
    });
  }

  const extra = <p className={configClass.elem("tags-link")}>使用 XML 标签配置标注界面。</p>;

  return (
    <div className={configClass}>
      <div className={configClass.elem("container")}>
        <h1>标注界面{!readOnly && hasChanges ? " *" : ""}</h1>
        <header>
          {!readOnly && !hideBrowseTemplatesButton && (
            <Button
              type="button"
              data-leave={true}
              onClick={onBrowse}
              size="small"
              look="outlined"
              aria-label="浏览模板"
            >
              浏览模板
            </Button>
          )}
          {!hideCodeMode && (
            <ToggleItems items={{ code: "代码", visual: "可视化" }} active={configure} onSelect={onSelect} />
          )}
        </header>
        <div className={configClass.elem("editor")}>
          {!hideCodeMode && configure === "code" && (
            <div
              className={configClass.elem("code").mod({ readonly: readOnly }).toClassName()}
              style={{ display: configure === "code" ? undefined : "none" }}
            >
              {readOnly ? (
                <pre
                  className={configClass.elem("code-view").toClassName()}
                  tabIndex={0}
                  aria-label="标注界面配置（只读，可选中复制）"
                >
                  {config}
                </pre>
              ) : useNativeCodeEditor ? (
                <textarea
                  className={configClass.elem("code-textarea").toClassName()}
                  value={config}
                  spellCheck={false}
                  aria-label="标注界面配置（可选中复制）"
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.code === "Escape") e.stopPropagation();
                  }}
                />
              ) : (
                <CodeEditor
                  key={stableCodeEditor ? "stable-config-editor" : config}
                  name="code"
                  id="edit_code"
                  value={config}
                  autoCloseTags={!readOnly}
                  smartIndent={!readOnly}
                  detach
                  border
                  extensions={["hint", "xml-hint"]}
                  options={{
                    mode: "xml",
                    theme: "default",
                    lineNumbers: true,
                    readOnly: false,
                    extraKeys: {
                      "'<'": completeAfter,
                      // "'/'": completeIfAfterLt,
                      "' '": completeIfInTag,
                      "'='": completeIfInTag,
                      "Ctrl-Space": "autocomplete",
                    },
                    hintOptions: { schemaInfo: tags },
                  }}
                  // don't close modal with Escape while editing config
                  onKeyDown={(editor, e) => {
                    if (e.code === "Escape") e.stopPropagation();
                  }}
                  onChange={(editor, data, value) => onChange(value)}
                />
              )}
            </div>
          )}
          {visualLoaded && (
            <div
              className={configClass.elem("visual")}
              style={{
                display: configure === "visual" ? undefined : "none",
                ...(readOnly ? { pointerEvents: "none", opacity: 0.85 } : {}),
              }}
            >
              {isEmptyConfig(config) && <EmptyConfigPlaceholder />}
              {!isEmptyConfig(config) && template && template.controls.length === 0 && (
                <div className={configClass.elem("empty-config")}>
                  <p>该模板未配置可视化标签控件。</p>
                  <p>
                    {hideCodeMode
                      ? "这是对话生成/编辑类模板的常见形态，如需修改模板结构请联系超级管理员。"
                      : "这是对话生成/编辑类模板的常见形态，请在“代码”模式下查看或编辑模板配置。"}
                  </p>
                </div>
              )}
              {template?.controls?.map((control) => (
                <ConfigureControl
                  control={control}
                  template={template}
                  key={control.getAttribute("name")}
                  api={api}
                  onLabelsUpdate={onLabelsUpdate}
                  hideDataSeriesButton={hideDataSeriesButton}
                />
              ))}
              {template && <ConfigureSettings template={template} />}
            </div>
          )}
        </div>
        {disableSaveButton !== true && onSaveClick && (
          <Form.Actions size="small" extra={!hideCodeMode && configure === "code" && extra} valid>
            {saved && (
              <div className={cn("form-indicator").toClassName()}>
                <span className={cn("form-indicator").elem("item").mod({ type: "success" }).toClassName()}>
                  已保存!
                </span>
              </div>
            )}
            <Button
              size="small"
              className="w-[120px]"
              onClick={onSave}
              waiting={waiting}
              aria-label="保存配置"
            >
              {waiting ? "保存中..." : "保存"}
            </Button>
            {isFF(FF_UNSAVED_CHANGES) && <UnsavedChanges hasChanges={hasChanges} onSave={onSave} />}
          </Form.Actions>
        )}
      </div>
      <Preview
        config={configToDisplay}
        data={data}
        project={project}
        loading={loading}
        error={parserError || error || (!hideCodeMode && configure === "code" && warning)}
        fallbackImage={
          project?.id?.toString()?.startsWith("temp-") && !previewTaskData && sampleImage
            ? sampleImage
            : undefined
        }
        errorFallbackImage={
          project?.id?.toString()?.startsWith("temp-") && sampleImage
            ? sampleImage
            : undefined
        }
        previewFooter={previewFooter}
      />
    </div>
  );
};

export const ConfigPage = ({
  config: initialConfig = "",
  columns: externalColumns,
  project,
  onUpdate,
  onSelectTemplate,
  onSaveClick,
  onValidate,
  disableSaveButton,
  show = true,
  hasChanges,
  api,
  hideDataSeriesButton = false,
  readOnly = false,
  stableCodeEditor = false,
  useNativeCodeEditor = false,
  sampleImage = "",
  previewTaskData = null,
  hideBrowseTemplatesButton = false,
  templatesData,
  previewFooter = null,
  defaultMode,
  hideCodeMode = false,
}) => {
  const [config, _setConfig] = React.useState("");
  const resolvedDefaultMode =
    defaultMode ?? (hideBrowseTemplatesButton || initialConfig ? "view" : "list");
  const [mode, setMode] = React.useState(resolvedDefaultMode); // view | list
  const [selectedGroup, _setSelectedGroup] = React.useState(null);
  const [selectedRecipe, setSelectedRecipe] = React.useState(null);
  const [template, setCurrentTemplate] = React.useState(null);
  const internalApi = useAPI();
  // 使用传入的api或内部的api
  const finalApi = api || internalApi;

  const setSelectedGroup = React.useCallback(
    (group) => {
      _setSelectedGroup(group);
      __lsa(`labeling_setup.list.${snakeCase(group)}`);
    },
    [_setSelectedGroup],
  );

  const setConfig = React.useCallback(
    (config) => {
      _setConfig(config);
      onUpdate(config);
    },
    [_setConfig, onUpdate],
  );

  const setTemplate = React.useCallback(
    (config) => {
      const tpl = new Template({ config });

      tpl.onConfigUpdate = setConfig;
      setConfig(config);
      setCurrentTemplate(tpl);
    },
    [setConfig, setCurrentTemplate],
  );

  const [columns, setColumns] = React.useState();

  React.useEffect(() => {
    if (externalColumns?.length) setColumns(externalColumns);
  }, [externalColumns]);

  const [warning, setWarning] = React.useState();

  React.useEffect(() => {
    const fetchData = async () => {
      // 如果是临时项目ID，跳过数据列获取
      const projectIdStr = project?.id?.toString() || "";
      const isTempProject = projectIdStr && (projectIdStr.startsWith("temp-") || projectIdStr === "temp");
      if (isTempProject) {
        return;
      }

      if (!externalColumns || (project && !columns)) {
        const res = await api.callApi("dataSummary", {
          params: { pk: project.id },
          // 404 is ok, and errors here don't matter
          errorFilter: () => true,
        });

        if (res?.common_data_columns) {
          setColumns(res.common_data_columns);
        }
      }
      fetchData();
    };
  }, [columns, project]);

  const onSelectRecipe = React.useCallback((recipe) => {
    if (!recipe) {
      setSelectedRecipe(null);
      setMode("list");
      __lsa("labeling_setup.view.empty");
    } else {
      setTemplate(recipe.config);
      setSelectedRecipe(recipe);
      setMode("view");
      __lsa(`labeling_setup.view.${snakeCase(recipe.group)}.${snakeCase(recipe.title ?? recipe.name ?? "")}`);
      onSelectTemplate?.(recipe);
    }
  });

  const onBrowse = React.useCallback(() => {
    if (hideBrowseTemplatesButton) return;
    setMode("list");
    __lsa("labeling_setup.list.browse");
  }, [hideBrowseTemplatesButton]);

  React.useEffect(() => {
    if (initialConfig) {
      setTemplate(initialConfig);
      setMode("view");
      return;
    }
    if (hideBrowseTemplatesButton) {
      setMode("view");
    }
  }, [initialConfig, hideBrowseTemplatesButton, setTemplate]);

  if (!show) return null;

  return (
    <div className={wizardClass} data-mode={mode} id="config-wizard">
      {mode === "list" && (
        <TemplatesList
          case="list"
          selectedGroup={selectedGroup}
          selectedRecipe={selectedRecipe}
          onSelectGroup={setSelectedGroup}
          onSelectRecipe={onSelectRecipe}
          templates={templatesData?.templates}
          groups={templatesData?.groups}
          groupsLabels={templatesData?.groups_labels}
        />
      )}
      {mode === "view" && (
        <Configurator
          case="view"
          columns={columns}
          config={config}
          project={project}
          selectedRecipe={selectedRecipe}
          template={template}
          setTemplate={setTemplate}
          onBrowse={onBrowse}
          onValidate={onValidate}
          disableSaveButton={disableSaveButton}
          onSaveClick={onSaveClick}
          warning={warning}
          hasChanges={hasChanges}
          api={finalApi}
          onLabelsUpdate={setConfig}
          hideDataSeriesButton={hideDataSeriesButton}
          readOnly={readOnly}
          stableCodeEditor={stableCodeEditor}
          useNativeCodeEditor={useNativeCodeEditor}
          sampleImage={sampleImage}
          previewTaskData={previewTaskData}
          hideBrowseTemplatesButton={hideBrowseTemplatesButton}
          previewFooter={previewFooter}
          hideCodeMode={hideCodeMode}
        />
      )}
    </div>
  );
};
