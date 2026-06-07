import { type FormEventHandler, useCallback, useState } from "react";
import clsx from "clsx";
import { Button, ToastType, useToast } from "@humansignal/ui";
import { useAPI } from "@humansignal/core";
import styles from "../AccountSettings.module.scss";

/**
 * FIXME: This is legacy imports. We're not supposed to use such statements
 * each one of these eventually has to be migrated to core/ui
 */
import { Input } from "apps/labelstudio/src/components/Form/Elements";

const extractErrorMessage = (error: any, fallback: string) => {
  const pickFromObject = (obj: any): string | null => {
    if (!obj || typeof obj !== "object") return null;

    if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail;
    if (typeof obj.error === "string" && obj.error.trim()) return obj.error;

    const validationErrors = obj.validation_errors;
    if (validationErrors && typeof validationErrors === "object") {
      if (Array.isArray(validationErrors.non_field_errors) && validationErrors.non_field_errors.length > 0) {
        return validationErrors.non_field_errors.join("；");
      }
      for (const [field, value] of Object.entries(validationErrors)) {
        if (Array.isArray(value) && value.length > 0) {
          return `${field}: ${value.join("；")}`;
        }
        if (typeof value === "string" && value.trim()) {
          return `${field}: ${value}`;
        }
      }
    }

    for (const value of Object.values(obj)) {
      if (typeof value === "string" && value.trim()) return value;
      if (Array.isArray(value) && value.length > 0) {
        const text = value.filter((v) => typeof v === "string").join("；");
        if (text) return text;
      }
    }

    return null;
  };

  const candidates = [error?.response, error?.response?.response, error];
  for (const item of candidates) {
    if (typeof item === "string" && item.trim()) return item;
    if (Array.isArray(item) && item.length > 0) {
      const text = item.filter((v) => typeof v === "string").join("；");
      if (text) return text;
    }
    const objectMessage = pickFromObject(item);
    if (objectMessage) return objectMessage;
  }

  if (typeof error?.message === "string" && error.message.trim()) return error.message;
  return fallback;
};

export const ChangePassword = () => {
  const api = useAPI();
  const toast = useToast();
  const [isInProgress, setIsInProgress] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const submitHandler: FormEventHandler = useCallback(
    async (e) => {
      e.preventDefault();

      if (!currentPassword || !newPassword || !confirmPassword) {
        toast?.show({ message: "请完整填写当前密码、新密码和确认密码", type: ToastType.error });
        return;
      }

      if (newPassword !== confirmPassword) {
        toast?.show({ message: "新密码与确认密码不一致", type: ToastType.error });
        return;
      }

      setIsInProgress(true);
      try {
        const response = await api.callApi("changeCurrentUserPassword", {
          suppressError: true,
          body: {
            current_password: currentPassword,
            new_password: newPassword,
            confirm_password: confirmPassword,
          },
        });

        if (!response?.$meta?.ok) {
          toast?.show({
            message: extractErrorMessage(response?.response ?? response, "密码修改失败，请稍后重试"),
            type: ToastType.error,
          });
          return;
        }

        toast?.show({ message: response?.detail ?? "密码修改成功", type: ToastType.success });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } catch (error: any) {
        toast?.show({
          message: extractErrorMessage(error, "密码修改失败，请稍后重试"),
          type: ToastType.error,
        });
      } finally {
        setIsInProgress(false);
      }
    },
    [api, currentPassword, newPassword, confirmPassword],
  );

  return (
    <div className={styles.section} id="change-password">
      <form onSubmit={submitHandler} className={styles.sectionContent}>
        <div className={styles.flexRow}>
          <div className={styles.flex1}>
            <Input
              label="当前密码"
              type="password"
              value={currentPassword}
              onChange={(e: React.KeyboardEvent<HTMLInputElement>) => setCurrentPassword(e.currentTarget.value)}
            />
          </div>
        </div>
        <div className={styles.flexRow}>
          <div className={styles.flex1}>
            <Input
              label="新密码"
              type="password"
              value={newPassword}
              onChange={(e: React.KeyboardEvent<HTMLInputElement>) => setNewPassword(e.currentTarget.value)}
            />
          </div>
        </div>
        <div className={styles.flexRow}>
          <div className={styles.flex1}>
            <Input
              label="确认密码"
              type="password"
              value={confirmPassword}
              onChange={(e: React.KeyboardEvent<HTMLInputElement>) => setConfirmPassword(e.currentTarget.value)}
            />
          </div>
        </div>
        <div className={clsx(styles.flexRow, styles.flexEnd)}>
          <Button style={{ width: 125 }} waiting={isInProgress}>
            保存
          </Button>
        </div>
      </form>
    </div>
  );
};
