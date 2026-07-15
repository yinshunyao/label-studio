import { useEffect, useRef, useState } from "react";
import { useHistory } from "react-router";
import { Button } from "@humansignal/ui";
import { Form, Input } from "../../components/Form";
import { Modal } from "../../components/Modal/Modal";
import { Space } from "../../components/Space/Space";
import { useAPI } from "../../providers/ApiProvider";
import { useFixedLocation, useParams } from "../../providers/RoutesProvider";
import { cn } from "../../utils/bem";
import { isDefined } from "../../utils/helpers";
import "./ExportPage.scss";

// const formats = {
//   json: 'JSON',
//   csv: 'CSV',
// };

const downloadFile = (blob, filename) => {
  const link = document.createElement("a");

  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
};

const wait = () => new Promise((resolve) => setTimeout(resolve, 5000));

const FORMAT_TITLE_ZH_BY_NAME = {
  JSON: "JSON",
  JSON_MIN: "JSON-MIN",
  CSV: "CSV",
  TSV: "TSV",
  COCO: "COCO",
  COCO_WITH_IMAGES: "COCO（含图片）",
  YOLO: "YOLO",
  YOLO_WITH_IMAGES: "YOLO（含图片）",
  YOLO_OBB: "YOLOv8 OBB",
  YOLO_OBB_WITH_IMAGES: "YOLOv8 OBB（含图片）",
  CONLL2003: "CONLL2003",
  VOC: "Pascal VOC XML",
  BRUSH_TO_NUMPY: "画刷标注转 NumPy",
  BRUSH_TO_PNG: "画刷标注转 PNG",
  BRUSH_TO_COCO: "画刷标注转 COCO",
  ASR_MANIFEST: "ASR 清单",
  JSONL: "JSON Lines（一行一条任务）",
  MD: "Markdown 文件（含附件）",
};

const FORMAT_DESCRIPTION_ZH_BY_NAME = {
  JSON: "原始 JSON 格式，数据和标注保存在同一个 JSON 文件中。适用于导出完整数据集。",
  JSON_MIN: '仅导出标注相关字段（如 "from_name"、"to_name"），用于只导出数据集标注结果。',
  CSV: '以逗号分隔值保存结果，列名由 "from_name" 和 "to_name" 对应字段确定。',
  TSV: '以制表符分隔的表格文件保存结果，列名由 "from_name" 和 "to_name" 对应字段确定。',
  COCO: "常用的 COCO 数据集格式，适用于目标检测与图像分割（多边形、矩形）任务。",
  COCO_WITH_IMAGES: "COCO 格式，并同时下载图片资源。",
  YOLO: "每张图片对应一个 TXT 标注文件，包含类别、坐标、高度和宽度等信息。",
  YOLO_WITH_IMAGES: "YOLO 格式，并同时下载图片资源。",
  YOLO_OBB: "YOLO OBB 旋转框格式，使用四个角点（0-1 归一化坐标）描述目标，可导出旋转目标。",
  YOLO_OBB_WITH_IMAGES: "YOLOv8 OBB 格式，并同时下载图片资源。",
  CONLL2003: "用于 CoNLL-2003 命名实体识别任务的常用导出格式。",
  VOC: "常用的 Pascal VOC XML 格式，适用于目标检测与多边形图像分割任务。",
  BRUSH_TO_NUMPY: "将画刷标注导出为 NumPy 二维数组，每个标签输出为一张图像。",
  BRUSH_TO_PNG: "将画刷标注导出为 PNG 图像，每个标签输出为一张图像。",
  BRUSH_TO_COCO: "将画刷标注导出为 COCO 分割格式（RLE 掩码转换为 COCO 多边形）。",
  ASR_MANIFEST: "将语音转写标注导出为 NVIDIA NeMo 模型使用的 JSON Manifest 格式。",
  JSONL: "UTF-8 JSON Lines：每一行是一条任务的完整 JSON 对象，便于质量评测直接读取。",
  MD: "将每条样本导出为 Markdown 文件，并将正文引用的图片等附件一并打入 zip 压缩包。",
};

const TAG_ZH_BY_VALUE = {
  "image segmentation": "图像分割",
  "object detection": "目标检测",
  keypoints: "关键点",
  "sequence labeling": "序列标注",
  "text tagging": "文本标注",
  "named entity recognition": "命名实体识别",
  "speech recognition": "语音识别",
  "brush annotations": "画刷标注",
};

const localizeFormat = (format) => {
  return {
    title: FORMAT_TITLE_ZH_BY_NAME[format.name] ?? format.title,
    description: FORMAT_DESCRIPTION_ZH_BY_NAME[format.name] ?? format.description,
    tags: format.tags?.map?.((tag) => TAG_ZH_BY_VALUE[tag] ?? tag),
  };
};

