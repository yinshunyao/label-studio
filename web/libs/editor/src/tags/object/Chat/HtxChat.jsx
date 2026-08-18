import { useEffect } from "react";
import { inject, observer } from "mobx-react";

import ObjectTag from "../../../components/Tags/Object";
import { cnm } from "@humansignal/shad/utils";
import { isUserRole } from "./roles";
import { readMessageRole, readMessageText } from "./readMessage";
import { getRegionsForMessage, handleChatMessageClick } from "./selectMessage";
import styles from "./Chat.module.scss";

const ChatMessage = observer(({ item, index, message }) => {
  const role = readMessageRole(message, item.namekey ?? "role");
  const content = readMessageText(message, item.textkey ?? "content");
  const side = isUserRole(role) ? "user" : "assistant";
  const isActive = item.playingId === index;
  const isSelected = getRegionsForMessage(item, index).some((region) => region.highlighted || region.selected);

  return (
    <div
      className={cnm(styles.row, isActive && styles.isActive, isSelected && styles.isSelected)}
      data-side={side}
      data-testid={`chat-message:${index}`}
    >
      <div className={styles.stack}>
        {role ? <div className={styles.role}>{role}</div> : null}
        <div
          className={styles.bubble}
          role="button"
          tabIndex={0}
          onClick={() => handleChatMessageClick(item, index)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handleChatMessageClick(item, index);
            }
          }}
        >
          {content}
        </div>
      </div>
    </div>
  );
});

const HtxChatView = ({ item }) => {
  useEffect(() => {
    item.setViewRef?.({
      handlePhraseClickForPerRegion: (phraseIdx) => handleChatMessageClick(item, phraseIdx),
    });

    return () => item.setViewRef?.(null);
  }, [item]);

  if (!item._value) return null;

  return (
    <ObjectTag item={item} className={cnm("htx-chat", styles.chat)}>
      <div className={styles.thread} data-testid="chat-thread">
        {item._value.length === 0 ? (
          <div className={styles.empty}>暂无对话消息</div>
        ) : (
          item._value.map((message, index) => (
            <ChatMessage key={`${item.name}-${index}`} item={item} index={index} message={message} />
          ))
        )}
      </div>
    </ObjectTag>
  );
};

export const HtxChat = inject("store")(observer(HtxChatView));
