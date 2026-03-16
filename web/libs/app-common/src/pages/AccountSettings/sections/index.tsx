import { PersonalInfo } from "./PersonalInfo";
import { Appearance } from "./Appearance";
import { ChangePassword } from "./ChangePassword";
import { HotkeysManager } from "./Hotkeys";
import type React from "react";
import type { AuthTokenSettings } from "../types";
import { ABILITY, type AuthPermissions } from "@humansignal/core/providers/AuthProvider";

export type SectionType = {
  title: string | React.ReactNode;
  id: string;
  component: React.FC;
  description?: React.FC;
};

export const accountSettingsSections = (settings: AuthTokenSettings, permissions: AuthPermissions): SectionType[] => {
  const canCreateTokens = permissions.can(ABILITY.can_create_tokens);

  return [
    {
      title: "个人信息",
      id: "personal-info",
      component: PersonalInfo,
    },
    {
      title: "配色设置",
      id: "appearance",
      component: Appearance,
      description: () => "切换系统浅色/深色配色。",
    },
    {
      title: "修改密码",
      id: "change-password",
      component: ChangePassword,
      description: () => "为保障账号安全，请输入当前密码后设置新密码并确认。",
    },
    {
      title: (
        <div className="flex items-center gap-tight">
          <span>快捷键</span>
        </div>
      ),
      id: "hotkeys",
      component: HotkeysManager,
      description: () => "自定义您的键盘快捷键，以加快工作流程。点击下方任意快捷键，为您分配最适合的新组合键。",
    },
    // {
    //   title: "Email Preferences",
    //   id: "email-preferences",
    //   component: EmailPreferences,
    // },
    // {
    //   title: "Membership Info",
    //   id: "membership-info",
    //   component: MembershipInfo,
    // },
    // settings.api_tokens_enabled &&
    //   canCreateTokens &&
    //   ff.isActive(ff.FF_AUTH_TOKENS) && {
    //     title: "Personal Access Token",
    //     id: "personal-access-token",
    //     component: PersonalJWTToken,
    //     description: PersonalAccessTokenDescription,
    //   },
    // settings.legacy_api_tokens_enabled &&
    //   canCreateTokens && {
    //     title: ff.isActive(ff.FF_AUTH_TOKENS) ? "Legacy Token" : "Access Token",
    //     id: "legacy-token",
    //     component: PersonalAccessToken,
    //     description: PersonalAccessTokenDescription,
    //   },
  ].filter(Boolean) as SectionType[];
};
