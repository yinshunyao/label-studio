import React from "react";
import { observer } from "mobx-react";
import { Button } from "@humansignal/ui";
import { useTextInfoEdit } from "./TextInfoEditContext";

export const TextInfoEditButton = observer(({ store }) => {
  const { editable, isOpen, openEditor, closeEditor } = useTextInfoEdit();

  if (!editable) return null;

  return (
    <Button
      size="small"
      variant={isOpen ? "primary" : "neutral"}
      look={isOpen ? "filled" : "outlined"}
      onClick={() => (isOpen ? closeEditor() : openEditor())}
      aria-label={isOpen ? "关闭编辑窗口" : "打开编辑窗口"}
    >
      {isOpen ? "关闭编辑" : "编辑原文"}
    </Button>
  );
});
