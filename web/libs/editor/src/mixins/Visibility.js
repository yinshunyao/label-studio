import { getParent, types } from "mobx-state-tree";

/**
 * Controls visibility of the element depending on other tags.
 * `visibleWhen` is required parameter, can refer to choices or regions, both selected or unselected:
 * - region-selected, can specify tag and label value, both are optional
 * - choice-selected, can specify tag, and with tag specified can specify choice value
 * - no-region-selected, can't specify anything else
 * - choice-unselected, can specify tag, and with tag specified can specify choice value
 * Can be applied to `View` and `Choices` tags.
 */
const VisibilityMixin = types
  .model({
    visiblewhen: types.maybeNull(types.string),
    whentagname: types.maybeNull(types.string),
    whenchoicevalue: types.maybeNull(types.string),
    whenlabelvalue: types.maybeNull(types.string),
    whenrole: types.maybeNull(types.string),
  })
  .views((self) => ({
    get isVisible() {
      if (getParent(self, 2)?.isVisible === false) {
        return false;
      }

      const getActiveChatContext = () => {
        for (const tag of self.annotation.names.values()) {
          // ChatModel 基于 ParagraphsModel 实现，type 仍可能是 "paragraphs"。
          // 这里按对话数据结构识别，而不是仅按 type 字段。
          const playingId = Number(tag.playingId);
          if (!Number.isInteger(playingId) || playingId < 0) continue;
          const message = tag?._value?.[playingId];
          if (!message) continue;
          const nameKey = tag.namekey ?? "role";
          const textKey = tag.textkey ?? "content";
          const role = message?.[nameKey];
          const content = message?.[textKey];
          if (typeof role !== "string" || typeof content !== "string") continue;
          if (!role) continue;
          return { role, tagName: tag.name };
        }
        return null;
      };

      if (self.visiblewhen) {
        const fns = {
          "region-selected": ({ tagName, labelValue, roleValue }) => {
            const area = self.annotation.highlightedNode;
            const activeChat = getActiveChatContext();

            if (!area) {
              if (!roleValue || !activeChat) return false;
              if (tagName && activeChat.tagName !== tagName) return false;
              return roleValue
                .split(",")
                .map((v) => v.trim().toLowerCase())
                .includes(String(activeChat.role).trim().toLowerCase());
            }

            if (tagName) {
              // For non-labeling perRegion controls (e.g. Rating/Choices),
              // area.labeling can be empty; fall back to bound object name.
              const areaTagName = area.labeling?.from_name?.name ?? area.object?.name;
              if (areaTagName !== tagName) return false;
            }

            if (labelValue) return labelValue.split(",").some((v) => area.hasLabel(v));

            if (roleValue) {
              const areaRole = area.chatmessage?.role ?? area.role;
              if (areaRole) {
                return roleValue
                  .split(",")
                  .map((v) => v.trim().toLowerCase())
                  .includes(String(areaRole).trim().toLowerCase());
              }

              // Chat 场景下，消息点击会更新 playingId 但不一定有 highlightedNode。
              // 这里兼容“点击消息后按角色显示评估区”的交互。
              if (!activeChat) return false;
              if (tagName && activeChat.tagName !== tagName) return false;
              return roleValue
                .split(",")
                .map((v) => v.trim().toLowerCase())
                .includes(String(activeChat.role).trim().toLowerCase());
            }

            return true;
          },

          "choice-selected": ({ tagName, choiceValue }) => {
            if (!tagName) {
              for (const choices of self.annotation.names.values()) {
                if (choices.type === "choices" && choices.selectedValues && choices.selectedValues().length) {
                  return true;
                }
              }
              return false;
            }

            const tag = self.annotation.names.get(tagName);

            if (!tag?.hasChoiceSelection && !choiceValue?.length) return false;
            if (tag.isVisible === false) return false;

            return tag.hasChoiceSelection(choiceValue?.split(","), tag.selectedValues());
          },

          "no-region-selected": () => {
            if (self.annotation.highlightedNode) return false;
            // Chat 场景下有当前消息焦点时，不应显示 no-region-selected 块
            return !getActiveChatContext();
          },
          "choice-unselected": (params) => !fns["choice-selected"](params),
        };

        if (Object.keys(fns).includes(self.visiblewhen)) {
          const res = fns[self.visiblewhen]({
            tagName: self.whentagname,
            choiceValue: self.whenchoicevalue,
            labelValue: self.whenlabelvalue,
            roleValue: self.whenrole,
          });

          return res !== false;
        }
      } else if (self.whenchoicevalue) {
        for (const choices of self.annotation.names.values()) {
          const choicesList = choices?.selectedValues?.();

          if (choicesList?.length) {
            for (const obj of choicesList) {
              if (obj === self.whenchoicevalue) return true;
            }
          }
        }

        return false;
      }

      return true;
    },
  }));

export default VisibilityMixin;
