import { Fragment, useCallback, useMemo, useState } from "react";
import sanitizeHtml from "sanitize-html";
// import { IconSlack } from "@humansignal/icons"; // 已隐藏 Ask on Slack 按钮，不再需要
import { cn } from "../../utils/bem";
import { absoluteURL, copyText } from "../../utils/helpers";
import { Button } from "@humansignal/ui";
import { Space } from "../Space/Space";
import "./Error.scss";

// const SLACK_INVITE_URL = "https://slack.labelstud.io/?source=product-error-msg"; // 已隐藏 Ask on Slack 按钮，不再需要

export const ErrorWrapper = ({
  title,
  message,
  errorId,
  stacktrace,
  validation,
  version,
  onGoBack,
  onReload,
  possum = false,
  minimal = false,
}) => {
  const localizedMessage = useMemo(() => {
    const text = String(message || "");
    const parserMatch = text.match(/not well-formed \(invalid token\): line (\d+), column (\d+)/i);

    if (parserMatch) {
      return `标注配置 XML 格式错误：第 ${parserMatch[1]} 行，第 ${parserMatch[2]} 列附近存在非法字符、未闭合引号或标签不完整。请检查当前项目保存的标注配置。`;
    }

    const normalized = text.trim().toLowerCase();
    const httpErrorMap = {
      "gateway time-out": "请求处理超时，请稍后重试或联系管理员检查后端服务。",
      "gateway timeout": "请求处理超时，请稍后重试或联系管理员检查后端服务。",
      "bad gateway": "网关服务异常，请稍后重试或联系管理员检查后端服务。",
      "service unavailable": "服务暂不可用，请稍后重试或联系管理员检查后端服务。",
    };

    if (httpErrorMap[normalized]) {
      return httpErrorMap[normalized];
    }

    return text;
  }, [message]);

  const preparedStackTrace = useMemo(() => {
    return (stacktrace ?? "").trim();
  }, [stacktrace]);

  const [copied, setCopied] = useState(false);

  const copyStacktrace = useCallback(() => {
    setCopied(true);
    copyText(preparedStackTrace);
    setTimeout(() => setCopied(false), 1200);
  }, [preparedStackTrace]);

  return (
    <div className={cn("error-message").toClassName()}>
      {!minimal && possum !== false && (
        <img
          className={cn("error-message").elem("heidi").toClassName()}
          src={absoluteURL("/static/images/opossum_broken.svg")}
          height="111"
          alt="Heidi's down"
        />
      )}

      {!minimal && title && <div className={cn("error-message").elem("title").toClassName()}>{title}</div>}

      {!minimal && message && (
        <div
          className={cn("error-message").elem("detail").toClassName()}
          dangerouslySetInnerHTML={{
            __html: sanitizeHtml(localizedMessage),
          }}
        />
      )}

      {!minimal && preparedStackTrace && (
        <div
          className={cn("error-message").elem("stracktrace").toClassName()}
          dangerouslySetInnerHTML={{
            __html: sanitizeHtml(preparedStackTrace.replace(/(\n)/g, "<br>")),
          }}
        />
      )}

      {validation?.length > 0 && (
        <ul className={cn("error-message").elem("validation").toClassName()}>
          {validation.map(([field, errors]) => (
            <Fragment key={field}>
              {[].concat(errors).map((err, i) => (
                <li
                  key={i}
                  className={cn("error-message").elem("message").toClassName()}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(err) }}
                />
              ))}
            </Fragment>
          ))}
        </ul>
      )}

      {!minimal && (version || errorId) && (
        <div className={cn("error-message").elem("version").toClassName()}>
          <Space>
            {version && `Version: ${version}`}
            {errorId && `Error ID: ${errorId}`}
          </Space>
        </div>
      )}

      {!minimal && (
        <div className={cn("error-message").elem("actions").toClassName()}>
          <Space spread>
            {/* 隐藏 Ask on Slack 按钮和图标 */}
            {/* <Button
              className={cn("error-message").elem("action-slack").toClassName()}
              target="_blank"
              icon={<IconSlack />}
              href={SLACK_INVITE_URL}
            >
              Ask on Slack
            </Button> */}

            <Space size="small">
              {preparedStackTrace && (
                <Button disabled={copied} onClick={copyStacktrace} className="w-[100px]" aria-label="复制错误堆栈">
                  {copied ? "已复制" : "复制堆栈"}
                </Button>
              )}
              {onGoBack && (
                <Button onClick={onGoBack} aria-label="返回">
                  返回
                </Button>
              )}
              {onReload && (
                <Button onClick={onReload} aria-label="重新加载">
                  重新加载
                </Button>
              )}
            </Space>
          </Space>
        </div>
      )}
    </div>
  );
};
