import { inject, observer } from "mobx-react";
import React from "react";
import { taskToLSFormat } from "../../../sdk/lsf-utils";
import { cn } from "../../../utils/bem";
import { Spinner } from "../Spinner";
import "./AnnotationPreview.scss";

const imgDefaultProps = { crossOrigin: "anonymous" };

const wait = (timeout) => new Promise((resolve) => setTimeout(resolve, timeout));

class PreviewGenerator {
  static getInstance(labelingConfig) {
    if (PreviewGenerator._instance) return PreviewGenerator._instance;

    return (PreviewGenerator._instance = new PreviewGenerator(labelingConfig));
  }

  constructor(labelingConfig) {
    this.loaded = false;
    this.running = false;
    this.queue = [];

    // 确保 .offscreen 元素存在
    this.root = document.querySelector(".offscreen");
    if (!this.root) {
      // 如果不存在，创建一个隐藏的 offscreen 元素
      this.root = document.createElement("div");
      this.root.className = "offscreen";
      this.root.style.position = "absolute";
      this.root.style.left = "-9999px";
      this.root.style.top = "-9999px";
      this.root.style.width = "1px";
      this.root.style.height = "1px";
      this.root.style.overflow = "hidden";
      this.root.style.visibility = "hidden";
      document.body.appendChild(this.root);
    }

    this.lsf = new window.LabelStudio(this.root, {
      user: { id: 1 },
      interfaces: [],
      config: labelingConfig ?? "",
      onLabelStudioLoad: (store) => {
        // store the store reference for later use
        this.store = store;
        this.loaded = true;
        this.startQueue();
      },
    });
  }

  generatePreview(task, annotation) {
    return new Promise((resolve) => {
      this.queue.push({
        task,
        annotation,
        resolve,
      });

      this.startQueue();
    });
  }

  async startQueue() {
    if (this.loaded === false) return;
    if (this.running === true) return;
    if (this.queue.length === 0) return;

    this.running = true;
    await this.processJob();
    this.running = false;
  }

  async processJob() {
    const { task: taskRaw, annotation, resolve } = this.queue.shift();

    const task = {
      id: taskRaw.id,
      annotations: taskRaw.annotations,
      predictions: taskRaw.predictions,
      data: taskRaw.data,
    };

    // Use store instead of lsf directly - methods are on the store, not the LabelStudio instance
    const store = this.store || this.lsf.store;
    if (!store) {
      console.error("Store not available yet");
      resolve(null);
      if (this.queue.length) {
        await this.processJob();
      }
      return;
    }

    store.resetState();
    store.assignTask(task);
    store.initializeStore(taskToLSFormat(task));
    store.annotationStore.selectAnnotation(annotation.pk ?? annotation.id);

    await wait(1500);
    const preview = await this.createPreviews(5);

    resolve(preview);

    if (this.queue.length) {
      await this.processJob();
    }
  }

  async createPreviews(attempts) {
    if (attempts === 0) return;

    try {
      const store = this.store || this.lsf.store;
      if (!store || !store.annotationStore || !store.annotationStore.selected) {
        throw new Error("Store or annotation not available");
      }
      return store.annotationStore.selected.generatePreviews();
    } catch (err) {
      await wait(1000);
      return this.createPreviews(attempts - 1);
    }
  }
}

const injector = inject(({ store }) => {
  return {
    labelingConfig: store?.labelingConfig,
  };
});

export const AnnotationPreview = injector(
  observer(({ labelingConfig, name, task, annotation, style, ...props }) => {
    // 直接使用原始图片，不生成标注预览
    // 只展示 fallbackImage（原始图片URL）
    if (props.fallbackImage) {
      return (
        <img
          {...imgDefaultProps}
          src={props.fallbackImage}
          alt=""
          style={style}
          width={props.width}
          height={props.height}
        />
      );
    }

    // 如果没有 fallbackImage，保持原有逻辑（用于向后兼容）
    const generator = React.useMemo(() => {
      if (labelingConfig) return PreviewGenerator.getInstance(labelingConfig);
    }, [labelingConfig]);

    const [preview, setPreview] = React.useState(null);
    const variant = props.variant ?? "original";

    React.useEffect(() => {
      if (preview !== null) return;

      const start = async () => {
        if (generator && task && annotation) {
          const preview = await generator.generatePreview(task, annotation);

          setPreview(preview);
        }
      };

      start();
    }, [task, annotation, generator, preview]);

    return preview ? (
      <img
        {...imgDefaultProps}
        src={preview[`$${name}`][variant]}
        alt=""
        style={style}
        width={props.width}
        height={props.height}
      />
    ) : (
      <div className={cn("annotation-preview").toString()} width={props.width} height={props.height}>
        <Spinner
          size={props.size ?? "default"}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate3d(-50%, -50%, 0)",
            zIndex: 100,
          }}
        />
      </div>
    );
  }),
);
