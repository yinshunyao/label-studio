import { useCallback, useRef, useState } from "react";
import { RejectReasonModal } from "../components/Common/RejectReasonModal/RejectReasonModal";
import { useRequireRejectReason } from "./useRequireRejectReason";

/**
 * 质检驳回前按需弹出整改原因填写框。
 * @returns {{ requestReject: (onReject: (reason: string) => void) => void, rejectModal: JSX.Element|null }}
 */
export function useQualityCheckRejectPrompt(projectId, project) {
  const requireRejectReason = useRequireRejectReason(projectId, project);
  const [modalOpen, setModalOpen] = useState(false);
  const pendingRejectRef = useRef(null);

  const requestReject = useCallback(
    (onReject) => {
      if (requireRejectReason) {
        pendingRejectRef.current = onReject;
        setModalOpen(true);
        return;
      }
      onReject("");
    },
    [requireRejectReason],
  );

  const handleCancel = useCallback(() => {
    setModalOpen(false);
    pendingRejectRef.current = null;
  }, []);

  const handleConfirm = useCallback((reason) => {
    setModalOpen(false);
    const callback = pendingRejectRef.current;
    pendingRejectRef.current = null;
    callback?.(reason);
  }, []);

  const rejectModal = (
    <RejectReasonModal open={modalOpen} onCancel={handleCancel} onConfirm={handleConfirm} />
  );

  return { requestReject, rejectModal };
}
