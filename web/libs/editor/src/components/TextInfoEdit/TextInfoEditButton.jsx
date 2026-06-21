import { observer } from "mobx-react";
import { Button } from "@humansignal/ui";
import { useTextInfoEdit } from "./TextInfoEditContext";

export const TextInfoEditButton = observer(() => {
  const { editable, isOpen, pdfMdEditorMode, openEditor, closeEditor } = useTextInfoEdit();

  if (!editable) return null;

  if (pdfMdEditorMode) {
    return null;
  }

  return (
    <Button
      size="small"
      variant={isOpen ? "primary" : "neutral"}
      look={isOpen ? "filled" : "outlined"}
      onClick={() => (isOpen ? closeEditor() : openEditor())}
      aria-label={isOpen ? "关闭 Markdown 校对工作区" : "打开 Markdown 校对工作区"}
    >
      {isOpen ? "关闭校对" : "校对 Markdown"}
    </Button>
  );
});
