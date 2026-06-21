import React, { useRef } from "react";
import { observer } from "mobx-react";
import { cn } from "../../utils/bem";
import { useTextInfoEdit } from "./TextInfoEditContext";
import { TextInfoEditPanel } from "./TextInfoEditPanel";
import { useLinkedScroll } from "./useLinkedScroll";
import "./TextInfoEdit.scss";

export const TextInfoSplitLayout = observer(({ store, children }) => {
  const { isOpen } = useTextInfoEdit();
  const previewRef = useRef(null);
  const editorRef = useRef(null);

  const { syncFromEditor } = useLinkedScroll({
    enabled: isOpen,
    previewRef,
    editorRef,
  });

  if (!isOpen) {
    return children;
  }

  return (
    <div className={cn("text-info-split").toClassName()}>
      <div
        ref={previewRef}
        className={cn("text-info-split").elem("preview").toClassName()}
        data-text-info-preview-pane
      >
        {children}
      </div>
      <div className={cn("text-info-split").elem("editor").toClassName()}>
        <TextInfoEditPanel store={store} editorRef={editorRef} syncFromEditor={syncFromEditor} />
      </div>
    </div>
  );
});
