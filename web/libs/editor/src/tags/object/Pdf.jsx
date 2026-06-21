import { LoadingOutlined } from "@ant-design/icons";
import { inject, observer } from "mobx-react";
import React, { useEffect, useState } from "react";
import { types } from "mobx-state-tree";

import Registry from "../../core/Registry";
import { AnnotationMixin } from "../../mixins/AnnotationMixin";
import ProcessAttrsMixin from "../../mixins/ProcessAttrs";
import Base from "./Base";
import { parseValue } from "../../utils/data";
import { renderPdfToPageUrls, resolvePdfUrl } from "../../utils/pdfPages";
import "./Pdf.scss";

/**
 * The `Pdf` tag displays a PDF as stacked page images (pdf.js), sharing the page scroll
 * with sibling content instead of an iframe with its own scrollbar.
 * @example
 * <View>
 *   <Pdf name="pdf-1" value="$pdf" />
 * </View>
 * @name Pdf
 * @param {string} value Data field value containing the URL to the PDF
 */
const Model = types
  .model({
    type: "pdf",
    value: types.maybeNull(types.string),
    _url: types.maybeNull(types.string),
  })
  .actions((self) => ({
    updateValue(store) {
      const dataObj = store?.task?.dataObj ?? {};
      let url = parseValue(self.value, dataObj);
      if (!url || url === "待输入") {
        url = resolvePdfUrl(dataObj);
      }
      self._url = url || null;
    },
  }));

const PdfModel = types.compose("PdfModel", Base, ProcessAttrsMixin, AnnotationMixin, Model);

const HtxPdf = inject("store")(
  observer(({ item }) => {
    const url = item._url;
    const [pages, setPages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
      if (!url) {
        setPages([]);
        setError(null);
        return undefined;
      }

      let cancelled = false;
      setLoading(true);
      setError(null);
      setPages([]);

      renderPdfToPageUrls(url)
        .then((pageUrls) => {
          if (cancelled) return;
          if (!pageUrls?.length) {
            setError("未能渲染 PDF 页面");
            return;
          }
          setPages(pageUrls);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(String(err?.message || err || "PDF 加载失败"));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }, [url]);

    if (!url) return null;

    if (loading) {
      return (
        <div className="htx-pdf-pages htx-pdf-pages_loading">
          <LoadingOutlined spin /> 正在加载 PDF…
        </div>
      );
    }

    if (error) {
      return <div className="htx-pdf-pages htx-pdf-pages_error">{error}</div>;
    }

    return (
      <div className="htx-pdf-pages">
        {pages.map((src, index) => (
          <img key={`pdf-page-${index + 1}`} className="htx-pdf-page" src={src} alt={`PDF 第 ${index + 1} 页`} />
        ))}
      </div>
    );
  }),
);

if (!Registry.models.pdf) {
  Registry.addTag("pdf", PdfModel, HtxPdf);
  Registry.addObjectType(PdfModel);
}

export { HtxPdf, PdfModel };
