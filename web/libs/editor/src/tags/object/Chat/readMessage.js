const ROLE_FALLBACKS = ["role", "author", "name"];
const TEXT_FALLBACKS = ["content", "text"];

export const readMessageField = (message, primaryKey, fallbacks) => {
  if (message?.[primaryKey] != null && String(message[primaryKey]) !== "") {
    return String(message[primaryKey]);
  }

  for (const key of fallbacks) {
    if (key === primaryKey) continue;
    if (message?.[key] != null && String(message[key]) !== "") {
      return String(message[key]);
    }
  }

  return "";
};

export const readMessageRole = (message, nameKey = "role") => readMessageField(message, nameKey, ROLE_FALLBACKS);

export const readMessageText = (message, textKey = "content") => readMessageField(message, textKey, TEXT_FALLBACKS);
