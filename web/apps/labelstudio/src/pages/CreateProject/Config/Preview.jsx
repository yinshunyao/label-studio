import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Spinner } from "../../../components";
import { cn } from "../../../utils/bem";
import "./Config.scss";
import { EMPTY_CONFIG } from "./Template";
import { API_CONFIG } from "../../../config/ApiConfig";
import { useAPI } from "../../../providers/ApiProvider";

const configClass = cn("configure");

// Lazy load Label Studio with a single promise to avoid multiple loads
// and enable as early as possible to load the dependencies once this component is mounted for the first time
let dependencies;
const loadDependencies = async () => {
  if (!dependencies) {
    dependencies = import("@humansignal/editor");
  }
  return dependencies;
};

export const Preview = ({ config, data, error, loading, project, fallbackImage, errorFallbackImage, previewFooter }) => {
  // @see comment about dependencies above
  loadDependencies();

  const [storeReady, setStoreReady] = useState(false);
  const [lsfHasErrors, setLsfHasErrors] = useState(false);
  const lsf = useRef(null);
  const rootRef = useRef();
  const api = useAPI();
  const projectRef = useRef(project);
  projectRef.current = project;

  const currentTask = useMemo(() => {
    // 如果 data 已经是完整的 task 对象（包含 id, data, annotations, predictions），直接使用
    // 否则，将其作为 task.data 使用
    if (data && typeof data === 'object' && 'id' in data && 'data' in data) {
      return data;
    }
    return {
      id: 1,
      annotations: [],
      predictions: [],
      data: data || {},
    };
  }, [data]);

  /**
   * Proxy urls to presign them if storage is connected
   * @param {*} _ LS instance
   * @param {string} url http/https are not proxied and returned as is
   */
  const onPresignUrlForProject = async (_, url) => {
    // if URL is a relative, presigned url (url matches /tasks|projects/:id/resolve/.*) make it absolute
    const presignedUrlPattern = /^\/(?:tasks|projects)\/\d+\/resolve\/?/;
    if (presignedUrlPattern.test(url)) {
      url = new URL(url, document.location.origin).toString();
    }

    const parsedUrl = new URL(url);

    // return same url if http(s)
    if (["http:", "https:"].includes(parsedUrl.protocol)) return url;

    const projectId = projectRef.current.id;

    const fileuri = btoa(url);

    return api.api.createUrl(API_CONFIG.endpoints.presignUrlForProject, { projectId, fileuri }).url;
  };

  const currentConfig = useMemo(() => {
    // empty string causes error in LSF
    return config ?? EMPTY_CONFIG;
  }, [config]);

  const initLabelStudio = useCallback(async (config, task) => {
    // wait for dependencies to load, the promise is resolved only once
    // and is started when the component is mounted for the first time
    await loadDependencies();

    if (lsf.current || !task.data) return;

    try {
      lsf.current = new window.LabelStudio(rootRef.current, {
        config,
        task,
        interfaces: ["side-column"],
        // with SharedStore we should use more late event
        onStorageInitialized(LS) {
          LS.settings.bottomSidePanel = true;

          const initAnnotation = () => {
            const as = LS.annotationStore;
            const c = as.createAnnotation();

            as.selectAnnotation(c.id);
            setStoreReady(true);
          };

          // and even then we need to wait a little even after the store is initialized
          setTimeout(initAnnotation);
        },
      });

      lsf.current.on("presignUrlForProject", onPresignUrlForProject);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (lsfHasErrors) {
      setLsfHasErrors(false);
      if (lsf.current) {
        lsf.current.destroy();
        lsf.current = null;
        setStoreReady(false);
      }
    }
  }, [currentConfig, currentTask]);

  const showFallback = fallbackImage || (lsfHasErrors && errorFallbackImage);
  const fallbackSrc = fallbackImage || errorFallbackImage;

  useEffect(() => {
    if (showFallback) return;
    const opacity = loading || error ? 0.6 : 1;
    const el = document.getElementById("label-studio");
    if (el) el.style.opacity = opacity;
  }, [loading, error, showFallback]);

  useEffect(() => {
    if (showFallback) return;
    initLabelStudio(currentConfig, currentTask).then(() => {
      if (storeReady && lsf.current?.store) {
        const store = lsf.current.store;

        store.resetState();
        store.assignTask(currentTask);
        store.assignConfig(currentConfig);
        store.initializeStore(currentTask);

        const c = store.annotationStore.addAnnotation({
          userGenerate: true,
        });

        store.annotationStore.selectAnnotation(c.id);

        const checkErrors = (attempt = 0) => {
          if (!lsf.current?.store) return;
          const validation = store.annotationStore.validation;
          if (validation && validation.length > 0) {
            setLsfHasErrors(true);
          } else if (attempt < 3) {
            setTimeout(() => checkErrors(attempt + 1), 500);
          }
        };
        setTimeout(() => checkErrors(0), 300);
      }
    });
  }, [currentConfig, currentTask, storeReady, showFallback]);

  useEffect(() => {
    return () => {
      if (lsf.current) {
        console.info("Destroying LSF");
        lsf.current.destroy();
        lsf.current = null;
      }
    };
  }, []);

  if (showFallback && fallbackSrc) {
    return (
      <div className={configClass.elem("preview")}>
        <h3>界面预览</h3>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "20px" }}>
          {lsfHasErrors && (
            <div style={{ color: "#faad14", marginBottom: "12px", fontSize: "13px" }}>
              模板预览数据与配置不匹配，已切换为模板示例图
            </div>
          )}
          <img
            src={fallbackSrc}
            alt="模板预览"
            style={{ maxWidth: "100%", maxHeight: "60vh", objectFit: "contain", borderRadius: "8px", border: "1px solid #e0e0e0" }}
          />
        </div>
        {previewFooter ? <div className={configClass.elem("preview-footer").toClassName()}>{previewFooter}</div> : null}
      </div>
    );
  }

  return (
    <div className={configClass.elem("preview")}>
      <h3>界面预览</h3>
      {error && (
        <div className={configClass.elem("preview-error")}>
          <h2>
            {error.detail} {error.id}
          </h2>
          {error.validation_errors?.non_field_errors?.map?.((err) => (
            <p key={err}>{err}</p>
          ))}
          {error.validation_errors?.label_config?.map?.((err) => (
            <p key={err}>{err}</p>
          ))}
          {error.validation_errors?.map?.((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}
      {!data && loading && <Spinner style={{ width: "100%", height: "50vh" }} />}
      <div id="label-studio" className={configClass.elem("preview-ui")} ref={rootRef} />
      {previewFooter ? <div className={configClass.elem("preview-footer").toClassName()}>{previewFooter}</div> : null}
    </div>
  );
};
