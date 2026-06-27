import { useEffect, useState } from "react";
import { Button } from "@humansignal/ui";

const MIN_REASON_LENGTH = 10;

/**
 * 质检驳回时填写整改原因的弹窗（与标注页 BottomBar Controls 交互一致）。
 */
export function RejectReasonModal({
  open,
  title = "填写整改原因",
  confirmLabel = "确认驳回",
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  if (!open) return null;

  const trimmed = reason.trim();
  const canConfirm = trimmed.length >= MIN_REASON_LENGTH;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div
        style={{
          backgroundColor: "#fff",
          borderRadius: 8,
          padding: "24px",
          width: 480,
          maxWidth: "90vw",
          boxShadow: "0 4px 24px rgba(0,0,0,0.15)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: "0 0 16px 0", fontSize: 16, fontWeight: 600 }}>{title}</h3>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="请输入驳回原因，说明需要整改的问题..."
          autoFocus
          style={{
            width: "100%",
            minHeight: 120,
            padding: "8px 12px",
            border: "1px solid #d9d9d9",
            borderRadius: 6,
            fontSize: 14,
            resize: "vertical",
            boxSizing: "border-box",
            outline: "none",
          }}
        />
        {trimmed.length > 0 && trimmed.length < MIN_REASON_LENGTH && (
          <div style={{ color: "#dd0000", fontSize: 12, marginTop: 4 }}>整改原因不少于10个字符</div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
          <Button look="outlined" onClick={onCancel}>
            取消
          </Button>
          <Button variant="danger" disabled={!canConfirm} onClick={() => onConfirm?.(trimmed)}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