export const ExportPage = () => {
  const history = useHistory();
  const location = useFixedLocation();
  const pageParams = useParams();
  const api = useAPI();

  const [previousExports, setPreviousExports] = useState([]);
  const [downloading, setDownloading] = useState(false);
  const [downloadingMessage, setDownloadingMessage] = useState(false);
  const [availableFormats, setAvailableFormats] = useState([]);
  const [currentFormat, setCurrentFormat] = useState("JSON");

  /** @type {import('react').RefObject<Form>} */
  const form = useRef();

  const proceedExport = async () => {
    setDownloading(true);

    const message = setTimeout(() => {
      setDownloadingMessage(true);
    }, 1000);

    const params = form.current.assembleFormData({
      asJSON: true,
      full: true,
      booleansAsNumbers: true,
    });

    const response = await api.callApi("exportRaw", {
      params: {
        pk: pageParams.id,
        ...params,
      },
    });

    if (response.ok) {
      const blob = await response.blob();

      downloadFile(blob, response.headers.get("filename"));
    } else {
      api.handleError(response);
    }

    setDownloading(false);
    setDownloadingMessage(false);
    clearTimeout(message);
  };

  useEffect(() => {
    if (isDefined(pageParams.id)) {
      api
        .callApi("previousExports", {
          params: {
            pk: pageParams.id,
          },
        })
        .then(({ export_files }) => {
          setPreviousExports(export_files.slice(0, 1));
        });

      api
        .callApi("exportFormats", {
          params: {
            pk: pageParams.id,
          },
        })
        .then((formats) => {
          setAvailableFormats(formats);
          setCurrentFormat(formats[0]?.name);
        });
    }
  }, [pageParams]);

  return (
    <Modal
      onHide={() => {
        const path = location.pathname.replace(ExportPage.path, "");
        const search = location.search;

        history.replace(`${path}${search !== "?" ? search : ""}`);
      }}
      title="导出数据"
      style={{ width: 720 }}
      closeOnClickOutside={false}
      allowClose={!downloading}
      // footer="Read more about supported export formats in the Documentation."
      visible
    >
      <div className={cn("export-page").toClassName()}>
        <FormatInfo
          availableFormats={availableFormats}
          selected={currentFormat}
          onClick={(format) => setCurrentFormat(format.name)}
        />

        <Form ref={form}>
          <Input type="hidden" name="exportType" value={currentFormat} />
        </Form>

        <div className={cn("export-page").elem("footer").toClassName()}>
          <Space style={{ width: "100%" }} spread>
            <div className={cn("export-page").elem("recent").toClassName()}>{/* {exportHistory} */}</div>
            <div className={cn("export-page").elem("actions").toClassName()}>
              <Space>
                {downloadingMessage && "文件正在准备中，可能需要一些时间。"}
                <Button className="w-[135px]" onClick={proceedExport} waiting={downloading} aria-label="Export data">
                  导出
                </Button>
              </Space>
            </div>
          </Space>
        </div>
      </div>
    </Modal>
  );
};

const FormatInfo = ({ availableFormats, selected, onClick }) => {
  return (
    <div className={cn("formats").toClassName()}>
      <div className={cn("formats").elem("info").toClassName()}>您可以以下列格式之一导出数据集：</div>
      <div className={cn("formats").elem("list").toClassName()}>
        {availableFormats.map((format) => {
          const localized = localizeFormat(format);

          return (
            <div
              key={format.name}
              className={cn("formats")
                .elem("item")
                .mod({
                  active: !format.disabled,
                  selected: format.name === selected,
                })
                .toClassName()}
              onClick={!format.disabled ? () => onClick(format) : null}
            >
              <div className={cn("formats").elem("name").toClassName()}>
                {localized.title}

                <Space size="small">
                  {localized.tags?.map?.((tag, index) => (
                    <div key={index} className={cn("formats").elem("tag").toClassName()}>
                      {tag}
                    </div>
                  ))}
                </Space>
              </div>

              {localized.description && (
                <div className={cn("formats").elem("description").toClassName()}>{localized.description}</div>
              )}
            </div>
          );
        })}
      </div>
      <div className={cn("formats").elem("feedback").toClassName()}>
        找不到导出格式？
        <br />
        请在{" "}
        <a className="no-go" href="https://slack.labelstud.io/?source=product-export" target="_blank" rel="noreferrer">
          Slack
        </a>{" "}
        中告诉我们，或向{" "}
        <a
          className="no-go"
          href="https://github.com/HumanSignal/label-studio-converter/issues"
          target="_blank"
          rel="noreferrer"
        >
          仓库
        </a>
        提交问题
      </div>
    </div>
  );
};

ExportPage.path = "/export";
ExportPage.modal = true;
